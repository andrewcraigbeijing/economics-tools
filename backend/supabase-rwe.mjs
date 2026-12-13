import { PublicError, publicUrl, readRweBody, synthesisRequest, validateSearchResult } from './core.mjs';
import { iaArticleWindow, iaSearchRequest, iaUnits, validateIaArticles } from './ia-buddy.mjs';

const defaultOrigin = 'https://andrewcraigbeijing.github.io';
const routes = new Set(['/rwe', '/functions/v1/rwe', '/rwe/ia', '/functions/v1/rwe/ia']);
const searchType = 'deepseek_web_search';

function providerSources(result, choice) {
  // Provider search citations can appear on the message, choice or response.
  // Never treat URLs written in generated answer text as verified citations.
  const annotations = [result, choice, choice?.message]
    .flatMap(scope => ['annotations', 'citations', 'references', 'search_results', 'web_search_results']
      .flatMap(field => Array.isArray(scope?.[field]) ? scope[field] : []));
  const sources = new Map();
  for (const entry of annotations) {
    if (!entry || (entry.type && !['url_citation', 'web_search_result'].includes(entry.type))) continue;
    const citation = entry.url_citation ?? entry;
    const url = publicUrl(typeof citation === 'string' ? citation : citation.url ?? citation.link);
    if (!url) continue;
    const title = typeof citation.title === 'string' ? citation.title.trim().slice(0, 300) : '';
    sources.set(url, { url, title: title || new URL(url).hostname });
  }
  return [...sources.values()];
}

export function createSupabaseRweHandler(config, { fetch: fetcher = fetch } = {}) {
  const origins = (config.SUBMISSION_ALLOWED_ORIGINS || defaultOrigin)
    .split(',').map(origin => origin.trim()).filter(Boolean);
  const databaseUrl = config.SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = config.SUPABASE_SERVICE_ROLE_KEY;
  const model = config.DEEPSEEK_WEB_MODEL || 'deepseek-flash';
  const configured = Boolean(config.DEEPSEEK_API_KEY && serviceKey && databaseUrl?.startsWith('https://') &&
    origins.length && /^[\w.-]+$/.test(model));

  async function databaseRequest(path, method = 'GET', body) {
    return fetcher(databaseUrl + '/rest/v1/' + path, {
      method,
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(10000)
    });
  }

  async function isActiveTeacher(authorization) {
    const key = authorization?.match(/^Bearer ([^\s]{24,256})$/i)?.[1];
    if (!key) return false;

    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const response = await databaseRequest('econ_teachers?select=id&active=eq.true&key_hash=eq.' + hash + '&limit=1');
    if (!response.ok) throw new PublicError(503, 'teacher_auth', 'Teacher access could not be checked. Try again later.');
    const teachers = await response.json();
    return Array.isArray(teachers) && teachers.length === 1;
  }

  return async request => {
    const origin = request.headers.get('Origin');
    const allowed = origins.includes(origin);
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(allowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {})
    };
    const reply = (data, status = 200) => Response.json(data, { status, headers });
    const path = new URL(request.url).pathname;
    const isHealth = path.endsWith('/health') && routes.has(path.slice(0, -7));
    const ia = path.endsWith('/ia');
    if (origin && !allowed) return reply({ error: 'Open the search tool from Econ Studio.' }, 403);
    if (isHealth && request.method === 'GET') {
      if (!configured) return reply({ ready: false, status: 'configuration_missing' });
      try {
        const response = await databaseRequest('econ_rwe_usage?select=usage_day&limit=1');
        if (response.ok) return reply({ ready: true });
      } catch {
        // The public response contains no database error details.
      }
      return reply({ ready: false, status: 'quota_unavailable' });
    }
    if (!isHealth && !routes.has(path)) return reply({ error: 'Not found.' }, 404);
    if (!allowed) return reply({ error: 'Open the search tool from Econ Studio.' }, 403);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers,
        'Access-Control-Allow-Methods': isHealth ? 'GET, OPTIONS' : 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, apikey, Authorization',
        'Access-Control-Max-Age': '600'
      }});
    }
    if (isHealth || request.method !== 'POST') {
      return reply({ error: isHealth ? 'Use GET.' : 'Use POST.' }, 405);
    }
    if (!configured) return reply({ error: 'Live web search is not connected yet.' }, 503);
    try {
      if (!await isActiveTeacher(request.headers.get('Authorization'))) {
        return reply({ error: 'Live search is a teacher trial. Enter a valid teacher login key.' }, 401);
      }
      const body = await readRweBody(request);
      const query = typeof body?.query === 'string' ? body.query.trim() : '';
      if (query.length < 8 || query.length > 400) throw new PublicError(400, 'query', 'Describe what you need in 8–400 characters.');
      let window;
      if (ia) {
        window = iaArticleWindow(body.writingDate);
        if (!window) throw new PublicError(400, 'date', 'Enter a valid commentary writing date.');
        if (!iaUnits.has(body.unit)) throw new PublicError(400, 'unit', 'Choose a syllabus unit.');
      } else if (!['SL', 'HL'].includes(body?.level)) {
        throw new PublicError(400, 'level', 'Choose SL or HL.');
      }

      const reservation = await databaseRequest('rpc/econ_reserve_rwe_search', 'POST', '{}');
      const permit = reservation.ok ? await reservation.json() : null;
      if (permit === false) return reply({ error: 'Today’s shared search allowance has been reached. Try again tomorrow.' }, 429);
      if (permit !== true) return reply({ error: 'The search allowance could not be checked. Try again later.' }, 503);

      const completion = ia ? iaSearchRequest({ query, unit: body.unit, window }, model) : synthesisRequest(query, body.level, null, model);
      // The native search response carries citations separately from generated text.
      // Prompt for JSON and validate it locally, since some tool modes ignore JSON mode.
      delete completion.response_format;
      completion.tools = [{ type: searchType }];
      completion.thinking = { type: 'disabled' };
      const response = await fetcher('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.DEEPSEEK_API_KEY },
        body: JSON.stringify(completion),
        signal: AbortSignal.timeout(75000)
      });
      if (response.status === 402) return reply({ error: 'Live search is unavailable. Ask the site owner to check DeepSeek billing.' }, 503);
      if (!response.ok) return reply({ error: 'DeepSeek search is temporarily unavailable.' }, response.status === 429 ? 429 : 502);

      const result = await response.json();
      const choice = result?.choices?.[0];
      const sources = providerSources(result, choice);
      if (ia) {
        if (!sources.length && choice?.finish_reason === 'stop') {
          return reply({ articles: [], limitations: 'The web search returned no citable article links. Try a more specific topic, country or policy.' });
        }
        return reply(validateIaArticles(choice, sources, window));
      }
      if (!sources.length && choice?.finish_reason === 'stop') {
        return reply({ examples: [], limitations: 'The web search returned no citable example links. Try naming a specific policy, place or period. No examples have been invented.', method: searchType });
      }
      return reply(validateSearchResult(result, sources, searchType));
    } catch (error) {
      if (error instanceof PublicError) return reply({ error: error.message }, error.status);
      return reply({ error: error.name === 'TimeoutError' ? 'The search timed out. Try a narrower request.' : 'Live search could not finish. Try again later.' }, 502);
    }
  };
}
