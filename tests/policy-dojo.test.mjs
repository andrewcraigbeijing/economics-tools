import test from 'node:test';
import assert from 'node:assert/strict';
import { createPolicyDojoHandler } from '../backend/policy-dojo.mjs';

const origin = 'https://andrewcraigbeijing.github.io';
const config = {
  SUBMISSION_ALLOWED_ORIGINS: origin,
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'private-service-key',
  STUDENT_CLASS_CODE: 'class123456',
  DEEPSEEK_API_KEY: 'private-deepseek-key'
};
const caseData = { title: 'A fictional city', unit: 'Micro', context: 'Bus travel is crowded and car use is rising.', question: 'Recommend a transport policy.', evidence: ['Car trips rose 20%.', 'Half of residents avoid cycling for safety.', 'The city has funds for one transport project.'] };
const request = (body, headers = {}) => new Request('https://project.supabase.co/functions/v1/policy-dojo', {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
});

test('class access, quota, and a structured DeepSeek debate', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('/rpc/econ_reserve_policy_dojo_call')) return Response.json(true);
    if (url.includes('api.deepseek.com')) return Response.json({ choices: [{ message: { content: JSON.stringify({ accepted: true, reply: 'Fine. That case fact supports your point. Now give another reason.' }) } }] });
    throw Error('Unexpected fetch');
  };
  const handler = createPolicyDojoHandler(config, { fetch: fetcher });
  const body = { action: 'debate', case: caseData, policy: 'Build protected cycling lanes.', stage: 1, message: 'Protected lanes address the safety concern cited by half of residents.' };
  const denied = await handler(request(body));
  assert.equal(denied.status, 401);
  assert.equal(calls.length, 0);
  const accepted = await handler(request(body, { 'X-Class-Code': 'class123456' }));
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), { accepted: true, reply: 'Fine. That case fact supports your point. Now give another reason.' });
  assert.equal(calls.length, 2);
  const provider = JSON.parse(calls[1].options.body);
  assert.equal(provider.model, 'deepseek-chat');
  assert.match(provider.messages[1].content, /protected cycling lanes/i);
  assert.ok(!JSON.stringify(provider).includes('class123456'));
});

test('generation requires a valid unit and validates the returned case', async () => {
  let providerCalls = 0;
  const fetcher = async url => {
    if (url.includes('/rpc/')) return Response.json(true);
    providerCalls++;
    return Response.json({ choices: [{ message: { content: JSON.stringify(caseData) } }] });
  };
  const handler = createPolicyDojoHandler(config, { fetch: fetcher });
  assert.equal((await handler(request({ action: 'generate', unit: 'Wrong' }, { 'X-Class-Code': 'class123456' }))).status, 400);
  const response = await handler(request({ action: 'generate', unit: 'Micro' }, { 'X-Class-Code': 'class123456' }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).case.title, caseData.title);
  assert.equal(providerCalls, 1);
});

test('origin and exhausted allowance block provider calls', async () => {
  let calls = 0;
  const handler = createPolicyDojoHandler(config, { fetch: async () => { calls++; return Response.json(false); } });
  const crossOrigin = new Request('https://project.supabase.co/functions/v1/policy-dojo', { method: 'POST', headers: { Origin: 'https://other.example' } });
  assert.equal((await handler(crossOrigin)).status, 403);
  assert.equal(calls, 0);
  const response = await handler(request({ action: 'generate', unit: 'Micro' }, { 'X-Class-Code': 'class123456' }));
  assert.equal(response.status, 429);
  assert.equal(calls, 1);
});
