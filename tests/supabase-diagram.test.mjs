import assert from 'node:assert/strict';
import test from 'node:test';
import { createSupabaseDiagramHandler } from '../backend/supabase-diagram.mjs';

const origin = 'https://andrewcraigbeijing.github.io';
const endpoint = 'https://project.supabase.co/functions/v1/diagram-check';
const config = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-credential',
  DIAGRAM_VISION_API_KEY: 'synthetic-vision-credential',
  STUDENT_CLASS_CODE: 'synthetic-class-code'
};
const imageData = Buffer.from([255,216,255,192,0,11,8,0,10,0,20,3,1,2,3,255,217]).toString('base64');
const photo = {
  context: 'Show the effect of an indirect tax.',
  level: 'SL',
  diagramId: 'other',
  image: { mimeType: 'image/jpeg', data: imageData }
};
const feedback = {
  readability: 'clear', summary: 'The axes are readable.', limitations: 'Check the labels.',
  observed: { axes: [], curves: [], shifts: [] }, strengths: [], issues: [], nextSteps: []
};

function submit({ code = config.STUDENT_CLASS_CODE, website = origin, body = photo } = {}) {
  return new Request(endpoint, {
    method: 'POST',
    headers: { Origin: website, 'Content-Type': 'application/json', 'X-Class-Code': code },
    body: JSON.stringify(body)
  });
}

test('Supabase checks the class code and input before reserving a paid diagram review', async () => {
  let upstreamCalls = 0;
  const handle = createSupabaseDiagramHandler(config, { fetch: () => { upstreamCalls++; } });
  const preflight = await handle(new Request(endpoint, {
    method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Headers': 'apikey,x-class-code' }
  }));
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /X-Class-Code, Authorization, apikey/);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await handle(submit({ code: 'wrong-code' }))).status, 403);
  assert.equal((await handle(submit({ website: 'https://another.example' }))).status, 403);
  assert.equal((await handle(submit({ body: { ...photo, image: null } }))).status, 400);
  assert.equal(upstreamCalls, 0);
});

test('A signed-in teacher can review without a class code; unknown keys cannot spend quota', async () => {
  const teacherKey = 'synthetic-teacher-login-key';
  const workspaceBase = 'https://ws-test123.cn-beijing.maas.aliyuncs.com/compatible-mode/v1';
  const hashBytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teacherKey)));
  const teacherHash = Array.from(hashBytes, byte => byte.toString(16).padStart(2, '0')).join('');
  let reservations = 0;
  let providerCalls = 0;
  const handle = createSupabaseDiagramHandler({ ...config, DIAGRAM_VISION_BASE_URL: workspaceBase }, { fetch: async (url, options) => {
    if (url.includes('/rest/v1/econ_teachers?')) {
      assert.ok(url.endsWith('/econ_teachers?select=id,name,key_hash&active=eq.true'));
      return Response.json([{ id: 'teacher-id', name: 'Teacher', key_hash: teacherHash }]);
    }
    if (url.endsWith('/rpc/econ_reserve_diagram_review')) {
      reservations++;
      return Response.json(true);
    }
    providerCalls++;
    assert.equal(url, workspaceBase + '/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer ' + config.DIAGRAM_VISION_API_KEY);
    assert.ok(!options.body.includes(teacherKey));
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(feedback) } }] });
  }});
  const teacherRequest = key => new Request(endpoint, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(photo)
  });
  assert.equal((await handle(teacherRequest('unknown-teacher-key'))).status, 403);
  assert.equal(reservations, 0);
  assert.equal(providerCalls, 0);
  assert.equal((await handle(teacherRequest(teacherKey))).status, 200);
  assert.equal(reservations, 1);
  assert.equal(providerCalls, 1);
});

test('A teacher lookup failure is reported separately from an invalid login key', async () => {
  const handle = createSupabaseDiagramHandler(config, { fetch: async url => {
    assert.ok(url.includes('/rest/v1/econ_teachers?'));
    return Response.json({ error: 'Database unavailable' }, { status: 503 });
  }});
  const response = await handle(new Request(endpoint, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: 'Bearer synthetic-teacher-login-key' },
    body: JSON.stringify(photo)
  }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /could not be checked/i);
});

test('An invalid provider address keeps the live checker unavailable', async () => {
  const handle = createSupabaseDiagramHandler({ ...config, DIAGRAM_VISION_BASE_URL: 'https://other.example/compatible-mode/v1' }, {
    fetch: () => { throw new Error('No network request expected.'); }
  });
  const health = await handle(new Request(endpoint + '/health'));
  assert.deepEqual(await health.json(), { ready: false });
});

test('Supabase fails closed on refused reservations and keeps database and vision credentials separate', async () => {
  for (const [reservation, expected] of [[false, 429], [null, 503], [true, 200]]) {
    const calls = [];
    const handle = createSupabaseDiagramHandler(config, { fetch: async (url, options) => {
      calls.push(url);
      if (url === config.SUPABASE_URL + '/rest/v1/rpc/econ_reserve_diagram_review') {
        assert.equal(options.headers.apikey, config.SUPABASE_SERVICE_ROLE_KEY);
        assert.equal(options.body, '{}');
        return Response.json(reservation);
      }
      assert.equal(url, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer ' + config.DIAGRAM_VISION_API_KEY);
      assert.ok(options.body.includes(imageData));
      assert.ok(!options.body.includes(config.STUDENT_CLASS_CODE));
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(feedback) } }] });
    }});
    const response = await handle(submit());
    assert.equal(response.status, expected);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(calls.length, reservation === true ? 2 : 1);
    if (reservation === true) assert.equal((await response.json()).summary, feedback.summary);
  }
});
