import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = { KB: { sources: [] } };
context.window = context;
vm.createContext(context);
for (const file of ['genie-data.js', 'archive-data.js', 'rwe-archive-catalogue.js', 'rwe-matcher.js']) {
  vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context);
}
const cases = context.RWE_CASES;
const search = (query, level = 'SL') => context.rankRweCases(query, cases, level).matches.map(result => result.case);

test('the previous spreadsheet is removed and the replacement catalogue is loaded', () => {
  assert.equal(cases.length, 172);
  assert.equal(cases.filter(item => item.kind === 'reviewed').length, 12);
  assert.equal(cases.filter(item => item.kind === 'archiveLead').length, 124);
  assert.equal(cases.some(item => /^RWE-\d{4}$/.test(item.id)), false);
  assert.equal(cases.some(item => item.id === 'ARC-079'), false);
  assert.equal(new Set(cases.map(item => item.id)).size, 172);
});

test('reviewed cases have two public citations; archive leads have a PDF page', () => {
  for (const item of cases.filter(item => item.kind === 'reviewed')) {
    assert.match(item.sourceUrl, /^https:\/\//);
    assert.match(item.contextUrl, /^https:\/\//);
  }
  for (const item of cases.filter(item => item.kind === 'archiveLead')) {
    assert.ok(item.page);
    assert.equal(item.sourceUrl, undefined);
  }
});

test('topic searches prefer a relevant reviewed or curated case', () => {
  assert.equal(search('congestion pricing')[0].id, 'REV-004');
  assert.equal(search('sugar tax')[0].id, 'REV-003');
  assert.deepEqual([...search('tariffs and jobs').map(item => item.id)], ['REV-007', 'tariffs']);
  assert.equal(search('carbon trading China 2021')[0].id, 'REV-006');
});

test('unverified archive leads remain searchable without crowding out stronger sources', () => {
  const hits = search('deflation in Japan');
  assert.equal(hits[0].id, 'archive-japan-deflation');
  assert.equal(hits[1].id, 'ARC-037');
  assert.equal(search('interest rates in China').length, 0);
});

test('HL-only historical cases do not appear for SL students', () => {
  assert.ok(search('Microsoft monopoly', 'SL').every(item => item.level !== 'HL'));
});
