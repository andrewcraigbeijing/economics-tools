import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createSupabaseRweHandler } from '../backend/supabase-rwe.mjs';

const origin = 'https://andrewcraigbeijing.github.io';
const endpoint = 'https://project.supabase.co/functions/v1/rwe';
const config = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-credential',
  DEEPSEEK_API_KEY: 'synthetic-deepseek-credential'
};
const source = 'https://research.example.org/indirect-tax';
const example = {
  title: 'Tax policy example', country: 'Mexico', date: '2014',
  summary: 'A beverage tax took effect.', fit: 'It is an example of an indirect tax.',
  theory: 'The tax increases firms’ costs.', diagram: 'Shift supply upward.',
  evaluation: 'The effect on consumption depends on elasticity.',
  sources: [{ url: source }, { url: 'https://made-up.example.org/citation' }]
};
const teacherKey = 'synthetic-teacher-key-for-testing';
const teacherHash = createHash('sha256').update(teacherKey).digest('hex');
const teacherLookup = config.SUPABASE_URL + '/rest/v1/econ_teachers?select=id&active=eq.true&key_hash=eq.';

function request(website = origin, key = teacherKey) {
  return new Request(endpoint, {
    method: 'POST',
    headers: { Origin: website, 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify({ query: 'Find an example of a sugary drinks tax.', level: 'SL' })
  });
}

test('Active teachers can search without a class code and receive only confirmed source links', async () => {
  const calls = [];
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    calls.push(url);
    if (url === teacherLookup + teacherHash + "&limit=1") {
      assert.equal(options.headers.Authorization, 'Bearer ' + config.SUPABASE_SERVICE_ROLE_KEY);
      return Response.json([{ id: 'teacher-1' }]);
    }
    if (url.startsWith(config.SUPABASE_URL)) return Response.json(true);
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const body = JSON.parse(options.body);
    assert.deepEqual(body.tools, [{ type: 'deepseek_web_search' }]);
    assert.equal(body.model, 'deepseek-flash');
    assert.ok(!options.body.includes(teacherKey));
    assert.equal(options.headers.Authorization, 'Bearer ' + config.DEEPSEEK_API_KEY);
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ examples: [example], limitations: 'One example found.' }),
      annotations: [{ type: 'url_citation', url_citation: { title: 'Research article', url: source } }]
    } }] });
  }});
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(calls[0], teacherLookup + teacherHash + "&limit=1");
  assert.match(calls[1], /econ_reserve_rwe_search$/);
  assert.equal(calls.length, 4);
  assert.match(calls[3], /econ_rwe_searches$/);
  const result = await response.json();
  assert.equal(result.method, 'deepseek_web_search');
  assert.deepEqual(result.examples[0].sources, [{ title: 'Research article', url: source }]);
});

test('Response-level web citations support a broad economics topic without trusting model-written links', async () => {
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    if (url.endsWith('/econ_rwe_searches')) return Response.json(null);
    const body = JSON.parse(options.body);
    assert.match(body.messages[0].content, /broad concept rather than a named event/);
    assert.equal(JSON.parse(body.messages[1].content).studentRequest, 'Find an example of a sugary drinks tax.');
    return Response.json({
      search_results: [{ title: 'Original policy report', link: source }],
      choices: [{ finish_reason: 'stop', message: {
        content: JSON.stringify({ examples: [example], limitations: '' })
      } }]
    });
  } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.examples.length, 1);
  assert.deepEqual(result.examples[0].sources, [{ title: 'Original policy report', url: source }]);
});

test('RWE cases without provider citations are rejected instead of shown with invented links', async () => {
  const handler = createSupabaseRweHandler(config, { fetch: async url => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ examples: [example], limitations: '' })
    } }] });
  } });
  const response = await handler(request());
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /linked web search sources/i);
});

test('A zero-result search is saved for everyone to find later', async () => {
  let saved;
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    if (url.endsWith('/econ_rwe_searches')) { saved = JSON.parse(options.body); return Response.json(null); }
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ examples: [], limitations: 'Nothing relevant found.' })
    } }] });
  } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.deepEqual(saved.examples, []);
  assert.equal(saved.query, 'Find an example of a sugary drinks tax.');
});

