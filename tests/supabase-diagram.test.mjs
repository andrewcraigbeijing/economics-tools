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
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /X-Class-Code, apikey/);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await handle(submit({ code: 'wrong-code' }))).status, 403);
  assert.equal((await handle(submit({ website: 'https://another.example' }))).status, 403);
  assert.equal((await handle(submit({ body: { ...photo, image: null } }))).status, 400);
  assert.equal(upstreamCalls, 0);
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
