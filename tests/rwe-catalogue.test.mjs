import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { KB: { sources: [] } };
context.window = context;
vm.createContext(context);
for (const file of ['genie-data.js', 'archive-data.js', 'rwe-catalogue-data.js', 'rwe-matcher.js']) {
  vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}
const cases = context.RWE_CASES;
const search = (query, level = 'SL') => context.rankRweCases(query, cases, level).matches.map(result => result.case);

test('all spreadsheet examples are loaded with distinct IDs and cited source links', () => {
  const imported = cases.filter(item => item.source === 'catalogue1000');
  assert.equal(imported.length, 1000);
  assert.equal(new Set(imported.map(item => item.id)).size, 1000);
  assert.equal(imported.filter(item => item.kind === 'indicator').length, 997);
  assert.equal(imported.filter(item => item.kind === 'event').length, 3);
  for (const item of imported) {
    assert.match(item.sourceUrl, /^https:\/\//);
    assert.match(item.contextUrl, /^https:\/\//);
    assert.ok(item.contextScope);
  }
});

test('country, observation year and topic narrow a statistical request', () => {
  const hits = search('inflation in China in 2023');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'RWE-0986');
  assert.deepEqual([...search('electricity access in Zimbabwe in 2024').map(item => item.id)], ['RWE-0006']);
  assert.ok(search('US inflation 2023').every(item => item.country === 'United States'));
  assert.ok(search('Give us inflation examples').some(item => item.country !== 'United States'));
});

test('a suggested policy is never passed off as an observed policy', () => {
  assert.equal(search('carbon tax in France in 2023').length, 0);
  assert.ok(search('tax to reduce pollution').every(item => item.kind !== 'indicator'));
});

test('existing historical cases still serve policy queries', () => {
  assert.equal(search('trade protection and jobs')[0].id, 'tariffs');
  assert.ok(search('pollution and market failure').every(item => item.kind !== 'indicator'));
  assert.equal(search('US tariffs in 2018')[0].id, 'tariffs');
});

test('HL-only historical cases do not appear for SL students', () => {
  assert.ok(search('Microsoft monopoly', 'SL').every(item => item.level !== 'HL'));
});
