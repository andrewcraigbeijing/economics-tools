import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createPolicyDojoHandler } from '../backend/policy-dojo.mjs';

const origin = 'https://andrewcraigbeijing.github.io';
const config = {
  SUBMISSION_ALLOWED_ORIGINS: origin,
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'private-service-key',
  STUDENT_CLASS_CODE: 'class123456',
  DEEPSEEK_API_KEY: 'private-deepseek-key'
};
const caseData = { title:'A fictional city', unit:'Micro', context:'Bus travel is crowded and car use is rising.', question:'Using the information provided and your knowledge of economics, recommend a policy to reduce congestion.', evidence:['Car trips rose 20%.','Half of residents avoid cycling for safety.','The city has funds for one transport project.'] };
const generated = { title:'Bellmere transport choices', units:['Micro','Macro'], paragraphs:[
  'Bellmere has congested streets and crowded buses while its local economy grows. Investment in roads has not kept pace with travel demand.',
  'A transport survey found that many residents would cycle if protected routes were available. Low-income workers still depend on affordable buses.',
  'A new transport project would affect congestion and household journeys. Residents have different travel needs across the city.',
  'Officials face a limited budget. They want to reduce congestion while considering effects on public finances and low-income travel.'
], tables:[
  {title:'Journeys',columns:['Mode','Trips'],rows:[['Car','120'],['Bus','80'],['Cycle','20']]},
  {title:'Budget',columns:['Item','Amount'],rows:[['Transport','15'],['Maintenance','5'],['Tax revenue','20']]}
], diagram:{type:'bar',title:'Trips by mode',unit:'thousands',labels:['Car','Bus','Cycle'],values:[120,80,20]}, evidence:['Car trips: 120,000.','Bus trips: 80,000.','Cycle trips: 20,000.','Transport budget: 15 million.'], unitEvidence:{Micro:['Many residents would cycle if routes were safe.'],Macro:['Transport spending affects the public budget.']}, goal:'reduce congestion in Bellmere', excludedPolicy:'', question:'Using the information provided and your knowledge of economics, recommend a policy to reduce congestion in Bellmere.', style:'paper3_30' };
const request = (body, headers = {}) => new Request('https://project.supabase.co/functions/v1/policy-dojo', {
  method:'POST', headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)
});
const access = { 'X-Class-Code':'class123456' };

test('class access, quota, and evidence-based debate', async () => {
  const calls=[];
  const fetcher=async (url,options)=>{
    calls.push({url,options});
    if(url.includes('/rpc/')) return Response.json(true);
    if(url.includes('api.deepseek.com')) return Response.json({choices:[{message:{content:JSON.stringify({accepted:true,reply:'Fine. That case fact supports the policy.'})}}]});
    throw Error('Unexpected fetch');
  };
  const handler=createPolicyDojoHandler(config,{fetch:fetcher});
  const body={action:'debate',case:caseData,policy:'Build protected cycling lanes.',stage:1,message:'Protected lanes address the safety concern cited by half of residents.'};
  assert.equal((await handler(request(body))).status,401);
  assert.equal(calls.length,0);
  const accepted=await handler(request(body,access));
  assert.equal(accepted.status,200);
  assert.deepEqual(await accepted.json(),{accepted:true,reply:'Fine. That case fact supports the policy.'});
  assert.equal(calls.length,2);
  const provider=JSON.parse(calls[1].options.body);
  assert.equal(provider.model,'deepseek-chat');
  assert.match(provider.messages[0].content,/case evidence/i);
  assert.ok(!JSON.stringify(provider).includes('class123456'));
});

