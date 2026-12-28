/* Fictional local teaching game. No choices are sent to a service. */
const econostanUi = { game: null, scenario: null, selected: new Set(), recap: false };
function econostanPage() {
  const E = EconostanEngine, ui = econostanUi;
  const byPolicy = id => E.POLICIES.find(p => p.id === id);
  const byMetric = id => E.METRICS.find(m => m.id === id);
  const fmt = (id, n) => id === 'gdp' ? '$' + Math.round(n).toLocaleString() : id === 'debt' ? (n < 0 ? '-$' + Math.abs(n) : '$' + n) + 'bn' : id === 'hdi' ? Number(n).toFixed(3) : n + (byMetric(id)?.unit || (id === 'unemployment' ? '%' : '/100'));
  const money = n => fmt('debt', n), signed = n => (n > 0 ? '+' : '') + n;
  const label = g => g.sdg ? 'SDG ' + g.sdg : 'MACRO';
  function shell(title, description, body) {
    app.innerHTML = '<div class="econostan"><a class="entry-link" href="#play">← Play</a><div class="page-top"><div class="eyebrow">DEVELOPMENT ECONOMICS · POLICY GAME</div><h1>' + title + '</h1><p>' + description + '</p></div>' + body + '</div>';
    app.querySelector('h1').setAttribute('tabindex', '-1');
    app.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function profile(s) {
    const p = s.profile;
    const item = (name, value, note) => '<div><small>' + name + '</small><strong>' + value + '</strong><span>' + note + '</span></div>';
    return '<div class="econ-profile">' +
      item('Resources', p.abundance === 'resource rich' ? 'Resource rich' : 'Resource poor', p.resource + ' ' + (p.abundance === 'resource rich' ? 'exports' : 'deposits')) +
      item('Trade position', p.geography + ' · ' + p.tradeBloc, p.dependence + '% of trade tied to ' + p.partner) +
      item('People and work', p.population + ' million people', p.ruralShare + '% rural · ' + p.informalEmployment + '% informal employment') +
      item('Environment', p.concern, p.foodImportDependence + '% food import dependence') +
      item('Starting debt', money(s.debt), 'Debt service reduces the annual budget') +
      item('Services', 'Education ' + s.metrics.education + '/100', 'Health ' + s.metrics.health + '/100') + '</div>';
  }
  function goals(g) {
    return '<div class="econ-targets">' + g.objectives.map(id => {
      const goal = E.definition(id), met = E.goalMet(g, id);
      return '<article class="econ-target' + (met ? ' met' : '') + '"><small>' + label(goal) + ' · ' + (met ? 'Reached' : 'In progress') + '</small><strong>' + goal.title + '</strong><span>' + fmt(goal.metric, E.stat(g, goal.metric)) + ' → ' + (goal.direction === 'down' ? '≤' : '≥') + ' ' + fmt(goal.metric, g.targets[id]) + '</span></article>';
    }).join('') + '</div>';
  }
  function statsCard(name, key, value, note = '') {
    return '<article class="econ-stat"><small>' + name + '</small><strong>' + fmt(key, value) + '</strong>' + (note ? '<span>' + note + '</span>' : '') + '</article>';
  }
  function dashboards(g) {
    const t = E.tradeStats(g);
    const sdgs = E.SDGS.map(goal => {
      const priority = g.objectives.includes(goal.id);
      return '<article class="econ-sdg-card' + (priority ? ' is-priority' : '') + '"><small>SDG ' + goal.sdg + (priority ? ' · Target' : '') + '</small><strong>' + goal.title + '</strong><span>' + fmt(goal.metric, E.stat(g, goal.metric)) + '</span>' + (priority ? '<em>Aim ' + (goal.direction === 'down' ? '≤' : '≥') + ' ' + fmt(goal.metric, g.targets[goal.id]) + '</em>' : '') + '</article>';
    }).join('');
    const tab = (title, caption, body) => '<details class="panel econ-tab"><summary>' + title + ' <span>' + caption + '</span></summary><div class="econ-tab-body">' + body + '</div></details>';
    return '<div class="econ-dashboards">' +
      tab('SDGs', 'All 17 goals', '<p class="saved">Fictional indicators, not official SDG measures.</p><div class="econ-sdg-grid">' + sdgs + '</div>') +
      tab('Macroeconomic statistics', 'Output, prices, jobs, debt', '<div class="econ-stat-grid">' +
        statsCard('HDI proxy', 'hdi', E.hdi(g), 'Simplified health, education and income index') +
        statsCard('GDP per capita', 'gdp', g.metrics.gdp, 'Spondula per person') +
        statsCard('Unemployment proxy', 'unemployment', E.unemployment(g)) +
        statsCard('Inflation', 'inflation', g.metrics.inflation) +
        statsCard('Public debt', 'debt', g.debt) +
        statsCard('Annual policy budget', 'debt', E.budget(g), 'Spondula billion') + '</div>') +
      tab('Trade statistics', 'Exports, imports, dependence', '<div class="econ-stat-grid">' +
        statsCard('Exports', 'debt', t.exports, 'Spondula billion · illustrative') +
        statsCard('Imports', 'debt', t.imports, 'Spondula billion · illustrative') +
        statsCard('Trade balance', 'debt', t.balance, 'Spondula billion · illustrative') +
        statsCard('Trade with ' + g.profile.partner, 'unemployment', t.partnerShare, 'Share of total trade') +
        statsCard(g.profile.resource + ' in exports', 'unemployment', t.resourceShare, 'Share of total exports') +
        '<article class="econ-stat"><small>Trade bloc</small><strong>' + g.profile.tradeBloc + '</strong><span>' + g.profile.geography + '</span></article></div>') +
      tab('Development statistics', 'People, services, institutions', '<div class="econ-stat-grid">' +
        ['poverty','food','health','education','gender','water','energy','inequality','capacity','corruption','climate'].map(id => statsCard(byMetric(id).label, id, E.stat(g, id))).join('') +
        statsCard('Informal employment', 'unemployment', g.profile.informalEmployment) +
        statsCard('Rural population', 'unemployment', g.profile.ruralShare) +
        statsCard('Food import dependence', 'unemployment', g.profile.foodImportDependence) + '</div>') + '</div>';
  }
  function intro() {
    ui.scenario ||= E.newScenario();
    shell('Econostan', 'Guide a fictional country through 10 years. Weigh advice, choose policies and respond to events.', '<section class="panel"><span class="tag">COUNTRY BRIEF</span><h2>Your Econostan</h2>' + profile(ui.scenario) + '<button class="secondary" id="econ-reroll">Generate another starting country</button><p class="saved">Currency: Spondula ($). Figures are invented teaching estimates. Progress stays in this tab.</p></section>' +
      '<section class="panel econ-setup"><fieldset class="econ-mode"><legend>Choose your targets for the 10 years</legend>' +
      [['choose','Choose four SDGs','Pick four goals below.'],['random','Four random SDGs','The game chooses four goals.'],['all','All 17 SDGs','Try to improve every goal.'],['macro','Macroeconomic targets','HDI proxy, GDP per capita, unemployment and inflation.']].map(([id,title,note],i) => '<label><input type="radio" name="econ-mode" value="' + id + '"' + (!i ? ' checked' : '') + '><span><strong>' + title + '</strong><small>' + note + '</small></span></label>').join('') +
      '</fieldset><fieldset class="econ-objectives" id="econ-objectives"><legend>Select exactly four SDGs</legend><div class="econ-objective-grid">' +
      E.SDGS.map(goal => '<label><input type="checkbox" name="econ-objective" value="' + goal.id + '"><span><small>SDG ' + goal.sdg + '</small><strong>' + goal.title + '</strong></span></label>').join('') +
      '</div></fieldset><p id="econ-start-status" class="saved" role="status">0 of 4 SDGs selected.</p><button id="econ-start" disabled>Start year 1</button></section>');
    const mode = () => app.querySelector('[name="econ-mode"]:checked').value;
    const checks = [...app.querySelectorAll('[name="econ-objective"]')];
    const status = app.querySelector('#econ-start-status'), start = app.querySelector('#econ-start');
    function update() {
      const manual = mode() === 'choose', count = checks.filter(c => c.checked).length;
      app.querySelector('#econ-objectives').hidden = !manual;
      start.disabled = manual && count !== 4;
      status.textContent = manual ? count + ' of 4 SDGs selected.' : 'Ready to begin.';
    }
    checks.forEach(c => c.onchange = () => {
      if (checks.filter(x => x.checked).length > 4) { c.checked = false; status.textContent = 'Choose at most four SDGs.'; }
      else update();
    });
    app.querySelectorAll('[name="econ-mode"]').forEach(c => c.onchange = update);
    app.querySelector('#econ-reroll').onclick = () => { ui.scenario = E.newScenario(); intro(); };
    start.onclick = () => {
      ui.game = E.create({ mode: mode(), chosen: checks.filter(c => c.checked).map(c => c.value), scenario: ui.scenario });
      ui.selected.clear(); ui.recap = false; render();
    };
  }
  function year(g) {
    const available = E.budget(g), event = E.eventForYear(g);
    const advisers = E.advice(g);
    shell('Year ' + g.year + ' of ' + E.ROUNDS, 'Read the advisers’ views, then choose one or two policies. Advice can be useful or misleading.',
      '<section class="panel econ-year-brief"><div><span class="tag">YOUR TARGETS</span><h2>' + (g.mode === 'all' ? 'All 17 SDGs' : g.mode === 'macro' ? 'Macroeconomic targets' : 'Four SDGs') + '</h2><p>One round equals one year.</p></div><div><span class="tag">ANNUAL BUDGET</span><h2>' + money(available) + '</h2><p>Debt ' + money(g.debt) + ' · Borrow up to ' + money(E.BORROW_LIMIT) + '</p></div><div><span class="tag">DELIVERY</span><h2>' + Math.round(E.implementation(g.metrics) * 100) + '%</h2><p>Capacity and corruption influence policy results.</p></div></section>' +
      '<details class="panel econ-target-panel"' + (g.objectives.length <= 4 ? ' open' : '') + '><summary>Your game targets <span>' + g.objectives.length + ' targets</span></summary>' + goals(g) + '</details>' +
      '<section class="panel econ-event"><span class="tag">THIS YEAR’S EVENT</span><h2>' + (event?.title || 'No major external event') + '</h2><p>' + (event?.detail || 'Conditions are relatively stable this year.') + '</p></section>' +
      '<section class="econ-advisers"><h2>Advice at the start of the year</h2><p class="saved">Each adviser highlights two indicators and suggests one policy. Judge each recommendation for yourself.</p><div class="econ-adviser-grid">' +
      advisers.map(a => '<article class="panel econ-adviser"><h3>' + a.name + '</h3><div class="econ-highlights">' + a.highlights.map(h => {
        const id = E.METRICS.find(m => m.label === h.label).id;
        return '<div><small>' + h.label + '</small><strong>' + fmt(id, h.value) + '</strong><span>' + (h.change ? signed(h.change) + ' since last year' : 'Current level') + '</span></div>';
      }).join('') + '</div><p><strong>Suggested policy:</strong> ' + a.suggestion + '</p></article>').join('') + '</div></section>' +
      '<section class="econ-choices"><h2>Choose policies</h2><div class="econ-policy-grid">' + E.POLICIES.map(p => '<label class="econ-policy"><span class="econ-policy-title"><input type="checkbox" name="econ-policy" value="' + p.id + '"' + (ui.selected.has(p.id) ? ' checked' : '') + '><strong>' + p.title + '</strong><span class="econ-cost">' + money(p.cost) + '</span></span><span>' + p.benefit + '</span><small>Trade-off: ' + p.tradeoff + '</small></label>').join('') + '</div></section>' +
      '<section class="panel econ-action"><strong id="econ-choice-summary"></strong><p id="econ-choice-status" class="saved" role="status"></p><button id="econ-implement">Implement policies</button><p class="saved">Unspent budget expires each year. Some effects arrive later.</p></section>' + dashboards(g));
    const checks = [...app.querySelectorAll('[name="econ-policy"]')], status = app.querySelector('#econ-choice-status'), summary = app.querySelector('#econ-choice-summary'), button = app.querySelector('#econ-implement');
    function update() {
      const cost = [...ui.selected].reduce((n,id) => n + byPolicy(id).cost, 0), borrowed = Math.max(0, cost - available);
      summary.textContent = ui.selected.size + ' of 2 policies · ' + money(cost) + ' spent' + (borrowed ? ' · ' + money(borrowed) + ' borrowed' : '');
      button.disabled = !ui.selected.size;
    }
    checks.forEach(c => c.onchange = () => {
      const selected = checks.filter(x => x.checked), cost = selected.reduce((n,x) => n + byPolicy(x.value).cost, 0);
      if (selected.length > 2 || cost > available + E.BORROW_LIMIT) { c.checked = false; status.textContent = selected.length > 2 ? 'Choose at most two policies.' : 'The limit including borrowing is ' + money(available + E.BORROW_LIMIT) + '.'; }
      else status.textContent = '';
      ui.selected = new Set(checks.filter(x => x.checked).map(x => x.value)); update();
    });
    button.onclick = () => { try { ui.game = E.advance(g, [...ui.selected]); ui.selected.clear(); ui.recap = true; render(); } catch (error) { status.textContent = error.message; } };
    update();
  }
  function recap(g) {
    const r = g.history.at(-1), changed = E.METRICS.filter(m => r.changes[m.id]);
    shell('Year ' + r.year + ' results', 'Review what changed before making next year’s decisions.',
      '<div class="econ-recap-grid"><section class="panel"><span class="tag">YOUR DECISIONS</span><h2>' + r.policies.map(id => byPolicy(id).title).join(' + ') + '</h2><p>Spent ' + money(r.spending) + ' of ' + money(r.available) + (r.borrowed ? '; borrowed ' + money(r.borrowed) : '') + '. Helpful effects were delivered at ' + r.factor + '% effectiveness.</p><p><strong>Event:</strong> ' + (r.event || 'No major external event') + (r.buffer ? ' · ' + r.buffer : '') + '</p></section>' +
      '<section class="panel"><span class="tag">INDICATOR CHANGES</span><div class="econ-deltas">' + (changed.length ? changed.map(m => {
        const d = r.changes[m.id], favorable = m.lowerIsBetter ? d < 0 : d > 0;
        const value = m.id === 'gdp' || m.id === 'debt' ? (d > 0 ? '+' : '-') + fmt(m.id, Math.abs(d)) : signed(d) + m.unit;
        return '<div><span>' + m.label + '</span><strong class="' + (favorable ? 'econ-good' : 'econ-bad') + '">' + value + '</strong></div>';
      }).join('') : '<p>No indicator changed.</p>') + '</div></section></div>' +
      '<details class="panel econ-trace"><summary>See what caused each change</summary><ul>' + r.contributions.filter(c => Object.keys(c.effects).length).map(c => '<li><strong>' + c.title + '</strong> <span class="saved">(' + c.source + ')</span>: ' + Object.entries(c.effects).map(([id,n]) => byMetric(id).label + ' ' + signed(n)).join(' · ') + '</li>').join('') + '</ul></details>' +
      '<div class="controls"><button id="econ-continue">' + (g.year > E.ROUNDS ? 'See final report' : 'Continue to year ' + g.year) + '</button></div>');
    app.querySelector('#econ-continue').onclick = () => { ui.recap = false; render(); };
  }
  function finish(g) {
    const achieved = g.objectives.filter(id => E.goalMet(g,id)).length;
    shell('Econostan: your results', achieved + ' of ' + g.objectives.length + ' targets reached after 10 years. Compare outcomes and assess the trade-offs.',
      '<section class="panel"><span class="tag">YOUR TARGETS</span><h2>' + achieved + ' of ' + g.objectives.length + ' reached</h2><div class="econ-final-goals">' + g.objectives.map(id => {
        const goal = E.definition(id), start = E.stat({ metrics: g.initial, debt: g.initial.debt }, goal.metric);
        return '<article><small>' + label(goal) + ' · ' + (E.goalMet(g,id) ? 'Reached' : 'Not yet reached') + '</small><h3>' + goal.title + '</h3><strong>' + fmt(goal.metric,start) + ' → ' + fmt(goal.metric,E.stat(g,goal.metric)) + '</strong><p>Aim ' + (goal.direction === 'down' ? '≤' : '≥') + ' ' + fmt(goal.metric,g.targets[id]) + '</p></article>';
      }).join('') + '</div><p>Final public debt: ' + money(g.debt) + ' · Started at ' + money(g.initial.debt) + '.</p>' + (g.pending.length ? '<p class="saved">Some policy effects are due after year 10 and are not counted above.</p>' : '') + '</section>' +
      dashboards(g) + '<section class="panel"><h2>Your 10-year record</h2><ol class="econ-timeline">' + g.history.map(r => '<li><strong>Year ' + r.year + ':</strong> ' + r.policies.map(id => byPolicy(id).title).join(' + ') + ' · ' + (r.event || 'No major event') + (r.borrowed ? ' · borrowed ' + money(r.borrowed) : '') + '</li>').join('') + '</ol><h3>Evaluate your strategy</h3><ol class="steps"><li>Which advice was helpful, and which was misleading?</li><li>Which policy had a delayed benefit or hidden cost?</li><li>How did debt, institutions, trade and events affect your choices?</li></ol><p class="saved">All outcomes are illustrative. This is a teaching game, not an economic forecast.</p><button id="econ-restart">Play again with a new country</button></section>');
    app.querySelector('#econ-restart').onclick = () => { ui.game = null; ui.scenario = null; ui.recap = false; ui.selected.clear(); render(); };
  }
  function render() { if (!ui.game) intro(); else if (ui.recap) recap(ui.game); else if (ui.game.year > E.ROUNDS) finish(ui.game); else year(ui.game); }
  render();
}
