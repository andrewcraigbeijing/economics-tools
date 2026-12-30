import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { KB: { sources: [] } };
context.window = context;
vm.createContext(context);
for (const file of ['genie-data.js', 'archive-data.js', 'reviewed-rwe-data.js', 'rwe-matcher.js']) {
  vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}
const cases = context.RWE_CASES;
const search = (query, level = 'SL') => context.rankRweCases(query, cases, level).matches.map(result => result.case);

test('RWE Genie loads the reviewed cases alongside the existing collection', () => {
  assert.equal(cases.length, 173);
  assert.equal(new Set(cases.map(item => item.id)).size, 173);
  assert.equal(cases.filter(item => item.reviewed).length, 137);
  assert.equal(cases.filter(item => item.scopeCheck).length, 25);
  assert.ok(cases.filter(item => item.reviewed).every(item => item.links.length === 2));
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes('reviewed-rwe-data.js'));
});

test('topic requests still find existing study examples', () => {
  assert.ok(search('carbon tax to reduce pollution').some(item => item.id === 'archive-bc'));
  assert.ok(search('trade protection and jobs').some(item => item.id === 'tariffs'));
  assert.equal(search('microcredit')[0].id, 'grameen');
});

test('archive search does not repeat one policy event to fill three slots', () => {
  const sugaryDrinks = search('sugar tax', 'HL');
  assert.ok(sugaryDrinks.some(item => /Berkeley/i.test(item.title)));
  assert.equal(sugaryDrinks.filter(item => /Berkeley/i.test(item.title)).length, 1);
  assert.ok(sugaryDrinks.length <= 3);
});

test('reviewed cases answer specific topic, place and date requests', () => {
  assert.equal(search('Singapore electronic road pricing')[0].id, 'reviewed-rev-004');
  assert.equal(search('Norway electric vehicle incentives')[0].id, 'reviewed-rev-005');
  assert.equal(search('rare earth export restrictions China 2010')[0].id, 'reviewed-arc-003');
  assert.equal(search('South Africa apartheid')[0].id, 'reviewed-arc-125');
  assert.ok(search('interventionist supply side policy').some(item => item.reviewed));
});

test('every reviewed case is findable by its own title', () => {
  for (const item of cases.filter(item => item.reviewed)) {
    assert.ok(search(item.title, 'HL').some(match => match.id === item.id), item.id);
  }
});

test('unsupported country-year requests do not get an invented match', () => {
  assert.equal(search('carbon tax in France 2023').length, 0);
  assert.ok(search('deflation in Japan').some(item => item.id === 'archive-japan-deflation'));
});

test('HL-only cases do not appear for SL students', () => {
  assert.ok(search('Microsoft monopoly', 'SL').every(item => item.level !== 'HL'));
});
