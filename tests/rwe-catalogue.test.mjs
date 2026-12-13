import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { KB: { sources: [] } };
context.window = context;
vm.createContext(context);
for (const file of ['genie-data.js', 'archive-data.js', 'rwe-matcher.js']) {
  vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}
const cases = context.RWE_CASES;
const search = (query, level = 'SL') => context.rankRweCases(query, cases, level).matches.map(result => result.case);

test('RWE Genie loads only the curated textbook and PDF archive cases', () => {
  assert.equal(cases.length, 36);
  assert.equal(new Set(cases.map(item => item.id)).size, 36);
  assert.ok(cases.every(item => !item.id.startsWith('REV-') && !item.id.startsWith('ARC-') && !item.id.startsWith('RWE-')));
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!page.includes('rwe-archive-catalogue.js') && !page.includes('rwe-catalogue-data.js'));
});

test('topic requests still find existing study examples', () => {
  assert.equal(search('carbon tax to reduce pollution')[0].id, 'archive-bc');
  assert.equal(search('trade protection and jobs')[0].id, 'tariffs');
  assert.equal(search('microcredit')[0].id, 'grameen');
});

test('unsupported country-year requests do not get an invented match', () => {
  assert.equal(search('carbon tax in France 2023').length, 0);
  assert.equal(search('deflation in Japan')[0].id, 'archive-japan-deflation');
});

test('HL-only cases do not appear for SL students', () => {
  assert.ok(search('Microsoft monopoly', 'SL').every(item => item.level !== 'HL'));
});
