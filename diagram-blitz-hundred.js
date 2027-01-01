/* One hundred original, parameterised diagram questions: 7 Micro, 7 Macro and 6 Global concepts, five versions each. */
(function (root) {
  const green = '#245743', olive = '#8ba25e', orange = '#b57d44', grey = '#8d9d86', blue = '#7185a9';
  const L = (x1, y1, x2, y2, color = green, dashed = false) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="3"${dashed ? ' stroke-dasharray="7 6"' : ''}/>`;
  const P = (d, color = green) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="4"/>`;
  const T = (x, y, value) => `<text x="${x}" y="${y}" fill="#294c3c" font-family="sans-serif" font-size="17">${value}</text>`;
  const area = (points, color = '#deedb8') => `<polygon points="${points.map(pair => pair.join(',')).join(' ')}" fill="${color}" opacity=".8"/>`;
  const H = (y, name, color = blue) => L(90, y, 715, y, color) + T(718, y + 5, name);
  const V = (x, name, color = grey) => L(x, 90, x, 440, color, true) + T(x - 18, 468, name);
  const G = (x, y, p, q) => L(90, y, x, y, grey, true) + L(x, y, x, 440, grey, true) + T(38, y + 5, p) + T(x - 17, 468, q);
  const M = (d = 'D', s = 'S') => L(160, 100, 660, 400, olive) + T(669, 405, d) + L(160, 400, 660, 100) + T(669, 105, s);
  const demandRight = (h, label = 'D₂') => L(160 + h, 100, 660 + h, 400, orange) + T(670 + h, 405, label);
  const demandLeft = (h, label = 'D₂') => L(160 - h, 100, 660 - h, 400, orange) + T(670 - h, 405, label);
  const supplyRight = (h, label = 'S₂') => L(160 + h, 400, 660 + h, 100, orange) + T(670 + h, 105, label);
  const supplyLeft = (h, label = 'S₂') => L(160 - h, 400, 660 - h, 100, orange) + T(670 - h, 105, label);
  const supplyAt = y => (496 - y) / .6;
  const demandAt = y => (y - 4) / .6;
  const cards = [];
  function family(key, unit, title, answer, x, y, draw) {
    for (let i = 0; i < 5; i++) cards.push({ id: `${key}-${i + 1}`, family: key, unit, title, answer, x, y, body: () => draw(i) });
  }

  // Microeconomics: simultaneous shifts, market intervention and welfare.
  family('m-supply-fall', 2, 'A decrease in supply', 'A leftward supply shift raises the equilibrium price and reduces equilibrium quantity, holding demand constant.', 'Quantity', 'Price', i => {
    const h = 36 + 10 * i, x = 410 - h / 2, y = 250 - .3 * h;
    return M('D', 'S₁') + supplyLeft(h) + G(410, 250, 'P₁', 'Q₁') + G(x, y, 'P₂', 'Q₂');
  });
  family('m-both-rise-demand', 2, 'Demand and supply rise: demand dominates', 'Both curves shift right, but the demand increase is larger. Equilibrium quantity and price both rise.', 'Quantity', 'Price', i => {
    const h = 24 + 6 * i, x = 410 + 1.5 * h, y = 250 - .3 * h;
    return M('D₁', 'S₁') + demandRight(2 * h) + supplyRight(h) + G(410, 250, 'P₁', 'Q₁') + G(x, y, 'P₂', 'Q₂');
  });
  family('m-both-rise-supply', 2, 'Demand and supply rise: supply dominates', 'Both curves shift right, but the supply increase is larger. Equilibrium quantity rises while price falls.', 'Quantity', 'Price', i => {
    const h = 24 + 6 * i, x = 410 + 1.5 * h, y = 250 + .3 * h;
    return M('D₁', 'S₁') + demandRight(h) + supplyRight(2 * h) + G(410, 250, 'P₁', 'Q₁') + G(x, y, 'P₂', 'Q₂');
  });
  family('m-demand-up-supply-down', 2, 'Demand rises and supply falls equally', 'Equal-sized rightward demand and leftward supply shifts raise price while leaving equilibrium quantity unchanged in this model.', 'Quantity', 'Price', i => {
    const h = 36 + 9 * i;
    return M('D₁', 'S₁') + demandRight(h) + supplyLeft(h) + G(410, 250, 'P₁', 'Q') + G(410, 250 - .6 * h, 'P₂', 'Q');
  });
  family('m-minimum-wage', 2, 'A binding minimum wage', 'A wage floor above labour-market equilibrium leaves labour supplied greater than labour demanded; the difference is unemployment in this simple model.', 'Labour quantity', 'Wage rate', i => {
    const y = 205 - 10 * i, qd = demandAt(y), qs = supplyAt(y);
    return M('Dₗ', 'Sₗ') + H(y, 'Wmin', orange) + V(qd, 'Lᴅ') + V(qs, 'Lₛ');
  });
  family('m-tax-inelastic', 2, 'Tax incidence with inelastic demand', 'With relatively inelastic demand, buyers bear a larger share of a specific indirect tax; quantity changes comparatively little.', 'Quantity', 'Price', i => {
    const h = 32 + 8 * i, x = 410 - .6 * h / (2.142857 + .6), yc = 2.142857 * x - 628.571, yp = 496 - .6 * x;
    return L(340, 100, 480, 400, olive) + T(488, 403, 'D') + L(160, 400, 660, 100) + T(670, 105, 'S₁') + supplyLeft(h) + G(410, 250, 'P₁', 'Q₁') + G(x, yc, 'P꜀', 'Q₂') + L(90, yp, x, yp, grey, true) + T(38, yp + 5, 'Pₚ') + L(x, yc, x, yp, orange);
  });
  family('m-corrective-subsidy', 2, 'Subsidy for a positive production externality', 'A subsidy can align private cost with lower social cost. Output expands toward the socially efficient level.', 'Quantity', 'Costs / benefits', i => {
    const h = 34 + 8 * i, x = 410 + h / 2, y = 250 + .3 * h;
    return M('MSB = MPB', 'MPC') + supplyRight(h, 'MSC') + G(410, 250, '', 'Qₘ') + G(x, y, '', 'Qₛ') + L(x, 496 - .6 * x, x, y, orange);
  });

  // Macroeconomics: different aggregate supply shapes, gaps, distribution and unemployment.
  family('a-spare-capacity', 3, 'AD rises with substantial spare capacity', 'On the flat section of Keynesian aggregate supply, stronger aggregate demand raises real output with little change in the price level.', 'Real GDP', 'Average price level', i => {
    const h = 26 + 9 * i, x1 = 160 + (310 - 100) / .6, x2 = x1 + h;
    return P('M110 310 H600 Q640 300 665 80') + T(665, 90, 'AS') + L(160, 100, 660, 400, olive) + T(667, 407, 'AD₁') + demandRight(h, 'AD₂') + G(x1, 310, 'PL', 'Y₁') + V(x2, 'Y₂');
  });
  family('a-near-capacity', 3, 'AD rises near full capacity', 'Where aggregate supply becomes steep, an increase in AD causes a relatively large rise in the price level and a smaller output gain.', 'Real GDP', 'Average price level', i => {
    const h = 30 + 8 * i;
    return P('M110 310 H335 C410 310 470 300 485 95') + T(488, 100, 'AS') + L(160, 100, 660, 400, olive) + T(666, 405, 'AD₁') + demandRight(h, 'AD₂');
  });
  family('a-lras-left', 3, 'A fall in potential output', 'A leftward shift in long-run aggregate supply reduces the economy’s sustainable real GDP, for example after capital destruction.', 'Real GDP', 'Average price level', i => {
    const h = 38 + 12 * i;
    return M('AD', 'SRAS') + V(530, 'Yₚ₁', blue) + V(530 - h, 'Yₚ₂', orange) + T(505, 85, 'LRAS₁') + T(480 - h, 65, 'LRAS₂');
  });
  family('a-close-recession', 3, 'Closing a recessionary gap with AD', 'A rightward AD shift moves real output toward potential GDP, reducing a negative output gap while tending to raise the price level.', 'Real GDP', 'Average price level', i => {
    const h = 60 + 5 * i, x = 410 + h / 2, y = 250 - .3 * h;
    return M('AD₁', 'SRAS') + demandRight(h, 'AD₂') + V(x, 'Yₚ', blue) + G(410, 250, 'PL₁', 'Y₁') + G(x, y, 'PL₂', 'Y₂');
  });
  family('a-close-inflation', 3, 'Closing an inflationary gap with AD', 'A leftward AD shift moves real output back toward potential GDP and lowers demand-pull pressure on the price level.', 'Real GDP', 'Average price level', i => {
    const h = 60 + 5 * i, x = 410 - h / 2, y = 250 + .3 * h;
    return M('AD₁', 'SRAS') + demandLeft(h, 'AD₂') + V(x, 'Yₚ', blue) + G(410, 250, 'PL₁', 'Y₁') + G(x, y, 'PL₂', 'Y₂');
  });
  family('a-lorenz-worse', 3, 'A rise in income inequality', 'The second Lorenz curve lies farther below the equality line, indicating a more unequal distribution of income.', 'Cumulative population share (%)', 'Cumulative income share (%)', i => {
    const bend = 305 + 10 * i;
    return L(90, 440, 710, 65, grey, true) + T(405, 180, 'Equality') + P('M90 440 C270 430 550 345 710 65', olive) + T(530, 330, 'L₁') + P(`M90 440 C${bend} 445 625 400 710 65`, orange) + T(615, 370, 'L₂');
  });
  family('a-phillips-inward', 3, 'An inward shift of the Phillips curve', 'An improvement in supply conditions can lower inflation at each unemployment rate, shifting the short-run Phillips curve inward.', 'Unemployment rate', 'Inflation rate', i => {
    const h = 28 + 10 * i;
    return P('M150 100 C270 245 460 340 690 390', olive) + T(670, 410, 'SRPC₁') + P(`M${150 - h} ${100 + h} C${270 - h} ${245 + h} ${460 - h} ${340 + h} ${690 - h} ${390 + h / 2}`, orange) + T(590 - h, 455, 'SRPC₂');
  });

  // Global economics: regional trade, trade barriers, export support, exchange rates and price indices.
  family('g-trade-creation', 4, 'Trade creation after a regional agreement', 'Access to a lower-cost partner lowers the domestic price. Domestic output falls, consumption and imports rise.', 'Quantity', 'Price', i => {
    const old = 315 + 3 * i, newer = old + 20 + 4 * i;
    return M() + H(old, 'P₁', blue) + H(newer, 'P₂', orange) + V(supplyAt(old), 'S₁') + V(supplyAt(newer), 'S₂') + V(demandAt(old), 'D₁') + V(demandAt(newer), 'D₂');
  });
  family('g-trade-diversion', 4, 'Trade diversion after preferential tariffs', 'The member’s delivered price falls below the tariff-inclusive non-member price, even though the non-member has the lower resource cost.', 'Quantity', 'Price', i => {
    const base = 335 + 3 * i, tariff = 250 + 3 * i, member = tariff + 23 + 3 * i;
    return M() + H(base, 'Non-member cost', grey) + H(tariff, 'Non-member + tariff', blue) + H(member, 'Member price', orange) + V(supplyAt(tariff), 'S₁') + V(demandAt(tariff), 'D₁') + V(supplyAt(member), 'S₂') + V(demandAt(member), 'D₂');
  });
  family('g-tariff-loss', 4, 'Deadweight loss from an import tariff', 'The tariff raises domestic price, cuts imports and creates two welfare-loss triangles: inefficient extra production and forgone consumption.', 'Quantity', 'Price', i => {
    const world = 333 + 3 * i, taxed = world - (33 + 3 * i), sw = supplyAt(world), st = supplyAt(taxed), dt = demandAt(taxed), dw = demandAt(world);
    return area([[sw, world], [st, taxed], [st, world]], '#ead7bf') + area([[dt, taxed], [dt, world], [dw, world]], '#ead7bf') + M() + H(world, 'P𝑤', blue) + H(taxed, 'P𝑤+t', orange) + V(st, 'Sₜ') + V(dt, 'Dₜ');
  });
  family('g-export-subsidy', 4, 'Export subsidy in a small country', 'An export subsidy lifts the domestic producer price and expands exports, but government pays a subsidy on every subsidised export unit.', 'Quantity', 'Price', i => {
    const world = 225 - 3 * i, subsidised = world - (28 + 3 * i), sn = supplyAt(subsidised), dn = demandAt(subsidised);
    return area([[dn, subsidised], [sn, subsidised], [sn, world], [dn, world]], '#deedb8') + M() + H(world, 'P𝑤', blue) + H(subsidised, 'P𝑤+s', orange) + V(dn, 'Dₛ') + V(sn, 'Sₛ');
  });
  family('g-fx-demand-fall', 4, 'Currency depreciation from falling demand', 'Lower demand for the domestic currency reduces its floating exchange rate when quoted as foreign currency per domestic unit.', 'Domestic currency quantity', 'Foreign currency per domestic unit', i => {
    const h = 32 + 9 * i, x = 410 - h / 2, y = 250 + .3 * h;
    return M('D₁', 'S') + demandLeft(h) + G(410, 250, 'ER₁', 'Q₁') + G(x, y, 'ER₂', 'Q₂');
  });
  family('g-terms-worse', 4, 'A deterioration in the terms of trade', 'The export-price index falls relative to the import-price index, so the terms-of-trade index declines.', 'Year', 'Terms-of-trade index', i => {
    const drop = 25 + 8 * i;
    return H(260, '100', grey) + P(`M130 ${160 - i * 5} L250 185 L370 ${220 + drop / 3} L490 ${260 + drop} L610 ${300 + drop} L710 ${330 + drop}`) + T(130, 468, '1') + T(695, 468, '7');
  });

  root.ECON_BLITZ_HUNDRED_CARDS = cards;
})(globalThis);
