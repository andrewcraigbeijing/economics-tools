import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../diagram-flashcards.js');
require('../diagram-blitz-extra.js');
require('../diagram-blitz-hundred.js');

test('Diagram Blitz has a broad, distinct catalogue in every course unit', () => {
  const added = globalThis.ECON_BLITZ_HUNDRED_CARDS;
  const all = [...globalThis.EconDiagramCards.decks, ...globalThis.ECON_BLITZ_EXTRA_CARDS, ...added];
  assert.ok(globalThis.ECON_BLITZ_EXTRA_CARDS.length >= 24);
  assert.equal(added.length, 100);
  assert.equal(new Set(added.map(card => card.body())).size, 100);
  assert.equal(new Set(all.map(card => card.id)).size, all.length);
  const families = new Map();
  for (const card of added) families.set(card.family, [...(families.get(card.family) || []), card]);
  assert.equal(families.size, 20);
  for (const variants of families.values()) {
    assert.equal(variants.length, 5);
    assert.equal(new Set(variants.map(card => card.title)).size, 1);
    assert.equal(new Set(variants.map(card => card.body())).size, 5);
  }
  for (const unit of [2, 3, 4]) {
    const cards = all.filter(card => card.unit === unit && !card.level);
    assert.ok(cards.length >= 40, `Unit ${unit} has too few diagrams`);
    for (const card of cards) {
      const svg = globalThis.EconDiagramCards.svg(card, true);
      assert.match(svg, /<svg /);
      assert.match(svg, /viewBox="0 0 800 520"/);
      assert.ok(svg.includes('stroke='), `${card.id} has no drawing`);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${card.id} has invalid coordinates`);
      assert.ok(card.answer.length > 40, `${card.id} needs feedback`);
    }
  }
});
