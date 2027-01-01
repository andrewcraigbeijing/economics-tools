import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../diagram-flashcards.js');
require('../diagram-blitz-extra.js');

test('Diagram Blitz has a broad, distinct catalogue in every course unit', () => {
  const all = [...globalThis.EconDiagramCards.decks, ...globalThis.ECON_BLITZ_EXTRA_CARDS];
  assert.ok(globalThis.ECON_BLITZ_EXTRA_CARDS.length >= 24);
  assert.equal(new Set(all.map(card => card.id)).size, all.length);
  assert.equal(new Set(all.map(card => card.title)).size, all.length);
  for (const unit of [2, 3, 4]) {
    const cards = all.filter(card => card.unit === unit && !card.level);
    assert.ok(cards.length >= 12, `Unit ${unit} has too few diagrams`);
    for (const card of cards) {
      const svg = globalThis.EconDiagramCards.svg(card, true);
      assert.match(svg, /<svg /);
      assert.match(svg, /viewBox="0 0 800 520"/);
      assert.ok(svg.includes('stroke='), `${card.id} has no drawing`);
      assert.ok(card.answer.length > 40, `${card.id} needs feedback`);
    }
  }
});