test('Guests, invalid keys, unrelated websites and exhausted quotas stop before paid search', async () => {
  let calls = 0;
  const handler = createSupabaseRweHandler(config, { fetch: async url => {
    calls++;
    if (url === teacherLookup + teacherHash + "&limit=1") return Response.json([{ id: 'teacher-1' }]);
    if (url.startsWith(teacherLookup)) return Response.json([]);
    assert.match(url, /econ_reserve_rwe_search$/);
    return Response.json(false);
  }});
  assert.equal((await handler(request('https://elsewhere.example'))).status, 403);
  assert.equal(calls, 0);
  assert.equal((await handler(request(origin, ''))).status, 401);
  assert.equal(calls, 0);
  assert.equal((await handler(request(origin, 'wrong-teacher-key-for-testing'))).status, 401);
  assert.equal(calls, 1);
  assert.equal((await handler(request())).status, 429);
  assert.equal(calls, 3);
});

test('The browser can check readiness across origins without spending search quota', async () => {
  let databaseCalls = 0;
  const handler = createSupabaseRweHandler(config, { fetch: async url => {
    databaseCalls++;
    assert.equal(url, config.SUPABASE_URL + '/rest/v1/econ_rwe_usage?select=usage_day&limit=1');
    return Response.json([]);
  }});
  const health = endpoint + '/health';
  const preflight = await handler(new Request(health, {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'apikey' }
  }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'), /GET/);
  assert.equal(databaseCalls, 0);
  const readiness = await handler(new Request(health, { headers: { Origin: origin } }));
  assert.equal(readiness.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await readiness.json(), { ready: true });
  assert.equal(databaseCalls, 1);
});

test('IA Buddy shares teacher access and quota and keeps only cited articles within the writing-date window', async () => {
  const articles = [
    { url: source, publishedOn: '2026-03-01', publisher: 'Economics News', topic: 'Indirect taxation',
      unitConcept: 'Indirect taxation', market: 'Sugary drinks in Mexico',
      fit: 'The article describes a tax and changes in prices.', keyConcept: 'Intervention',
      question: 'How might the tax affect consumption?' },
    { url: 'https://research.example.org/old', publishedOn: '2024-12-10' },
    { url: 'https://made-up.example.org/citation', publishedOn: '2026-03-01' }
  ];
  const calls = [];
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    calls.push(url);
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    if (url === source) return new Response('', { status: 200 });
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const prompt = JSON.parse(JSON.parse(options.body).messages[1].content);
    assert.deepEqual(prompt.publicationWindow, { from: '2025-12-11', to: '2026-12-11' });
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ articles, limitations: '' }),
      annotations: [source, articles[1].url].map(url => ({
        type: 'url_citation', url_citation: { title: 'Original news article', url }
      }))
    } }] });
  }});
  const search = (key, writingDate) => handler(new Request(endpoint + '/ia', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify({ query: 'Sugary drinks taxes', unit: 'microeconomics', writingDate })
  }));
  assert.equal((await search('', '2026-12-11')).status, 401);
  assert.equal(calls.length, 0);
  assert.equal((await search(teacherKey, '2026-02-30')).status, 400);
  assert.equal(calls.length, 1);
  const response = await search(teacherKey, '2026-12-11');
  assert.equal(response.status, 200);
  assert.equal(calls.length, 5);
  assert.deepEqual((await response.json()).articles, [{ ...articles[0], title: 'Original news article', linkBasis: 'reachable_article' }]);
});

