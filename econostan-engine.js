/* Fictional, reproducible teaching model. These numbers are not empirical forecasts. */
(function (root) {
  'use strict';
  const ROUNDS = 10;
  const ADVICE_BONUS = 2;
  const CORRUPTION_SHIFT = 3;
  const METRICS = [
    ['poverty', 'Poverty rate', '%', true], ['food', 'Food security', '/100'],
    ['health', 'Health access', '/100'], ['education', 'Education access', '/100'],
    ['gender', 'Gender equality', '/100'], ['water', 'Clean water access', '/100'],
    ['energy', 'Clean energy access', '/100'], ['jobs', 'Decent work', '/100'],
    ['infrastructure', 'Infrastructure', '/100'], ['inequality', 'Income gap index', '/100', true],
    ['urban', 'Sustainable settlements', '/100'], ['production', 'Responsible production', '/100'],
    ['climate', 'Climate resilience', '/100'], ['ocean', 'Waterway and marine health', '/100'],
    ['land', 'Land ecosystems', '/100'], ['capacity', 'Administrative capacity', '/100'],
    ['corruption', 'Corruption risk', '/100', true], ['partnerships', 'Partnerships', '/100'],
    ['trade', 'Export diversification', '/100'], ['gdp', 'GDP per capita', '$'],
    ['inflation', 'Inflation', '%', true], ['debt', 'Public debt', '$bn', true]
  ].map(([id, label, unit, lowerIsBetter = false]) => ({ id, label, unit, lowerIsBetter }));
  const SDGS = [
    ['No poverty', 'poverty', 'down', 8], ['Zero hunger', 'food', 'up', 8],
    ['Good health and well-being', 'health', 'up', 8], ['Quality education', 'education', 'up', 8],
    ['Gender equality', 'gender', 'up', 8], ['Clean water and sanitation', 'water', 'up', 8],
    ['Affordable and clean energy', 'energy', 'up', 8], ['Decent work and economic growth', 'jobs', 'up', 8],
    ['Industry, innovation and infrastructure', 'infrastructure', 'up', 8], ['Reduced inequalities', 'inequality', 'down', 7],
    ['Sustainable cities and communities', 'urban', 'up', 8], ['Responsible consumption and production', 'production', 'up', 8],
    ['Climate action', 'climate', 'up', 8], ['Life below water', 'ocean', 'up', 8],
    ['Life on land', 'land', 'up', 8], ['Peace, justice and strong institutions', 'institutions', 'up', 8],
    ['Partnerships for the goals', 'partnerships', 'up', 8]
  ].map(([title, metric, direction, step], index) => ({ id: `sdg${index + 1}`, sdg: index + 1, title, metric, direction, step }));
  const MACRO_GOALS = [
    { id: 'hdi', title: 'Raise the HDI proxy', metric: 'hdi', direction: 'up', step: .05 },
    { id: 'gdp', title: 'Raise GDP per capita', metric: 'gdp', direction: 'up', step: 350 },
    { id: 'unemployment', title: 'Reduce unemployment', metric: 'unemployment', direction: 'down', step: 3 },
    { id: 'inflation', title: 'Reduce inflation', metric: 'inflation', direction: 'down', step: 2 }
  ];
  const POLICIES = [
    { id: 'schools', title: 'Expand schools', cost: 4, focus: ['education', 'gender'], benefit: 'More school places now; skills and jobs later.', tradeoff: 'Takes time to raise productivity.', now: { education: 3, gender: 1 }, later: [{ after: 1, effects: { education: 4 } }, { after: 2, effects: { jobs: 2, gdp: 45 } }] },
    { id: 'clinics', title: 'Strengthen primary healthcare', cost: 4, focus: ['health', 'poverty'], benefit: 'Improve care and attendance.', tradeoff: 'Needs continuing staff and supplies.', now: { health: 5 }, later: [{ after: 1, effects: { poverty: -2, jobs: 1, gdp: 25 } }] },
    { id: 'transfers', title: 'Targeted cash transfers', cost: 3, focus: ['poverty', 'inequality'], benefit: 'Reduce hardship and the income gap quickly.', tradeoff: 'Adds little productive capacity alone.', now: { poverty: -4, inequality: -3, food: 1 }, later: [] },
    { id: 'audit', title: 'Audit procurement and train officials', cost: 3, focus: ['capacity', 'corruption'], benefit: 'Improve delivery and reduce leakage.', tradeoff: 'Reform takes time to mature.', reform: true, now: { capacity: 3 }, later: [{ after: 1, effects: { capacity: 5, corruption: -7 } }] },
    { id: 'roads', title: 'Build rural roads', cost: 5, focus: ['infrastructure', 'trade'], benefit: 'Connect producers to markets.', tradeoff: 'Construction pressures land and emissions.', now: { infrastructure: 4, trade: 2, land: -1, climate: -1 }, later: [{ after: 1, effects: { jobs: 2, gdp: 60, poverty: -1 } }] },
    { id: 'renewables', title: 'Invest in clean power', cost: 5, focus: ['energy', 'climate'], benefit: 'Expand electricity and resilience.', tradeoff: 'Large up-front cost.', now: { energy: 5, climate: 2 }, later: [{ after: 1, effects: { energy: 4, climate: 3, gdp: 35 } }] },
    { id: 'microcredit', title: 'Expand small-business credit', cost: 3, focus: ['jobs', 'poverty'], benefit: 'Support firms and employment.', tradeoff: 'Credit may miss the poorest.', now: { jobs: 2 }, later: [{ after: 1, effects: { poverty: -2, gdp: 55 } }] },
    { id: 'customs', title: 'Simplify customs and regional trade', cost: 3, focus: ['trade', 'jobs'], benefit: 'Cut export delays and widen markets.', tradeoff: 'Some local firms face competition.', now: { trade: 4, partnerships: 2, inequality: 1, inflation: -1 }, later: [{ after: 1, effects: { trade: 2, jobs: 2, gdp: 65 } }] },
    { id: 'exports', title: 'Support new export industries', cost: 4, focus: ['trade', 'jobs'], benefit: 'Diversify away from one commodity.', tradeoff: 'Can increase industrial pollution.', now: { trade: 3, gdp: 45, production: -1 }, later: [{ after: 1, effects: { trade: 4, jobs: 2, gdp: 55 } }] },
    { id: 'tariff', title: 'Temporary import tariff', cost: 2, focus: ['jobs', 'gdp'], benefit: 'Shelter some jobs and raise customs revenue next year.', tradeoff: 'Raises prices and weakens trade links.', now: { jobs: 2, gdp: 30, trade: -3, inequality: 1, inflation: 1 }, later: [], revenueNextRound: 1 },
    { id: 'farming', title: 'Improve irrigation and farming', cost: 4, focus: ['food', 'poverty'], benefit: 'Raise food security and farm incomes.', tradeoff: 'Irrigation can strain land and water.', now: { food: 5, land: -1 }, later: [{ after: 1, effects: { poverty: -2, gdp: 40 } }] },
    { id: 'water', title: 'Extend safe water and sanitation', cost: 4, focus: ['water', 'health'], benefit: 'Improve water access and reduce illness.', tradeoff: 'Pipes require maintenance.', now: { water: 5, health: 1 }, later: [{ after: 1, effects: { health: 2, urban: 2 } }] },
    { id: 'gender', title: 'Remove barriers for women and girls', cost: 3, focus: ['gender', 'education'], benefit: 'Improve equal access to study and work.', tradeoff: 'Labour gains arrive gradually.', now: { gender: 5, education: 1 }, later: [{ after: 1, effects: { jobs: 2, gdp: 35 } }] },
    { id: 'housing', title: 'Upgrade housing and public transport', cost: 4, focus: ['urban', 'infrastructure'], benefit: 'Improve settlements and mobility.', tradeoff: 'Building has an environmental footprint.', now: { urban: 5, infrastructure: 2, climate: -1 }, later: [{ after: 1, effects: { health: 1, jobs: 1 } }] },
    { id: 'circular', title: 'Support cleaner production', cost: 3, focus: ['production', 'climate'], benefit: 'Use resources more efficiently.', tradeoff: 'Firms pay adjustment costs at first.', now: { production: 5, jobs: -1 }, later: [{ after: 1, effects: { climate: 2, ocean: 2, gdp: 25 } }] },
    { id: 'conservation', title: 'Protect forests and waterways', cost: 3, focus: ['land', 'ocean'], benefit: 'Restore habitats and downstream water.', tradeoff: 'Some land uses face restrictions.', now: { land: 4, ocean: 4, jobs: -1 }, later: [{ after: 1, effects: { food: 1, climate: 2 } }] },
    { id: 'stability', title: 'Price stability programme', cost: 3, focus: ['inflation', 'gdp'], benefit: 'Reduce price pressures and uncertainty.', tradeoff: 'Tighter demand may slow employment.', now: { inflation: -2, jobs: -1 }, later: [{ after: 1, effects: { inflation: -1, gdp: 30 } }] },
    { id: 'publicworks', title: 'National employment programme', cost: 4, focus: ['jobs', 'poverty'], benefit: 'Create paid work and household income.', tradeoff: 'Adds recurring public spending.', now: { jobs: 3, poverty: -1 }, later: [{ after: 1, effects: { gdp: 40, infrastructure: 1 } }] },
    { id: 'tradefinance', title: 'Export finance programme', cost: 3, focus: ['trade', 'partnerships'], benefit: 'Help firms enter new export markets.', tradeoff: 'Public guarantees can support weak firms.', now: { trade: 3, partnerships: 2 }, later: [{ after: 1, effects: { jobs: 1, gdp: 40 } }] }
  ];
  const PROJECT_CONFIG = {
    schools: ['micro', 3, { education: 1 }], clinics: ['micro', 2, { health: 1 }],
    transfers: ['macro', 1], audit: ['macro', 2, { capacity: 1 }],
    roads: ['micro', 3, { infrastructure: 1 }], renewables: ['macro', 3, { energy: 1 }],
    microcredit: ['micro', 2, { jobs: 1 }], customs: ['global', 2, { trade: 1 }],
    exports: ['global', 3, { trade: 1 }], tariff: ['global', 1],
    farming: ['micro', 2, { food: 1 }], water: ['micro', 3, { water: 1 }],
    gender: ['micro', 2, { gender: 1 }], housing: ['micro', 3, { urban: 1 }],
    circular: ['micro', 2, { production: 1 }], conservation: ['micro', 3, { land: 1 }],
    stability: ['macro', 2, { inflation: -1 }], publicworks: ['macro', 2, { jobs: 1 }],
    tradefinance: ['global', 2, { trade: 1 }]
  };
  for (const project of POLICIES) {
    const [category, duration, ongoing = {}] = PROJECT_CONFIG[project.id];
    Object.assign(project, { category, duration, ongoing });
  }
  const TRADE_TYPES = [
    { id: 'fta', title: 'Free trade agreement', benefits: 'Lower tariffs and wider export markets.', drawback: 'Domestic firms face stronger import competition.', detailBenefits: ['Lower bilateral tariffs may help exporters reach more customers.', 'Imported inputs may become easier for firms to obtain.'], detailCosts: ['Local producers may lose sales to cheaper imports.', 'Some gains may go mainly to better-connected exporters.'], effects: { trade: 2, partnerships: 1, gdp: 25, inequality: 1 } },
    { id: 'customs', title: 'Customs union', benefits: 'Common external tariffs and simpler border trade.', drawback: 'Econostan gives up independent external tariff choices.', detailBenefits: ['Common border rules may reduce delays for regional supply chains.', 'Firms can plan around a shared external tariff.'], detailCosts: ['Econostan cannot set its own tariff against non-members.', 'Some imported goods may become more expensive under the shared tariff.'], effects: { trade: 3, partnerships: 2, gdp: 30, inflation: 1 } },
    { id: 'common', title: 'Common market', benefits: 'Goods, services, capital and workers move more freely.', drawback: 'Adjustment may displace some domestic workers.', detailBenefits: ['Firms gain access to a wider pool of workers and investors.', 'Businesses can sell services as well as goods across the group.'], detailCosts: ['Some workers may be displaced as firms adjust to competition.', 'Econostan has less control over movement of labour and capital.'], effects: { trade: 3, partnerships: 3, gdp: 45, jobs: -1 } },
    { id: 'monetary', title: 'Monetary union', benefits: 'Lower exchange costs and more stable prices.', drawback: 'Econostan loses its own monetary policy and exchange rate.', detailBenefits: ['Firms avoid exchange costs when trading with members.', 'A shared currency may reduce price uncertainty.'], detailCosts: ['Econostan cannot set its own interest rate or devalue its currency.', 'A shared policy may not suit Econostan during a local shock.'], effects: { trade: 3, partnerships: 4, inflation: -2, gdp: 35, capacity: -1 } }
  ];
  const TRADE_COUNTRIES = {
    Arland: { development: 'Higher human development', population: 29, gdpPerCapita: 11200, hdi: .78, strengths: 'Machinery and business services', opportunity: 'Demand for food and raw-material imports.', pressure: 'Efficient manufacturers could outcompete local factories.' },
    Beloria: { development: 'Medium-high human development', population: 18, gdpPerCapita: 6100, hdi: .69, strengths: 'Processed food and light manufacturing', opportunity: 'Regional supply chains could buy Econostan inputs.', pressure: 'Its processed goods could challenge local producers.' },
    Cordia: { development: 'Medium human development', population: 11, gdpPerCapita: 2700, hdi: .56, strengths: 'Textiles and minerals', opportunity: 'Nearby buyers could support small exporters.', pressure: 'Similar low-cost industries may compete directly.' },
    Meridia: { development: 'Medium human development', population: 7, gdpPerCapita: 3600, hdi: .62, strengths: 'Agriculture and coastal transport', opportunity: 'Ports could connect Econostan to overseas markets.', pressure: 'Its smaller market may limit export gains.' }
  };
  const TRADE_GROUPS = [
    { id: 'coast', title: 'Coastal Partners', partners: ['Arland', 'Meridia'], benefit: 'Access to Meridia’s ports could shorten routes to overseas buyers.', risk: 'Shipping dependence could expose exporters to port disruption.', effects: { trade: 1 } },
    { id: 'highland', title: 'Highland Alliance', partners: ['Beloria', 'Cordia'], benefit: 'Overland supply chains could improve food availability.', risk: 'Local farms and factories may face stronger regional competition.', effects: { food: 1 } },
    { id: 'southern', title: 'Southern Neighbours', partners: ['Meridia', 'Cordia'], benefit: 'Nearby markets could support smaller firms and jobs.', risk: 'These partners are relatively small, so export demand may be limited.', effects: { jobs: 1 } },
    { id: 'northern', title: 'Northern Economic Forum', partners: ['Arland', 'Beloria'], benefit: 'Larger partners could bring customers and investment links.', risk: 'Unequal bargaining power may favour the larger economies.', effects: { partnerships: 1 } }
  ];
  // A favorable event can have a cost; an adverse one can create an opportunity.
  const EVENTS = [
    ['harvest', 'Bumper harvest', 'favorable', 'Food is cheaper, though intensive farming strains the land.', { food: 5, poverty: -1, inflation: -1, land: -1 }],
    ['drought', 'Severe drought', 'adverse', 'Harvests fail, while relief partnerships strengthen.', { food: -5, poverty: 2, inflation: 2, climate: -3, partnerships: 1 }, 'climate'],
    ['flood', 'Major flood', 'adverse', 'Damage raises costs, but rebuilding creates some work.', { infrastructure: -4, urban: -2, debt: 1, jobs: 1 }, 'climate'],
    ['aquifer', 'Reliable water source found', 'favorable', 'Water access improves; pumping can strain ecosystems.', { water: 4, food: 2, land: -1 }],
    ['commodity_boom', 'Commodity price boom', 'favorable', 'Export receipts rise; concentration and pollution may worsen.', { gdp: 110, trade: -1, inequality: 2, climate: -1 }, 'commodity'],
    ['commodity_crash', 'Commodity price crash', 'adverse', 'Export income falls, but some imported fuel becomes cheaper.', { gdp: -105, jobs: -2, trade: -3, inflation: -1 }, 'commodity'],
    ['mineral', 'New mineral deposit', 'mixed', 'Investment interest rises alongside pollution and governance risks.', { gdp: 80, jobs: 1, land: -2, corruption: 1 }, 'commodity'],
    ['depletion', 'Key resource begins to run out', 'adverse', 'Exports shrink; the urgency of diversification increases.', { gdp: -85, trade: -2, production: 1 }, 'commodity'],
    ['solar', 'Cheaper clean-energy technology', 'favorable', 'Electricity and production improve; some existing jobs are displaced.', { energy: 4, production: 2, climate: 2, jobs: -1 }],
    ['pests', 'Agricultural pest outbreak', 'adverse', 'Food becomes scarcer; agricultural innovation gets a push.', { food: -4, poverty: 2, inflation: 1, production: 1 }, 'climate'],
    ['fta', 'Regional trade agreement', 'favorable', 'Market access improves, while some firms face competition.', { trade: 4, partnerships: 3, gdp: 55, jobs: -1 }, 'trade'],
    ['tariffs', 'Partner raises tariffs', 'adverse', 'Exports suffer; some firms sell more at home.', { trade: -4, gdp: -65, jobs: -2, food: 1 }, 'trade'],
    ['crossing', 'New port or border crossing', 'favorable', 'Shipping improves, though construction affects habitats.', { trade: 4, infrastructure: 2, ocean: -1 }, 'trade'],
    ['shipping', 'Shipping route disrupted', 'adverse', 'Imported inputs cost more; local suppliers gain some demand.', { inflation: 2, trade: -3, gdp: -35, jobs: 1 }, 'trade'],
    ['demand', 'Global export demand rises', 'favorable', 'Orders and jobs grow, but pressure on resources rises.', { trade: 3, gdp: 80, jobs: 2, production: -1 }, 'trade'],
    ['fuel', 'Imported fuel prices surge', 'adverse', 'Costs rise; clean energy becomes more attractive.', { inflation: 2, gdp: -45, energy: 1 }, 'trade'],
    ['new_buyers', 'Contracts for new exports', 'favorable', 'New buyers support trade; firms must manage waste.', { trade: 4, partnerships: 2, jobs: 1, production: -1 }, 'trade'],
    ['border', 'Border closes temporarily', 'adverse', 'Trade falls; domestic food suppliers gain demand.', { trade: -4, inflation: 1, gdp: -55, food: 1 }, 'trade'],
    ['freight', 'Global freight costs fall', 'favorable', 'Trade becomes cheaper, but more transport strains the climate.', { trade: 3, inflation: -1, gdp: 45, climate: -1 }, 'trade'],
    ['depreciation', 'Spondula depreciates', 'mixed', 'Exporters gain competitiveness; imports and prices rise.', { trade: 2, gdp: 45, inflation: 2, inequality: 1 }, 'trade'],
    ['factory', 'Foreign firm opens a factory', 'favorable', 'Jobs and output rise; environmental oversight is needed.', { jobs: 3, gdp: 100, infrastructure: 1, climate: -2 }],
    ['investor_exit', 'Major investor withdraws', 'adverse', 'Jobs and output fall; domestic startups gain some space.', { jobs: -3, gdp: -85, production: 1 }],
    ['debt_relief', 'Debt relief agreement', 'favorable', 'Debt service eases; lenders may demand reform.', { debt: -3, capacity: 1, partnerships: 1 }],
    ['rates', 'Global interest rates rise', 'adverse', 'Borrowing gets harder; saving becomes more attractive.', { debt: 2, gdp: -35, inflation: -1 }],
    ['grant', 'Development grant arrives', 'favorable', 'Funding supports services; coordination still matters.', { partnerships: 3, health: 2, capacity: -1 }],
    ['aid_pause', 'External aid is suspended', 'adverse', 'Services lose support; tax reform gains urgency.', { health: -2, education: -2, capacity: 1 }],
    ['remit_rise', 'Remittances rise', 'favorable', 'Households gain income; local labour supply may tighten.', { poverty: -2, gdp: 45, jobs: -1 }],
    ['remit_fall', 'Remittances fall', 'adverse', 'Household budgets tighten; more people seek local work.', { poverty: 2, gdp: -40, jobs: 1 }],
    ['payments', 'Digital payments spread', 'favorable', 'Financial access grows; cyber risk rises.', { jobs: 2, capacity: 1, corruption: 1 }],
    ['bank', 'Domestic bank fails', 'adverse', 'Credit contracts, though supervision is strengthened afterward.', { jobs: -3, gdp: -80, capacity: 1 }],
    ['vaccination', 'Vaccination campaign succeeds', 'favorable', 'Health and attendance improve; budget pressure rises.', { health: 4, education: 1, debt: 1 }],
    ['outbreak', 'Disease outbreak', 'adverse', 'Illness disrupts work; community health networks expand.', { health: -4, jobs: -2, gdp: -65, capacity: 1 }, 'health'],
    ['scholarships', 'Scholarships gain outside funding', 'favorable', 'More students enrol; new places strain capacity.', { education: 4, gender: 2, capacity: -1 }],
    ['teacher_shortage', 'Teacher shortage', 'adverse', 'Learning access weakens; training demand rises.', { education: -4, jobs: 1 }],
    ['audit_success', 'Audit uncovers waste', 'favorable', 'Leakage falls; investigations briefly slow projects.', { corruption: -4, capacity: 1, infrastructure: -1 }],
    ['scandal', 'Procurement scandal', 'adverse', 'Trust and delivery weaken; scrutiny prompts some reform.', { corruption: 4, capacity: -3, partnerships: -1, production: 1 }, 'governance'],
    ['tax_reform', 'Tax administration improves', 'favorable', 'More revenue can be collected; compliance costs rise.', { capacity: 3, corruption: -1, jobs: -1 }],
    ['unrest', 'Political unrest', 'adverse', 'Investment and services falter; civic participation increases.', { gdp: -70, jobs: -2, capacity: -2, gender: 1 }, 'governance'],
    ['treatment', 'Water-treatment breakthrough', 'favorable', 'Clean water improves; infrastructure needs upkeep.', { water: 4, health: 2, debt: 1 }],
    ['contamination', 'Drinking-water contamination', 'adverse', 'Illness rises, but cleanup improves downstream habitats.', { water: -4, health: -2, ocean: 1 }, 'health']
  ].map(([id, title, kind, detail, effects, tag = '']) => ({ id, title, kind, detail, effects, tag }));
  const ADVISOR_NAMES = ['Amara · Development adviser', 'Biko · Budget adviser', 'Cleo · Trade adviser'];
  const LOWER = new Set(METRICS.filter(metric => metric.lowerIsBetter).map(metric => metric.id));
  const round = value => Math.round(value);
  const pick = (items, rng) => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
  const between = (min, max, rng) => min + Math.floor(rng() * (max - min + 1));
  const shuffled = (items, rng) => { const copy = [...items]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; };
  const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));
  const snapshot = game => ({ metrics: { ...game.metrics }, debt: game.debt });
  const institutions = metrics => round((metrics.capacity + 100 - metrics.corruption) / 2);
  const hdi = game => Math.round(((game.metrics.health + game.metrics.education + clamp((game.metrics.gdp - 500) / 50)) / 300) * 1000) / 1000;
  const unemployment = game => clamp(round(25 - game.metrics.jobs / 4), 2, 35);
  // Standard development measures with simulated values for fictional Econostan.
  function developmentStats(game) {
    const m = game.metrics;
    const gdpBn = Math.round(m.gdp * game.profile.population / 100) / 10;
    return {
      gdpBn, debtToGdp: round(game.debt / gdpBn * 100),
      lifeExpectancy: Math.round((52 + m.health * .27) * 10) / 10,
      underFiveMortality: round(clamp(140 - m.health * 1.65, 5, 140)),
      adultLiteracy: round(clamp(35 + m.education * .65)),
      secondaryEnrolment: round(clamp(m.education * 1.1)),
      undernourishment: round(clamp(65 - m.food * .8)),
      drinkingWater: round(clamp(m.water * 1.05)),
      sanitation: round(clamp(m.water * .85)),
      electricity: round(clamp(m.energy * 1.15)),
      gini: round(clamp(20 + m.inequality * .4)),
      internet: round(clamp(m.infrastructure * .9)),
      femaleWorkGap: round(clamp(40 - m.gender * .45)),
      forestCover: round(clamp(10 + m.land * .33))
    };
  }
  const sdgScore = (game, goal) => {
    const value = stat(game, goal.metric);
    return clamp(round(goal.direction === 'down' ? 100 - value : value));
  };
  function stat(game, key) {
    if (key === 'institutions') return institutions(game.metrics);
    if (key === 'hdi') return hdi(game);
    if (key === 'unemployment') return unemployment(game);
    if (key === 'debt') return game.debt;
    return game.metrics[key];
  }
  const definition = id => [...SDGS, ...MACRO_GOALS].find(goal => goal.id === id);
  const targetFor = (game, goal) => {
    const baseline = stat(game, goal.metric);
    const raw = baseline + (goal.direction === 'down' ? -goal.step : goal.step);
    return goal.metric === 'gdp' ? round(raw / 10) * 10 : goal.metric === 'hdi' ? Math.round(raw * 1000) / 1000 : clamp(raw, goal.metric === 'inflation' ? 2 : 0);
  };
  const goalMet = (game, id) => { const goal = definition(id); return goal.direction === 'down' ? stat(game, goal.metric) <= game.targets[id] : stat(game, goal.metric) >= game.targets[id]; };
  function rawInterestRate(game) {
    const ratio = developmentStats(game).debtToGdp;
    return Math.round(clamp(3.5 + game.debt * .15 + ratio / 110 + game.metrics.corruption / 100, 3, 18) * 10) / 10;
  }
  const interestRate = game => Math.round(clamp(rawInterestRate(game) + (game.rateAdjustment || 0), 3, 18) * 10) / 10;
  function creditRating(game) {
    const ratio = developmentStats(game).debtToGdp;
    const score = 100 - ratio * .42 - game.metrics.corruption * .28 + game.metrics.capacity * .18;
    return score >= 75 ? 'A' : score >= 61 ? 'BBB' : score >= 48 ? 'BB' : score >= 35 ? 'B' : 'CCC';
  }
  const interestCost = game => Math.round(game.debt * interestRate(game)) / 100;
  const budget = game => 10 + (game.taxLevel || 0) + game.revenueBonus + (game.metrics.capacity >= 65 ? 1 : 0);
  const activeProjects = game => (game.projects || []).filter(item => item.endYear >= game.year);
  const commitments = game => activeProjects(game).reduce((sum, item) => sum + (item.amount ?? POLICIES.find(p => p.id === item.id).cost), 0);
  function taxPlan(game, choice = null) {
    if (!choice || choice.direction === 'none') return { delta: 0, effects: {}, description: 'No tax change' };
    if (!['increase', 'decrease'].includes(choice.direction) || !['higher', 'lower', 'balanced'].includes(choice.focus)) throw new Error('Choose a valid tax change and income focus.');
    const desired = (choice.focus === 'balanced' ? 2 : 1) * (choice.direction === 'increase' ? 1 : -1);
    const delta = clamp((game.taxLevel || 0) + desired, -5, 5) - (game.taxLevel || 0);
    const sign = choice.direction === 'increase' ? 1 : -1;
    const effects = choice.focus === 'higher'
      ? { inequality: -2 * sign, gdp: -30 * sign }
      : choice.focus === 'lower'
        ? { poverty: 2 * sign, jobs: -1 * sign, inflation: -1 * sign }
        : { inequality: -1 * sign, poverty: 1 * sign, gdp: -15 * sign };
    const focus = choice.focus === 'balanced' ? 'balanced approach' : `${choice.focus}-income focus`;
    return { delta, effects: delta ? effects : {}, description: `${choice.direction === 'increase' ? 'Increased' : 'Decreased'} taxes · ${focus}` };
  }
  const hash = (seed, year, salt) => {
    let x = (seed ^ Math.imul(year, 2654435761) ^ salt) >>> 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
  function offerForYear(game) {
    if (!game.tradeSearch || game.tradeOffer || game.year > ROUNDS || game.tradeSearch.startedYear >= game.year) return null;
    if (hash(game.profile.seed, game.year, 103) >= .5) return null;
    const type = TRADE_TYPES[Math.floor(hash(game.profile.seed, game.year, 211) * TRADE_TYPES.length)];
    const group = TRADE_GROUPS[Math.floor(hash(game.profile.seed, game.year, 307) * TRADE_GROUPS.length)];
    return { id: type.id + '-' + group.id, type: type.title, group: group.title, partners: [...group.partners],
      partnerProfiles: group.partners.map(name => ({ name, ...TRADE_COUNTRIES[name] })),
      benefits: type.benefits, drawback: type.drawback, detailBenefits: [...type.detailBenefits, group.benefit], detailCosts: [...type.detailCosts, group.risk],
      effects: Object.fromEntries([...Object.entries(type.effects), ...Object.entries(group.effects)].reduce((map, [key, value]) => map.set(key, (map.get(key) || 0) + value), new Map())) };
  }
  function fiscalPlan(game, options = {}) {
    const tax = taxPlan(game, options.taxChange);
    const dismissal = dismissalOutcome(game, options.dismissedPolicyId || null);
    const resources = budget(game) + tax.delta + dismissal.bonus;
    const committed = interestCost(game) + commitments(game);
    return { baseBudget: budget(game), taxChange: tax.delta, adviserBonus: dismissal.bonus,
      resources, existingCommitments: commitments(game),
      committed, leftForNew: resources - committed, interestRate: interestRate(game),
      interestCost: interestCost(game), creditRating: creditRating(game),
      debtToGdp: developmentStats(game).debtToGdp, debt: game.debt };
  }
  const implementation = metrics => Math.max(.55, Math.min(1.05, .7 + metrics.capacity / 250 - metrics.corruption / 350));

  function newScenario(rng = Math.random) {
    const resource = pick(['copper', 'cocoa', 'lithium', 'timber', 'coffee', 'natural gas'], rng);
    const resourceRich = rng() < .5;
    const coast = rng() < .55;
    const tradeBloc = pick(['None', 'Free trade area', 'Customs union'], rng);
    const concern = pick(['Drought risk', 'Flooding', 'Deforestation', 'Air pollution', 'Coastal erosion'], rng);
    const dependence = between(resourceRich ? 55 : 35, resourceRich ? 78 : 65, rng);
    const debt = between(12, 29, rng);
    const capacity = between(38, 63, rng);
    const corruption = between(25, 53, rng);
    const profile = {
      resource, abundance: resourceRich ? 'resource rich' : 'limited deposits',
      geography: coast ? 'coastal' : 'landlocked', tradeBloc,
      partner: pick(['Arland', 'Beloria', 'Cordia', 'Meridia'], rng), dependence,
      concern, informalEmployment: between(32, 62, rng),
      foodImportDependence: between(18, 55, rng),
      ruralShare: between(35, 68, rng), population: between(8, 22, rng),
      seed: between(1, 1000000, rng)
    };
    const metrics = {
      poverty: between(30, 46, rng), food: between(39, 62, rng),
      health: between(44, 67, rng), education: between(43, 67, rng),
      gender: between(40, 63, rng), water: between(42, 68, rng),
      energy: between(38, 65, rng), jobs: between(38, 60, rng),
      infrastructure: between(coast ? 43 : 34, coast ? 66 : 56, rng),
      inequality: between(resourceRich ? 49 : 43, resourceRich ? 66 : 61, rng),
      urban: between(42, 67, rng), production: between(36, 59, rng),
      climate: between(40, 64, rng), ocean: between(39, 64, rng),
      land: between(40, 66, rng), capacity, corruption,
      partnerships: between(tradeBloc === 'None' ? 38 : 49, tradeBloc === 'None' ? 59 : 68, rng),
      trade: between(resourceRich ? 27 : 35, resourceRich ? 47 : 58, rng) + (tradeBloc === 'None' ? 0 : 4),
      gdp: between(resourceRich ? 2500 : 1700, resourceRich ? 3700 : 2900, rng),
      inflation: between(5, 10, rng)
    };
    if (concern === 'Drought risk') metrics.climate -= 8;
    if (concern === 'Flooding') metrics.urban -= 7;
    if (concern === 'Deforestation') metrics.land -= 8;
    if (concern === 'Air pollution') metrics.production -= 7;
    if (concern === 'Coastal erosion') metrics.ocean -= 7;
    if (resourceRich) metrics.production -= 3;
    return { profile, metrics, debt };
  }
  function scheduleEvents(profile, rng) {
    const count = between(2, 4, rng);
    const eligible = EVENTS.filter(event => profile.geography === 'coastal' || !['crossing'].includes(event.id));
    const good = pick(eligible.filter(event => event.kind === 'favorable'), rng);
    const bad = pick(eligible.filter(event => event.kind === 'adverse'), rng);
    const rest = shuffled(eligible.filter(event => ![good.id, bad.id].includes(event.id)), rng).slice(0, count - 2);
    const events = shuffled([good, bad, ...rest], rng);
    const years = shuffled([2, 3, 4, 5, 6, 7, 8, 9, 10], rng).slice(0, count).sort((a, b) => a - b);
    return years.map((year, index) => ({ year, id: events[index].id }));
  }
  function create({ mode, chosen = [], scenario = newScenario() }, rng = Math.random) {
    if (!['choose', 'random', 'all', 'macro'].includes(mode)) throw new Error('Choose a target mode.');
    let objectives;
    if (mode === 'choose') {
      if (chosen.length !== 4 || new Set(chosen).size !== 4 || chosen.some(id => !SDGS.some(goal => goal.id === id))) throw new Error('Choose four different SDGs.');
      objectives = [...chosen];
    } else if (mode === 'random') objectives = shuffled(SDGS.map(goal => goal.id), rng).slice(0, 4);
    else if (mode === 'all') objectives = SDGS.map(goal => goal.id);
    else objectives = MACRO_GOALS.map(goal => goal.id);
    const game = {
      year: 1, mode, objectives, targets: {}, profile: { ...scenario.profile },
      initial: { ...scenario.metrics, debt: scenario.debt }, metrics: { ...scenario.metrics }, debt: scenario.debt,
      revenueBonus: 0, taxLevel: 0, rateAdjustment: 0, projects: [], agreements: [], tradeSearch: null, tradeOffer: null,
      events: scheduleEvents(scenario.profile, rng), pending: [], history: []
    };
    for (const id of objectives) game.targets[id] = targetFor(game, definition(id));
    return game;
  }
  function apply(game, effects) {
    const actual = {};
    for (const [key, delta] of Object.entries(effects)) {
      if (!METRICS.some(metric => metric.id === key)) throw new Error(`Unknown indicator: ${key}`);
      const before = stat(game, key);
      if (key === 'debt') game.debt = Math.round(Math.max(0, game.debt + delta) * 100) / 100;
      else if (key === 'gdp') game.metrics.gdp = clamp(game.metrics.gdp + delta, 600, 9000);
      else if (key === 'inflation') game.metrics.inflation = clamp(game.metrics.inflation + delta, 0, 25);
      else game.metrics[key] = clamp(game.metrics[key] + delta);
      const change = stat(game, key) - before;
      if (change) actual[key] = change;
    }
    return actual;
  }
  function scaled(effects, factor, funding = 1) {
    return Object.fromEntries(Object.entries(effects).map(([key, delta]) => {
      const helpful = LOWER.has(key) ? delta < 0 : delta > 0;
      const weighted = delta * funding * (helpful ? factor : 1);
      return [key, Math.sign(weighted) * round(Math.abs(weighted))];
    }));
  }
  const eventForYear = game => { const entry = game.events.find(event => event.year === game.year); return entry ? EVENTS.find(event => event.id === entry.id) : null; };
  function eventEffects(game, event) {
    const effects = { ...event.effects };
    let buffer = '';
    let factor = 1;
    if (event.tag === 'climate' && game.metrics.climate >= 55) { factor = .6; buffer = 'Climate resilience softened the damage.'; }
    if (event.tag === 'commodity' && (game.metrics.trade >= 55 || game.profile.abundance === 'limited deposits')) { factor = .65; buffer = 'Lower commodity dependence softened the impact.'; }
    if (event.tag === 'trade' && game.profile.tradeBloc !== 'None' && game.metrics.partnerships >= 55) { factor = .75; buffer = 'Trade partnerships moderated the shock.'; }
    if (event.tag === 'health' && game.metrics.health >= 62) { factor = .6; buffer = 'Stronger healthcare moderated the damage.'; }
    if (event.tag === 'governance' && institutions(game.metrics) >= 63) { factor = .7; buffer = 'Stronger institutions limited the damage.'; }
    for (const [key, delta] of Object.entries(effects)) {
      const harmful = LOWER.has(key) ? delta > 0 : delta < 0;
      if (harmful) effects[key] = round(delta * factor);
    }
    return { effects, buffer };
  }
  function advance(game, ids, dismissedPolicyId = null, options = {}) {
    if (!game || game.year < 1 || game.year > ROUNDS) throw new Error('Start a new game first.');
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Error('Choose each new project at most once.');
    const policies = ids.map(id => POLICIES.find(policy => policy.id === id));
    if (policies.some(policy => !policy)) throw new Error('Choose a listed project.');
    const allocations = Object.fromEntries(policies.map(policy => {
      const amount = options.funding?.[policy.id] ?? policy.cost;
      if (!Number.isInteger(amount) || amount < 1 || amount > policy.cost * 2) throw new Error('Choose a funding amount within the project slider range.');
      return [policy.id, amount];
    }));
    const existing = activeProjects(game);
    if (ids.some(id => existing.some(item => item.id === id))) throw new Error('An ongoing project is already committed.');
    const decision = options.tradeDecision || null;
    if (game.tradeOffer && !['accept', 'reject-keep', 'reject-stop'].includes(decision)) throw new Error('Accept or reject the trade offer.');
    if (!game.tradeOffer && decision) throw new Error('No trade offer is available.');
    if (options.seekTrade && (game.tradeSearch || game.tradeOffer)) throw new Error('A trade search is already underway.');
    const tax = taxPlan(game, options.taxChange);
    const dismissal = dismissalOutcome(game, dismissedPolicyId);
    const plan = fiscalPlan(game, { taxChange: options.taxChange, dismissedPolicyId, tradeDecision: decision });
    const newSpending = policies.reduce((sum, policy) => sum + allocations[policy.id], 0);
    const spending = plan.committed + newSpending;
    const next = {
      ...game, metrics: { ...game.metrics }, debt: game.debt, taxLevel: (game.taxLevel || 0) + tax.delta,
      revenueBonus: Math.round(policies.reduce((sum, policy) => sum + (policy.revenueNextRound || 0) * allocations[policy.id] / policy.cost, 0) * 100) / 100, rateAdjustment: 0,
      projects: [...existing], agreements: [...game.agreements],
      tradeSearch: game.tradeSearch ? { ...game.tradeSearch } : null, tradeOffer: null,
      pending: [...game.pending], history: [...game.history]
    };
    const before = snapshot(next);
    const contributions = [];
    if (dismissal.corruptionDelta) contributions.push({
      title: dismissal.kind === 'bad' ? 'Dismissed adviser with false reasoning' : 'Dismissed adviser with sound reasoning',
      source: 'Adviser decision', effects: apply(next, { corruption: dismissal.corruptionDelta })
    });
    if (tax.delta) contributions.push({ title: tax.description, source: 'Tax policy', effects: apply(next, tax.effects) });
    if (game.tradeOffer) {
      if (decision === 'accept') {
        next.agreements.push({ ...game.tradeOffer, effects: { ...game.tradeOffer.effects } });
        next.tradeSearch = null;
      } else if (decision === 'reject-stop') next.tradeSearch = null;
    } else if (options.seekTrade) next.tradeSearch = { startedYear: game.year };
    const factor = implementation(next.metrics);
    const borrowed = Math.round(Math.max(0, spending - plan.resources) * 100) / 100;
    const debtRepaid = Math.round(Math.min(next.debt, Math.max(0, plan.resources - spending)) * 100) / 100;
    if (borrowed) contributions.push({ title: 'New borrowing', source: 'Budget', effects: apply(next, { debt: borrowed }) });
    if (debtRepaid) contributions.push({ title: 'Debt repaid from surplus', source: 'Budget', effects: apply(next, { debt: -debtRepaid }) });
    for (const item of existing) {
      const project = POLICIES.find(p => p.id === item.id);
      if (Object.keys(project.ongoing).length) contributions.push({ title: project.title, source: 'Ongoing project', effects: apply(next, scaled(project.ongoing, factor, (item.amount ?? project.cost) / project.cost)) });
    }
    for (const project of policies) {
      const amount = allocations[project.id], funding = amount / project.cost;
      next.projects.push({ id: project.id, amount, startYear: game.year, endYear: game.year + project.duration - 1 });
      contributions.push({ title: project.title, source: 'New project', effects: apply(next, scaled(project.now, project.reform ? 1 : factor, funding)) });
      for (const delayed of project.later) next.pending.push({ due: game.year + delayed.after, title: project.title, effects: scaled(delayed.effects, project.reform ? 1 : factor, funding) });
    }
    for (const deal of next.agreements) contributions.push({ title: deal.type + ' · ' + deal.group, source: 'Trade agreement', effects: apply(next, deal.effects) });
    next.pending = next.pending.filter(item => {
      if (item.due !== game.year) return true;
      contributions.push({ title: item.title, source: 'Earlier investment', effects: apply(next, item.effects) });
      return false;
    });
    const event = eventForYear(game);
    let buffer = '';
    if (event) {
      const outcome = eventEffects(next, event);
      buffer = outcome.buffer;
      contributions.push({ title: event.title, source: 'Random event', effects: apply(next, outcome.effects) });
    }
    const baseRate = rawInterestRate(next);
    const priorRate = interestRate(game);
    const rateFloor = borrowed ? priorRate + .1 : 3;
    const rateCeiling = debtRepaid ? priorRate - .1 : 18;
    const nextRate = clamp(baseRate, rateFloor, rateCeiling);
    next.rateAdjustment = Math.round((nextRate - baseRate) * 10) / 10;
    const changes = Object.fromEntries(METRICS.map(metric => [metric.id, stat(next, metric.id) - (metric.id === 'debt' ? before.debt : before.metrics[metric.id])]));
    const completed = next.projects.filter(item => item.endYear === game.year).map(item => POLICIES.find(p => p.id === item.id).title);
    const misleadingAdviser = advice(game).find(item => item.quality === 'bad');
    next.history.push({ year: game.year, policies: [...ids], allocations, ongoing: existing.map(item => item.id), completed,
      spending, newSpending, committed: plan.committed, available: plan.resources, budget: plan,
      taxChange: tax.description, taxDelta: tax.delta, tradeDecision: decision, soughtTrade: !!options.seekTrade,
      acceptedDeal: decision === 'accept' ? game.tradeOffer : null,
      bonus: dismissal.bonus, dismissedPolicyId, dismissalKind: dismissal.kind,
      badSuggestion: misleadingAdviser?.suggestion || null, badAdviserName: misleadingAdviser?.name || null,
      badCorrection: misleadingAdviser?.correction || null,
      borrowed, debtRepaid, factor: round(factor * 100), event: event?.title || '', buffer, changes, contributions, before, after: snapshot(next) });
    next.year = game.year + 1;
    next.projects = next.projects.filter(item => item.endYear >= next.year);
    next.tradeOffer = offerForYear(next);
    return next;
  }
  function policyScore(game, policy) {
    const effects = { ...policy.now };
    for (const delayed of policy.later) for (const [key, delta] of Object.entries(delayed.effects)) effects[key] = (effects[key] || 0) + delta * (delayed.after === 1 ? .8 : .5);
    const directional = key => (LOWER.has(key) ? -1 : 1) * (effects[key] || 0);
    let score = -.45 * policy.cost;
    for (const id of game.objectives) {
      const goal = definition(id);
      if (goal.metric === 'hdi') score += (directional('health') + directional('education')) * .6 + directional('gdp') / 60;
      else if (goal.metric === 'unemployment') score += directional('jobs') * 2;
      else if (goal.metric === 'institutions') score += (directional('capacity') + directional('corruption')) * 1.3;
      else if (goal.metric === 'gdp') score += directional('gdp') / 45;
      else score += directional(goal.metric) * (game.mode === 'all' ? .45 : 1.5);
    }
    score += Object.entries(effects).reduce((sum, [key, delta]) => sum + (LOWER.has(key) ? -delta : delta) * (key === 'gdp' ? .003 : .08), 0);
    if (policy.id === 'tariff' && game.metrics.inflation > 8) score -= 2;
    return score;
  }
  function advice(game) {
    const active = new Set(activeProjects(game).map(item => item.id));
    const scored = POLICIES.map(policy => ({ policy, score: policyScore(game, policy) })).sort((a, b) => b.score - a.score);
    const available = scored.filter(item => !active.has(item.policy.id));
    const ranked = available.length >= 3 ? available : [...available, ...scored.filter(item => active.has(item.policy.id))];
    const allGood = (game.profile.seed + game.year) % 3 === 0;
    const recommendations = [
      { ...ranked[0], quality: 'good' }, { ...ranked[1], quality: 'good' },
      { ...(allGood ? ranked[2] : ranked.at(-1)), quality: allGood ? 'good' : 'bad' }
    ];
    const offset = (game.profile.seed + game.year) % 3;
    return ADVISOR_NAMES.map((name, index) => {
      const recommendation = recommendations[(index + offset) % 3];
      const highlights = recommendation.policy.focus.map(key => {
        const meta = METRICS.find(metric => metric.id === key);
        const previous = game.history.at(-1);
        return { label: meta.label, value: stat(game, key), unit: meta.unit, change: previous?.changes[key] || 0 };
      });
      const focus = recommendation.policy.focus.map(key => METRICS.find(metric => metric.id === key).label.toLowerCase());
      const continuing = active.has(recommendation.policy.id) ? ' This project is already underway; its annual cost is committed.' : '';
      const flawedArguments = [
        { claim: `Spend the maximum on this project. Its $${recommendation.policy.cost}bn reference cost does not count as government spending, so the budget and debt cannot change.`, correction: 'Every Spondula spent on a project enters government expenditure. A deficit adds to debt.' },
        { claim: `This single project will make all 17 SDGs score 100 this year. It will even fix goals that the project does not affect, so we can ignore the other indicators.`, correction: 'One project cannot complete all 17 SDGs. It changes only its listed indicators, sometimes after a delay.' },
        { claim: 'Borrow as much as possible for this project. Each extra Spondula of debt automatically makes total debt smaller and lowers next year’s interest bill.', correction: 'Borrowing adds to total debt and can increase next year’s interest and debt-service costs.' }
      ];
      const flawed = flawedArguments[Math.floor(hash(game.profile.seed, game.year, 733) * flawedArguments.length)];
      const blurb = recommendation.quality === 'bad'
        ? `I recommend ${recommendation.policy.title}. ${flawed.claim}${continuing}`
        : `I would focus on ${focus[0]} and ${focus[1]}. ${recommendation.policy.benefit} Main trade-off: ${recommendation.policy.tradeoff}${continuing}`;
      return { name, policyId: recommendation.policy.id, suggestion: recommendation.policy.title, quality: recommendation.quality,
        blurb, correction: recommendation.quality === 'bad' ? flawed.correction : '', highlights };
    });
  }
  function dismissalOutcome(game, policyId = null) {
    if (policyId === null) return { kind: 'none', bonus: 0, corruptionDelta: 0 };
    const adviser = advice(game).find(item => item.policyId === policyId);
    if (!adviser) throw new Error('Choose a listed adviser to dismiss.');
    return adviser.quality === 'bad'
      ? { kind: 'bad', bonus: ADVICE_BONUS, corruptionDelta: -CORRUPTION_SHIFT }
      : { kind: 'good', bonus: 0, corruptionDelta: CORRUPTION_SHIFT };
  }
  function tradeStats(game) {
    const exports = Math.round((1.1 + game.metrics.trade / 32 + (game.profile.abundance === 'resource rich' ? .5 : 0)) * 10) / 10;
    const imports = Math.round((1.2 + game.metrics.gdp / 1900 + game.profile.foodImportDependence / 180) * 10) / 10;
    return { exports, imports, balance: Math.round((exports - imports) * 10) / 10,
      partnerShare: clamp(round(game.profile.dependence - (game.metrics.trade - game.initial.trade) * .7), 12, 85),
      resourceShare: clamp(round((game.profile.abundance === 'resource rich' ? 65 : 39) - (game.metrics.trade - game.initial.trade) * .7), 10, 85) };
  }
  function goalProgress(game) {
    const initial = { metrics: game.initial, debt: game.initial.debt };
    const value = (snapshot, goal) => goal.sdg ? sdgScore(snapshot, goal) : stat(snapshot, goal.metric);
    return game.objectives.map(id => {
      const goal = definition(id);
      const start = value(initial, goal);
      const years = game.history.map(item => ({ year: item.year, value: value(item.after, goal), change: Math.round((value(item.after, goal) - start) * 1000) / 1000 }));
      return { id, title: goal.title, sdg: goal.sdg || null, metric: goal.metric, direction: goal.sdg ? 'up' : goal.direction,
        start, years, current: years.at(-1)?.value ?? start, target: goal.sdg ? (goal.direction === 'down' ? 100 - game.targets[id] : game.targets[id]) : game.targets[id] };
    });
  }
  root.EconostanEngine = { ROUNDS, ADVICE_BONUS, CORRUPTION_SHIFT, METRICS, SDGS, MACRO_GOALS, POLICIES, EVENTS, TRADE_TYPES, TRADE_GROUPS, newScenario, create, advance, budget, commitments, activeProjects, fiscalPlan, taxPlan, interestRate, creditRating, offerForYear, goalProgress, implementation, institutions, stat, goalMet, definition, eventForYear, eventEffects, advice, dismissalOutcome, tradeStats, developmentStats, sdgScore, hdi, unemployment };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EconostanEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
