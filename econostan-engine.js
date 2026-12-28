/* A deliberately simplified, deterministic development simulation. */
(function (root) {
  'use strict';

  const ROUNDS = 5;
  const BORROW_LIMIT = 2;
  const START = Object.freeze({
    poverty: 38, health: 52, education: 49, jobs: 43,
    inequality: 58, climate: 42, capacity: 48, corruption: 35, trade: 35
  });
  const GOALS = Object.freeze([
    { id: 'poverty', sdg: 1, title: 'Reduce poverty', metric: 'poverty', target: 30, direction: 'down', unit: '%' },
    { id: 'health', sdg: 3, title: 'Improve health access', metric: 'health', target: 63, direction: 'up', unit: '/100' },
    { id: 'education', sdg: 4, title: 'Improve education access', metric: 'education', target: 60, direction: 'up', unit: '/100' },
    { id: 'jobs', sdg: 8, title: 'Create decent work', metric: 'jobs', target: 54, direction: 'up', unit: '/100' },
    { id: 'inequality', sdg: 10, title: 'Narrow the income gap', metric: 'inequality', target: 51, direction: 'down', unit: '/100' },
    { id: 'climate', sdg: 13, title: 'Build climate resilience', metric: 'climate', target: 53, direction: 'up', unit: '/100' },
    { id: 'institutions', sdg: 16, title: 'Strengthen institutions', metric: 'institutions', target: 62, direction: 'up', unit: '/100' },
    { id: 'trade', sdg: 17, title: 'Diversify trade links', metric: 'trade', target: 47, direction: 'up', unit: '/100' }
  ]);
  const POLICIES = Object.freeze([
    { id: 'schools', title: 'Expand school access', cost: 4, benefit: 'More places now; skills and jobs later.', tradeoff: 'Takes time to translate into work.', now: { education: 3 }, later: [{ after: 1, effects: { education: 4 } }, { after: 2, effects: { jobs: 2 } }] },
    { id: 'clinics', title: 'Strengthen primary healthcare', cost: 4, benefit: 'Better access to basic care.', tradeoff: 'Needs staff and continuing funding.', now: { health: 6 }, later: [{ after: 1, effects: { poverty: -2, jobs: 1 } }] },
    { id: 'transfers', title: 'Targeted cash transfers', cost: 3, benefit: 'Lower poverty and the income gap quickly.', tradeoff: 'Does little for productive capacity on its own.', now: { poverty: -5, inequality: -3 }, later: [] },
    { id: 'audit', title: 'Audit procurement and train officials', cost: 3, benefit: 'Stronger delivery and lower corruption risk.', tradeoff: 'Benefits other programmes gradually.', reform: true, now: { capacity: 3 }, later: [{ after: 1, effects: { capacity: 5, corruption: -8 } }] },
    { id: 'roads', title: 'Build rural roads', cost: 5, benefit: 'Connect producers to markets; jobs follow.', tradeoff: 'Construction raises environmental pressure.', now: { trade: 3, climate: -2 }, later: [{ after: 1, effects: { jobs: 3, poverty: -1 } }] },
    { id: 'renewables', title: 'Invest in clean power and water', cost: 5, benefit: 'Improve resilience and basic services.', tradeoff: 'Large up-front cost.', now: { climate: 4, health: 1 }, later: [{ after: 1, effects: { climate: 5, health: 1 } }] },
    { id: 'microcredit', title: 'Expand access to small loans', cost: 3, benefit: 'Support small businesses and jobs.', tradeoff: 'Credit alone may not reach the poorest.', now: { jobs: 1 }, later: [{ after: 1, effects: { jobs: 2, poverty: -2 } }] },
    { id: 'customs', title: 'Simplify customs and regional trade', cost: 3, benefit: 'Reduce export delays and broaden partners.', tradeoff: 'Exposes some local firms to competition.', now: { trade: 4, inequality: 1 }, later: [{ after: 1, effects: { trade: 2, jobs: 2 } }] },
    { id: 'exports', title: 'Support new export industries', cost: 4, benefit: 'Diversify beyond one commodity.', tradeoff: 'Returns arrive slowly; can increase pollution.', now: { trade: 2, climate: -1 }, later: [{ after: 1, effects: { trade: 5, jobs: 2 } }] },
    { id: 'tariff', title: 'Temporary import tariff', cost: 2, benefit: 'Protect some jobs and raise customs revenue next round.', tradeoff: 'Higher prices and weaker trade links.', now: { jobs: 3, trade: -3, inequality: 2 }, later: [], revenueNextRound: 1 }
  ]);
  const METRICS = Object.freeze([
    { id: 'poverty', label: 'Poverty rate', unit: '%', lowerIsBetter: true, sdg: 1 },
    { id: 'health', label: 'Health access', unit: '/100', sdg: 3 },
    { id: 'education', label: 'Education access', unit: '/100', sdg: 4 },
    { id: 'jobs', label: 'Decent work', unit: '/100', sdg: 8 },
    { id: 'inequality', label: 'Income gap index', unit: '/100', lowerIsBetter: true, sdg: 10 },
    { id: 'climate', label: 'Climate resilience', unit: '/100', sdg: 13 },
    { id: 'capacity', label: 'Administrative capacity', unit: '/100', sdg: 16 },
    { id: 'corruption', label: 'Corruption risk', unit: '/100', lowerIsBetter: true, sdg: 16 },
    { id: 'trade', label: 'Trade diversification', unit: '/100', sdg: 17 }
  ]);

  const clamp = value => Math.max(0, Math.min(100, value));
  const institutions = metrics => Math.round((metrics.capacity + 100 - metrics.corruption) / 2);
  const goalValue = (metrics, goal) => goal.metric === 'institutions' ? institutions(metrics) : metrics[goal.metric];
  const goalMet = (metrics, goal) => goal.direction === 'down' ? goalValue(metrics, goal) <= goal.target : goalValue(metrics, goal) >= goal.target;
  const budget = game => Math.max(5, 9 + game.revenueBonus - Math.ceil(game.debt / 15));
  const implementation = metrics => Math.max(.55, Math.min(1.05, .7 + metrics.capacity / 250 - metrics.corruption / 350));

  function create(objectives) {
    if (!Array.isArray(objectives) || objectives.length !== 2 || new Set(objectives).size !== 2 || objectives.some(id => !GOALS.some(goal => goal.id === id))) {
      throw new Error('Choose two different development objectives.');
    }
    return { round: 1, objectives: [...objectives], metrics: { ...START }, debt: 15, revenueBonus: 0, pending: [], history: [] };
  }

  function apply(metrics, effects) {
    const actual = {};
    for (const [metric, change] of Object.entries(effects)) {
      const before = metrics[metric];
      metrics[metric] = clamp(before + change);
      if (metrics[metric] !== before) actual[metric] = metrics[metric] - before;
    }
    return actual;
  }
  function scaled(effects, factor) {
    return Object.fromEntries(Object.entries(effects).map(([metric, change]) => {
      const lowerIsBetter = metric === 'poverty' || metric === 'inequality' || metric === 'corruption';
      const helpful = lowerIsBetter ? change < 0 : change > 0;
      return [metric, helpful ? Math.round(change * factor) : change];
    }));
  }
  function shock(round, metrics) {
    if (round === 2) return { title: 'Commodity prices fall', detail: 'Export earnings and employment weaken. Broader trade links soften the blow.', effects: { trade: metrics.trade >= 45 ? -2 : -4, jobs: -2 } };
    if (round === 3) return { title: 'A dry season hits', detail: 'Households and clinics come under pressure. Greater resilience reduces the damage.', effects: { poverty: metrics.climate >= 50 ? 1 : 2, health: -1, climate: metrics.climate >= 50 ? -2 : -4 } };
    if (round === 4) return { title: 'A regional market opens', detail: 'Econostan can reach new buyers. Countries with stronger trade links gain more.', effects: { trade: metrics.trade >= 45 ? 4 : 2, jobs: metrics.trade >= 45 ? 2 : 1 } };
    return { title: 'No major external shock', detail: 'Use this round to pursue your objectives or repair earlier trade-offs.', effects: {} };
  }

  function advance(game, ids) {
    if (!game || game.round < 1 || game.round > ROUNDS) throw new Error('Start a new game first.');
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2 || new Set(ids).size !== ids.length) throw new Error('Choose one or two different policies.');
    const policies = ids.map(id => POLICIES.find(policy => policy.id === id));
    if (policies.some(policy => !policy)) throw new Error('Choose a listed policy.');
    const spending = policies.reduce((total, policy) => total + policy.cost, 0);
    const available = budget(game);
    if (spending > available + BORROW_LIMIT) throw new Error('These policies exceed the budget and borrowing limit.');
    const next = {
      ...game, metrics: { ...game.metrics }, debt: game.debt + Math.max(0, spending - available),
      revenueBonus: policies.reduce((total, policy) => total + (policy.revenueNextRound || 0), 0),
      pending: [...game.pending], history: [...game.history]
    };
    const before = { ...next.metrics };
    const factor = implementation(before);
    const delivered = [];
    const contributions = [];
    for (const policy of policies) {
      contributions.push({ title: policy.title, source: 'Chosen this round', effects: apply(next.metrics, scaled(policy.now, policy.reform ? 1 : factor)) });
      for (const delayed of policy.later) next.pending.push({ due: game.round + delayed.after, title: policy.title, effects: scaled(delayed.effects, policy.reform ? 1 : factor) });
    }
    next.pending = next.pending.filter(item => {
      if (item.due !== game.round) return true;
      contributions.push({ title: item.title, source: 'Earlier investment', effects: apply(next.metrics, item.effects) });
      delivered.push(item.title);
      return false;
    });
    const event = shock(game.round, next.metrics);
    contributions.push({ title: event.title, source: 'External event', effects: apply(next.metrics, event.effects) });
    const changes = Object.fromEntries(Object.keys(START).map(metric => [metric, next.metrics[metric] - before[metric]]));
    next.history.push({ round: game.round, policies: ids, spending, available, borrowed: Math.max(0, spending - available), factor: Math.round(factor * 100), delivered, event: event.title, changes, contributions });
    next.round = game.round + 1;
    return next;
  }

  root.EconostanEngine = { ROUNDS, BORROW_LIMIT, START, GOALS, POLICIES, METRICS, create, advance, budget, implementation, institutions, goalValue, goalMet, shock };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EconostanEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
