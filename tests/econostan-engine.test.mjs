import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../econostan-engine.js');

assert.throws(() => E.create(['poverty', 'poverty']), /two different/);
assert.throws(() => E.create(['poverty', 'unknown']), /two different/);

const start = E.create(['poverty', 'institutions']);
assert.equal(E.budget(start), 8);
assert.equal(E.institutions(start.metrics), 57);
assert.throws(() => E.advance(start, []), /one or two/);
assert.throws(() => E.advance(start, ['roads', 'roads']), /different/);
assert.throws(() => E.advance(start, ['missing']), /listed/);

const protectedMarket = E.advance(start, ['tariff']);
assert.ok(protectedMarket.metrics.jobs > start.metrics.jobs);
assert.ok(protectedMarket.metrics.trade < start.metrics.trade);
assert.ok(protectedMarket.metrics.inequality > start.metrics.inequality);
assert.equal(E.budget(protectedMarket), 9, 'Tariff revenue should last into the next budget.');
assert.ok(E.shock(2, { ...start.metrics, trade: 45 }).effects.trade > E.shock(2, { ...start.metrics, trade: 44 }).effects.trade);
assert.ok(E.shock(3, { ...start.metrics, climate: 50 }).effects.climate > E.shock(3, { ...start.metrics, climate: 49 }).effects.climate);

const invested = E.advance(start, ['roads', 'renewables']);
assert.equal(start.round, 1, 'An earlier game snapshot must stay unchanged.');
assert.equal(start.metrics.trade, 35);
assert.equal(invested.history[0].borrowed, 2);
assert.equal(invested.debt, 17);
assert.equal(E.budget(invested), 7, 'Borrowing increases next round’s debt service.');
for (const metric of E.METRICS) {
  const explained = invested.history[0].contributions.reduce((total, item) => total + (item.effects[metric.id] || 0), 0);
  assert.equal(explained, invested.history[0].changes[metric.id], `The ${metric.label} result must be traceable to its causes.`);
}
assert.ok(invested.pending.some(item => item.title === 'Build rural roads'));
assert.throws(() => E.advance(invested, ['roads', 'renewables']), /budget and borrowing/);

const delivered = E.advance(invested, ['transfers']);
const withoutRoads = E.advance(E.advance(start, ['renewables']), ['transfers']);
assert.ok(delivered.metrics.jobs > withoutRoads.metrics.jobs, 'Roads create delayed jobs despite the round-two shock.');
assert.ok(delivered.history[1].delivered.includes('Build rural roads'));
assert.ok(delivered.metrics.poverty < invested.metrics.poverty);

const afterAudit = E.advance(start, ['audit']);
const maturedAudit = E.advance(afterAudit, ['transfers']);
assert.ok(maturedAudit.metrics.capacity > afterAudit.metrics.capacity);
assert.ok(maturedAudit.metrics.corruption < afterAudit.metrics.corruption);
assert.ok(E.implementation(maturedAudit.metrics) > E.implementation(start.metrics), 'Institutional reform should improve later delivery.');

let finished = E.create(['poverty', 'institutions']);
for (let round = 1; round <= E.ROUNDS; round++) finished = E.advance(finished, ['transfers', 'audit']);
assert.equal(finished.round, E.ROUNDS + 1);
assert.equal(finished.history.length, E.ROUNDS);
assert.ok(E.GOALS.filter(goal => finished.objectives.includes(goal.id)).every(goal => E.goalMet(finished.metrics, goal)));
assert.throws(() => E.advance(finished, ['transfers']), /new game/);

console.log('PASS: objectives, fiscal limits, borrowing, delayed effects, shocks, institutions, and five-round completion.');