test('generated cases require rich structure and are saved before returning', async () => {
  const calls=[];
  const fetcher=async (url,options)=>{
    calls.push({url,options});
    if(url.includes('/econ_policy_dojo_cases?select=id&limit=1')) return Response.json([]);
    if(url.includes('/rpc/')) return Response.json(true);
    if(url.includes('api.deepseek.com')) return Response.json({choices:[{message:{content:JSON.stringify(generated)}}]});
    if(url.includes('/econ_policy_dojo_cases?select=id,created_at') && options.method==='POST') return Response.json([{id:'case-1',created_at:'2026-12-30T00:00:00Z'}]);
    throw Error('Unexpected fetch: '+url);
  };
  const handler=createPolicyDojoHandler(config,{fetch:fetcher});
  assert.equal((await handler(request({action:'generate',units:['Wrong']},access))).status,400);
  const response=await handler(request({action:'generate',units:['Micro','Macro']},access));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.id,'case-1');
  assert.equal(data.case.paragraphs.length,4);
  assert.equal(data.case.tables.length,2);
  assert.equal(data.case.diagram.labels.length,3);
  assert.equal(data.case.question,'Using the information provided and your knowledge of economics, recommend a policy to reduce congestion in Bellmere.');
  const stored=JSON.parse(calls.find(c=>c.url.includes('select=id,created_at')).options.body);
  assert.equal(stored.case_data.kind,'generated');
  assert.equal(stored.case_data.style,'paper3_30');
  assert.ok(!JSON.stringify(stored).includes('class123456'));
});

test('archive is publicly readable and paginated, but cross-origin reads are blocked',async()=>{
  const fetcher=async url=>{
    if(url.includes('econ_policy_dojo_cases?select=id,created_at,case_data')) {
      assert.match(url,/case_data->>style=eq\.paper3_30/);
      return Response.json([{id:'case-1',created_at:'2026-12-30T00:00:00Z',case_data:generated}]);
    }
    throw Error('Unexpected fetch');
  };
  const handler=createPolicyDojoHandler(config,{fetch:fetcher});
  const result=await handler(new Request('https://project.supabase.co/functions/v1/policy-dojo/cases?offset=0',{headers:{Origin:origin}}));
  assert.equal(result.status,200);
  assert.equal((await result.json()).cases[0].case.title,generated.title);
  assert.equal((await handler(new Request('https://project.supabase.co/functions/v1/policy-dojo/cases',{headers:{Origin:'https://other.example'}}))).status,403);
});

test('generated cases remain available in the shared archive on a later request', async () => {
  const saved = [];
  const fetcher = async (url, options = {}) => {
    if (url.includes('econ_policy_dojo_cases?select=id&limit=1')) return Response.json([]);
    if (url.includes('/rpc/')) return Response.json(true);
    if (url.includes('api.deepseek.com')) return Response.json({ choices: [{ message: { content: JSON.stringify(generated) } }] });
    if (url.includes('econ_policy_dojo_cases?select=id,created_at') && options.method === 'POST') {
      saved.push(JSON.parse(options.body).case_data);
      return Response.json([{ id: 'saved-case', created_at: '2027-01-01T00:00:00Z' }]);
    }
    if (url.includes('econ_policy_dojo_cases?select=id,created_at,case_data')) {
      return Response.json(saved.map(case_data => ({ id: 'saved-case', created_at: '2027-01-01T00:00:00Z', case_data })));
    }
    throw Error('Unexpected fetch: ' + url);
  };
  const handler = createPolicyDojoHandler(config, { fetch: fetcher });
  assert.equal((await handler(request({ action: 'generate', units: ['Micro', 'Macro'] }, access))).status, 200);
  const archive = await handler(new Request('https://project.supabase.co/functions/v1/policy-dojo/cases?offset=0', { headers: { Origin: origin } }));
  assert.equal(archive.status, 200);
  const result = await archive.json();
  assert.equal(result.cases[0].id, 'saved-case');
  assert.equal(result.cases[0].case.title, generated.title);
});

test('teacher case collection contains only thirty complete one-goal cases', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../policy-dojo-cases.js', import.meta.url), 'utf8'), sandbox);
  const cases = sandbox.window.ECON_POLICY_CASES;
  assert.equal(cases.length, 30);
  assert.equal(cases.filter(item => item.figure).length, 8);
  for (const item of cases) {
    assert.equal(item.paragraphs.length, 4, item.title);
    assert.equal(item.tables.length, 2, item.title);
    assert.doesNotMatch(item.paragraphs.join(' '), /\b(?:table|figure|chart|diagram)\s*\d+\b/i, item.title);
    assert.match(item.question, /^Using the information provided and your knowledge of economics, recommend a policy to (?:reduce|increase|improve|limit|protect)/i);
    assert.doesNotMatch(item.question, /justify|compare|while|and (?:reduce|increase|improve)/i);
  }
});

