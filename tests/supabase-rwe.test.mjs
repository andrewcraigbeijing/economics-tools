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
  assert.equal(calls.length, 3);
  const result = await response.json();
  assert.equal(result.method, 'deepseek_web_search');
  assert.deepEqual(result.examples[0].sources, [{ title: 'Research article', url: source }]);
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
