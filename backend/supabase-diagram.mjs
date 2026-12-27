import { handleDiagramRequest, visionEndpoint } from './diagram-check.mjs';

const defaultOrigin = 'https://andrewcraigbeijing.github.io';
const allowedRoutes = new Set(['/diagram-check', '/functions/v1/diagram-check']);

async function matchesClassCode(provided, expected) {
  if (!provided || !expected || provided.length > 256) return false;
  const encoder = new TextEncoder();
  const [actual, target] = await Promise.all(
    [provided, expected].map(async value =>
      new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
    )
  );
  let difference = 0;
  for (let i = 0; i < target.length; i++) difference |= actual[i] ^ target[i];
  return difference === 0;
}

async function teacherKeyHash(key) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createSupabaseDiagramHandler(config, { fetch: fetcher = fetch } = {}) {
  const allowedOrigins = (config.SUBMISSION_ALLOWED_ORIGINS || defaultOrigin)
    .split(',').map(origin => origin.trim()).filter(Boolean);
  const databaseUrl = config.SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = config.SUPABASE_SERVICE_ROLE_KEY;
  const classCode = config.STUDENT_CLASS_CODE;
  let visionAddressValid = false;
  try { visionEndpoint(config.DIAGRAM_VISION_BASE_URL); visionAddressValid = true; } catch {}
  const configured = Boolean(config.DIAGRAM_VISION_API_KEY && visionAddressValid && databaseUrl?.startsWith('https://') &&
    serviceKey && classCode?.length >= 8 && classCode.length <= 256 &&
    /^[A-Za-z0-9._-]+$/.test(config.DIAGRAM_VISION_MODEL || 'qwen3-vl-235b-a22b-instruct'));

  async function databaseRequest(path, method = 'GET') {
    return fetcher(databaseUrl + '/rest/v1/' + path, {
      method,
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      ...(method === 'POST' ? { body: '{}' } : {}),
      signal: AbortSignal.timeout(10000)
    });
  }

  async function matchesTeacherKey(authorization) {
    if (!authorization?.startsWith('Bearer ')) return false;
    const key = authorization.slice(7);
    if (!key || key.length > 256) return false;
    const hash = await teacherKeyHash(key);
    // Use the same teacher roster lookup as the working submissions inbox.
    const response = await databaseRequest('econ_teachers?select=id,name,key_hash&active=eq.true');
    if (!response.ok) throw new Error('Teacher lookup unavailable');
    const accounts = await response.json();
    if (!Array.isArray(accounts)) throw new Error('Invalid teacher lookup');
    return accounts.some(account => account.key_hash === hash);
  }

  async function reserveQuota() {
    try {
      const response = await databaseRequest('rpc/econ_reserve_diagram_review', 'POST');
      if (!response.ok) return new Response(null, { status: 503 });
      const permit = await response.json();
      if (permit === true) return new Response(null, { status: 204 });
      if (permit === false) return new Response(null, { status: 429 });
    } catch {
      // Stop before contacting the paid provider if a reservation cannot be confirmed.
    }
    return new Response(null, { status: 503 });
  }

  return async request => {
    const origin = request.headers.get('Origin');
    const originAllowed = allowedOrigins.includes(origin);
    const headers = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(originAllowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {})
    };
    const reply = (data, status = 200) => Response.json(data, { status, headers });
    const path = new URL(request.url).pathname;
    const isHealth = path.endsWith('/health') && allowedRoutes.has(path.slice(0, -7));
    if (origin && !originAllowed) return reply({ error: 'This website is not allowed to use the image checker.' }, 403);

    if (isHealth && request.method === 'GET') {
      if (!configured || !allowedOrigins.length) return reply({ ready: false });
      try {
        const response = await databaseRequest('econ_diagram_usage?select=usage_day&limit=1');
        return reply({ ready: response.ok });
      } catch {
        return reply({ ready: false });
      }
    }
    if (!allowedRoutes.has(path)) return reply({ error: 'Not found.' }, 404);
    if (!originAllowed) return reply({ error: 'Open the diagram checker from Econ Studio.' }, 403);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Class-Code, Authorization, apikey',
        'Access-Control-Max-Age': '600'
      }});
    }
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    if (!configured) return reply({ error: 'AI diagram feedback is not connected yet.' }, 503);
    if (!await matchesClassCode(request.headers.get('X-Class-Code'), classCode)) {
      let teacherAccess;
      try {
        teacherAccess = await matchesTeacherKey(request.headers.get('Authorization'));
      } catch {
        return reply({ error: 'Teacher access could not be checked. Try again shortly.' }, 503);
      }
      if (!teacherAccess) return reply({ error: request.headers.has('Authorization')
        ? 'Teacher login was not accepted. Sign out, then sign in again.'
        : 'Enter your class submission code.' }, 403);
    }
    return handleDiagramRequest(request, {
      ALLOWED_ORIGINS: allowedOrigins.join(','),
      DIAGRAM_VISION_PROVIDER: 'qwen',
      DIAGRAM_VISION_API_KEY: config.DIAGRAM_VISION_API_KEY,
      DIAGRAM_VISION_MODEL: config.DIAGRAM_VISION_MODEL,
      DIAGRAM_VISION_BASE_URL: config.DIAGRAM_VISION_BASE_URL
    }, { fetch: fetcher, reserveQuota });
  };
}