test('adapted past paper set remains available with single-goal questions', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../policy-dojo-past-paper-data.js', import.meta.url), 'utf8'), sandbox);
  const cases = sandbox.window.ECON_PAST_POLICY_CASES;
  assert.equal(cases.length, 8);
  for (const item of cases) {
    assert.match(item.question, /^Using the information provided and your knowledge of economics, recommend a policy to /);
    assert.doesNotMatch(item.question, /while|without|compare|justify/i);
  }
});

test('generation rejects a question with two goals', async () => {
  let saved = false;
  const fetcher = async url => {
    if (url.includes('econ_policy_dojo_cases?select=id&limit=1')) return Response.json([]);
    if (url.includes('/rpc/')) return Response.json(true);
    if (url.includes('api.deepseek.com')) return Response.json({ choices: [{ message: { content: JSON.stringify({ ...generated, goal: 'reduce congestion and increase exports' }) } }] });
    saved = true;
    return Response.json([]);
  };
  const handler = createPolicyDojoHandler(config, { fetch: fetcher });
  assert.equal((await handler(request({ action: 'generate', units: ['Micro', 'Macro'] }, access))).status, 502);
  assert.equal(saved, false);
});

test('generation rejects passages that explicitly point to a table', async () => {
  const fetcher = async url => {
    if (url.includes('econ_policy_dojo_cases?select=id&limit=1')) return Response.json([]);
    if (url.includes('/rpc/')) return Response.json(true);
    if (url.includes('api.deepseek.com')) return Response.json({ choices: [{ message: { content: JSON.stringify({ ...generated, paragraphs: ['Table 1 shows rising car travel.', ...generated.paragraphs.slice(1)] }) } }] });
    throw Error('A case with a table reference must not be saved');
  };
  const handler = createPolicyDojoHandler(config, { fetch: fetcher });
  assert.equal((await handler(request({ action: 'generate', units: ['Micro', 'Macro'] }, access))).status, 502);
});

test('summary requires four accepted stages and returns organized sections',async()=>{
  let calls=0;
  const fetcher=async url=>{
    calls++;
    if(url.includes('/rpc/'))return Response.json(true);
    return Response.json({choices:[{message:{content:JSON.stringify({opening:'Recommend bus lanes.',reasons:['First fact.','Second fact.','Third fact.'],limitation:'One case-based constraint.',judgement:'Benefits likely outweigh the cost.'})}}]});
  };
  const handler=createPolicyDojoHandler(config,{fetch:fetcher});
  const base={action:'summary',case:caseData,policy:'Build protected cycling lanes.',history:[1,2,3,4].map(stage=>({stage,accepted:true,student:`Argument ${stage} with case evidence`}))};
  assert.equal((await handler(request({...base,history:base.history.slice(0,3)},access))).status,400);
  assert.equal(calls,0);
  const result=await handler(request(base,access));
  assert.equal(result.status,200);
  assert.equal((await result.json()).summary.reasons.length,3);
});

test('origin and exhausted allowance block provider calls',async()=>{
  let calls=0;
  const handler=createPolicyDojoHandler(config,{fetch:async()=>{calls++;return Response.json(false)}});
  assert.equal((await handler(new Request('https://project.supabase.co/functions/v1/policy-dojo',{method:'POST',headers:{Origin:'https://other.example'}}))).status,403);
  assert.equal(calls,0);
  const response=await handler(request({action:'debate',case:caseData,policy:'Build protected cycling lanes.',stage:1,message:'Car use rose 20%, so protected lanes could reduce car trips.'},access));
  assert.equal(response.status,429);
  assert.equal(calls,1);
});