test('IA Buddy searches established outlets and labels an uncited outlet link as an AI suggestion', async () => {
  const reuters = 'https://www.reuters.com/world/europe/a-policy-change-2026-04-01/';
  const candidates = [
    { url: reuters, title: 'Government announces policy change', publisher: 'Untrusted model label',
      publishedOn: '2026-04-01', topic: 'Supply-side policy', unitConcept: 'Interventionist supply-side policy', market: 'National economy', fit: 'The policy could affect productive capacity.',
      keyConcept: 'Intervention', question: 'How might the policy affect potential output?' },
    { url: 'https://www.reuters.com.fake.example/article', title: 'Spoofed outlet', publisher: 'Reuters',
      publishedOn: '2026-04-01', topic: 'Supply-side policy', fit: 'Fake.', keyConcept: 'Intervention', question: 'Fake?' },
    { url: 'https://www.apnews.com/old-article', title: 'Old article', publisher: 'AP News',
      publishedOn: '2024-01-01', topic: 'Supply-side policy', fit: 'Old.', keyConcept: 'Intervention', question: 'Old?' }
  ];
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    if (url === reuters) return new Response('', { status: 200 });
    const body = JSON.parse(options.body);
    assert.match(body.messages[0].content, /Reuters, AP News, BBC News/);
    assert.match(body.messages[0].content, /site-specific searches/);
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ articles: candidates, limitations: '' })
    } }] });
  } });
  const response = await handler(new Request(endpoint + '/ia', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + teacherKey },
    body: JSON.stringify({ query: 'interventionist supply side policy', unit: 'macroeconomics', writingDate: '2026-12-11' })
  }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].url, reuters);
  assert.equal(result.articles[0].publisher, 'Reuters');
  assert.equal(result.articles[0].linkBasis, 'reachable_article');
  assert.match(result.limitations, /confirm the article exists/i);
});

test('IA Buddy rejects macro stories when Micro is selected', async () => {
  const micro = { url: 'https://www.reuters.com/world/mexico/sugary-drinks-tax-2026-04-01/',
    title: 'Mexico raises tax on sugary drinks', publisher: 'Reuters', publishedOn: '2026-04-01',
    topic: 'Indirect taxation', unitConcept: 'Indirect tax', market: 'Sugary drinks in Mexico',
    fit: 'An indirect tax raises the market price and may reduce quantity demanded.',
    keyConcept: 'Intervention', question: 'How does the tax affect the sugary drinks market?' };
  const macro = { ...micro, url: 'https://www.reuters.com/world/mexico/central-bank-rates-2026-04-01/',
    title: 'Central bank raises interest rates to curb inflation', topic: 'Monetary policy',
    unitConcept: 'Monetary policy', market: 'National economy', fit: 'Higher rates may reduce aggregate demand.' };
  const handler = createSupabaseRweHandler(config, { fetch: async url => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ articles: [macro, micro], limitations: '' }) } }] });
  } });
  const response = await handler(new Request(endpoint + '/ia', { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + teacherKey },
    body: JSON.stringify({ query: 'A tax on sugary drinks', unit: 'microeconomics', writingDate: '2026-12-11' }) }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].market, 'Sugary drinks in Mexico');
  assert.match(result.limitations, /removed/i);
});

test('Shared RWE search history is publicly readable, filtered and protected by origin', async () => {
  const calls = [];
  const handler = createSupabaseRweHandler(config, { fetch: async (url, options) => {
    calls.push({ url, options });
    if (url.includes('/econ_rwe_searches?')) return Response.json([{ id: 'search-1', query: 'Carbon tax in Sweden', course_level: 'SL', examples: [], limitations: '', created_at: '2026-12-30T00:00:00Z' }]);
    throw Error('Unexpected request');
  } });
  const response = await handler(new Request(endpoint + '/archive?q=carbon%20tax', { headers: { Origin: origin } }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).searches[0].id, 'search-1');
  assert.match(calls[0].url, /query\.ilike\.\*carbon%20tax\*/);
  assert.equal((await handler(new Request(endpoint + '/archive', { headers: { Origin: 'https://other.example' } }))).status, 403);
  assert.equal(calls.length, 1);
});

test('A missing history table does not hide otherwise usable live search results', async () => {
  const handler = createSupabaseRweHandler(config, { fetch: async url => {
    if (url.startsWith(teacherLookup)) return Response.json([{ id: 'teacher-1' }]);
    if (url.endsWith('/rpc/econ_reserve_rwe_search')) return Response.json(true);
    if (url.endsWith('/econ_rwe_searches')) return Response.json({ message: 'table missing' }, { status: 404 });
    return Response.json({ choices: [{ finish_reason: 'stop', message: {
      content: JSON.stringify({ examples: [example], limitations: '' }),
      annotations: [{ type: 'url_citation', url_citation: { title: 'Research article', url: source } }]
    } }] });
  } });
  const response = await handler(request());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.examples.length, 1);
  assert.match(body.saveWarning, /could not be added/i);
});
