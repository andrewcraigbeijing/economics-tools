/* Fictional local teaching game. No choices are sent to a service. */
const econostanUi = { game: null, scenario: null, selected: new Set(), recap: false, adviceGuess: null, adviceChecked: false };
function econostanPage() {
  const E = EconostanEngine, ui = econostanUi;
  const byPolicy = id => E.POLICIES.find(p => p.id === id);
  const byMetric = id => E.METRICS.find(m => m.id === id);
  const fmt = (id, n) => id === 'gdp' ? '$' + Math.round(n).toLocaleString() : id === 'debt' ? (n < 0 ? '-$' + Math.abs(n) : '$' + n) + 'bn' : id === 'hdi' ? Number(n).toFixed(3) : n + (byMetric(id)?.unit || (id === 'unemployment' ? '%' : '/100'));
  const money = n => fmt('debt', n), signed = n => (n > 0 ? '+' : '') + n;
  const label = g => g.sdg ? 'SDG ' + g.sdg : 'MACRO';
  const scoreTarget = (g, goal) => goal.direction === 'down' ? 100 - g.targets[goal.id] : g.targets[goal.id];
  const measure = (name, value, unit, note) => '<article class="econ-stat"><small>' + name + '</small><strong>' + value + unit + '</strong><span>' + note + '</span></article>';
  function shell(title, description, body) {
    app.innerHTML = '<div class="econostan"><a class="entry-link" href="#play">← Play</a><div class="page-top"><div class="eyebrow">DEVELOPMENT ECONOMICS · POLICY GAME</div><h1>' + title + '</h1><p>' + description + '</p></div>' + body + '</div>';
    app.querySelector('h1').setAttribute('tabindex', '-1');
    app.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function profile(s) {
    const p = s.profile;
    const d = E.developmentStats({ metrics: s.metrics, debt: s.debt, profile: p });
    const item = (name, value, note) => '<div><small>' + name + '</small><strong>' + value + '</strong><span>' + note + '</span></div>';
    return '<div class="econ-profile">' +
      item('GDP per capita', fmt('gdp', s.metrics.gdp), 'Annual output per person · Spondula') +
      item('HDI proxy', fmt('hdi', E.hdi({ metrics: s.metrics })), 'Health, education and income estimate') +
      item('Public debt / GDP', d.debtToGdp + '%', money(s.debt) + ' debt / ' + money(d.gdpBn) + ' annual GDP') +
      item('Resources', p.abundance === 'resource rich' ? 'Resource rich' : 'Resource poor', p.resource + ' ' + (p.abundance === 'resource rich' ? 'exports' : 'deposits')) +
      item('Trade position', p.geography + ' · ' + p.tradeBloc, p.dependence + '% of trade tied to ' + p.partner) +
      item('People and work', p.population + ' million people', p.ruralShare + '% rural · ' + p.informalEmployment + '% informal employment') +
      item('Environment', p.concern, p.foodImportDependence + '% food import dependence') +
      item('Health and education', d.lifeExpectancy + ' years life expectancy', d.adultLiteracy + '% adult literacy · ' + d.secondaryEnrolment + '% secondary enrolment') + '</div>';
  }
  function goals(g) {
    return '<div class="econ-targets">' + g.objectives.map(id => {
      const goal = E.definition(id), met = E.goalMet(g, id);
      const progress = goal.sdg ? 'Game index ' + E.sdgScore(g, goal) + '/100 → ≥ ' + scoreTarget(g, goal) + '/100' : fmt(goal.metric, E.stat(g, goal.metric)) + ' → ' + (goal.direction === 'down' ? '≤' : '≥') + ' ' + fmt(goal.metric, g.targets[id]);
      return '<article class="econ-target' + (met ? ' met' : '') + '"><small>' + label(goal) + ' · ' + (met ? 'Reached' : 'In progress') + '</small><strong>' + goal.title + '</strong><span>' + progress + '</span></article>';
    }).join('') + '</div>';
  }
  function statsCard(name, key, value, note = '') {
    return '<article class="econ-stat"><small>' + name + '</small><strong>' + fmt(key, value) + '</strong>' + (note ? '<span>' + note + '</span>' : '') + '</article>';
  }
  function dashboards(g) {
    const t = E.tradeStats(g);
    const d = E.developmentStats(g);
    const sdgs = E.SDGS.map(goal => {
      const priority = g.objectives.includes(goal.id);
      return '<article class="econ-sdg-card' + (priority ? ' is-priority' : '') + '"><small>SDG ' + goal.sdg + (priority ? ' · Target' : '') + '</small><strong>' + goal.title + '</strong><span>Game index: ' + E.sdgScore(g, goal) + '/100</span>' + (priority ? '<em>Aim ≥ ' + scoreTarget(g, goal) + '/100</em>' : '') + '</article>';
    }).join('');
    const tab = (title, caption, body) => '<details class="panel econ-tab"><summary>' + title + ' <span>' + caption + '</span></summary><div class="econ-tab-body">' + body + '</div></details>';
    return '<div class="econ-dashboards">' +
      tab('SDGs', 'All 17 goals', '<p class="saved">Each number is a game index out of 100; higher means better progress. It is not an official SDG score. The development tab shows named measures and units.</p><div class="econ-sdg-grid">' + sdgs + '</div>') +
      tab('Macroeconomic statistics', 'Output, prices, jobs, debt', '<div class="econ-stat-grid">' +
        statsCard('HDI proxy', 'hdi', E.hdi(g), 'Simplified health, education and income index') +
        statsCard('GDP per capita', 'gdp', g.metrics.gdp, 'Spondula per person') +
        measure('Annual GDP', money(d.gdpBn), '', 'Total output · Spondula billion') +
        statsCard('Unemployment proxy', 'unemployment', E.unemployment(g)) +
        statsCard('Inflation', 'inflation', g.metrics.inflation) +
        statsCard('Public debt', 'debt', g.debt) +
        measure('Public debt / GDP', d.debtToGdp, '%', 'Public debt divided by annual GDP') +
        statsCard('Annual policy budget', 'debt', E.budget(g), 'Spondula billion') + '</div>') +
      tab('Trade statistics', 'Exports, imports, dependence', '<div class="econ-stat-grid">' +
        statsCard('Exports', 'debt', t.exports, 'Spondula billion · illustrative') +
        statsCard('Imports', 'debt', t.imports, 'Spondula billion · illustrative') +
        statsCard('Trade balance', 'debt', t.balance, 'Spondula billion · illustrative') +
        statsCard('Trade with ' + g.profile.partner, 'unemployment', t.partnerShare, 'Share of total trade') +
        statsCard(g.profile.resource + ' in exports', 'unemployment', t.resourceShare, 'Share of total exports') +
        '<article class="econ-stat"><small>Trade bloc</small><strong>' + g.profile.tradeBloc + '</strong><span>' + g.profile.geography + '</span></article></div>') +
      tab('Development statistics', 'Poverty, health, education, access', '<p class="saved">Standard development measures with simulated values for fictional Econostan. These are not observed country data.</p><div class="econ-stat-grid">' +
        measure('National poverty rate', g.metrics.poverty, '%', 'Share of people below the fictional national poverty line') +
        measure('Undernourishment', d.undernourishment, '%', 'Share of people without enough dietary energy') +
        measure('Life expectancy at birth', d.lifeExpectancy, ' years', 'Expected lifespan at current mortality rates') +
        measure('Under-5 mortality', d.underFiveMortality, ' per 1,000', 'Deaths before age 5 per 1,000 live births') +
        measure('Adult literacy', d.adultLiteracy, '%', 'Share of adults able to read and write') +
        measure('Secondary school enrolment', d.secondaryEnrolment, '%', 'Share of secondary-age children enrolled') +
        measure('Access to drinking water', d.drinkingWater, '%', 'Share of people with safe drinking-water access') +
        measure('Access to sanitation', d.sanitation, '%', 'Share of people with sanitation access') +
        measure('Access to electricity', d.electricity, '%', 'Share of people with electricity access') +
        measure('Gini coefficient', d.gini, '/100', 'Higher values mean more income inequality') +
        measure('Internet use', d.internet, '%', 'Share of people using the internet') +
        measure('Gender labour-force gap', d.femaleWorkGap, ' points', 'Male minus female participation rate') +
        measure('Forest cover', d.forestCover, '%', 'Share of land covered by forest') +
        measure('Informal employment', g.profile.informalEmployment, '%', 'Share of workers in informal jobs') +
        measure('Rural population', g.profile.ruralShare, '%', 'Share of people living in rural areas') +
        '</div>') + '</div>';
  }
  function intro() {
    ui.scenario ||= E.newScenario();
    shell('Econostan', 'Guide a fictional country through 10 years. Weigh advice, choose policies and respond to events.', '<section class="panel"><span class="tag">COUNTRY BRIEF</span><h2>Your Econostan</h2><p>Econostan is a developing economy with limited public funds. Its trade position, natural resource, social conditions and environmental risk change at the start of each game. Think about how these starting conditions might affect your policy choices.</p>' + profile(ui.scenario) + '<button class="secondary" id="econ-reroll">Generate another starting country</button><p class="saved">Currency: Spondula ($). These are simulated values for a fictional country, using standard economic measures. Progress stays in this tab.</p></section>' +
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
      ui.selected.clear(); ui.recap = false; ui.adviceGuess = null; ui.adviceChecked = false; render();
    };
  }
  function year(g) {
    const baseAvailable = E.budget(g), event = E.eventForYear(g);
    const dismissal = () => E.dismissalOutcome(g, ui.adviceChecked ? ui.adviceGuess : null);
    const available = () => baseAvailable + dismissal().bonus;
    const advisers = E.advice(g);
    const badAdvice = advisers.find(a => a.quality === 'bad');
    const decisionMessage = outcome => {
      const text = outcome.kind === 'bad'
        ? 'You dismissed bad advice. You earned ' + money(outcome.bonus) + ', and corruption risk fell by ' + E.CORRUPTION_SHIFT + ' points.'
        : outcome.kind === 'good'
          ? 'You dismissed useful advice. Corruption risk rose by ' + E.CORRUPTION_SHIFT + ' points. No budget bonus.'
          : 'You kept all three advisers. No bonus or corruption change.';
      return text + (badAdvice ? ' The bad recommendation was ' + badAdvice.suggestion + '.' : ' All three recommendations were useful this year.');
    };
    const projectedCorruption = g.metrics.corruption + dismissal().corruptionDelta;
    shell('Year ' + g.year + ' of ' + E.ROUNDS, 'Review the advisers, decide whether to dismiss one, then choose one or two policies.',
      '<section class="panel econ-year-brief"><div><span class="tag">YOUR TARGETS</span><h2>' + (g.mode === 'all' ? 'All 17 SDGs' : g.mode === 'macro' ? 'Macroeconomic targets' : 'Four SDGs') + '</h2><p>One round equals one year.</p></div><div><span class="tag">ANNUAL BUDGET</span><h2 id="econ-budget">' + money(available()) + '</h2><p>Debt ' + money(g.debt) + ' · Borrow up to ' + money(E.BORROW_LIMIT) + '</p></div><div><span class="tag">DELIVERY</span><h2 id="econ-delivery">' + Math.round(E.implementation({ ...g.metrics, corruption: projectedCorruption }) * 100) + '%</h2><p>Corruption risk <span id="econ-corruption">' + projectedCorruption + '/100' + (ui.adviceChecked && dismissal().corruptionDelta ? ' after this decision' : '') + '</span> · capacity and corruption influence policy results.</p></div></section>' +
      '<details class="panel econ-target-panel"' + (g.objectives.length <= 4 ? ' open' : '') + '><summary>Your game targets <span>' + g.objectives.length + ' targets</span></summary>' + goals(g) + '</details>' +
      '<section class="panel econ-event"><span class="tag">THIS YEAR’S EVENT</span><h2>' + (event?.title || 'No major external event') + '</h2><p>' + (event?.detail || 'Conditions are relatively stable this year.') + '</p></section>' +
      '<section class="econ-advisers"><h2>Advice at the start of the year</h2><p class="saved">Three advisers each suggest a policy and explain its trade-off. Some years all three give useful advice. You may dismiss one adviser or keep them all.</p><div class="econ-adviser-grid">' +
      advisers.map(a => '<article class="panel econ-adviser"><h3>' + a.name + '</h3><div class="econ-highlights">' + a.highlights.map(h => {
        const id = E.METRICS.find(m => m.label === h.label).id;
        return '<div><small>' + h.label + '</small><strong>' + fmt(id, h.value) + '</strong><span>' + (h.change ? signed(h.change) + ' since last year' : 'Current level') + '</span></div>';
      }).join('') + '</div><p><strong>Suggested policy:</strong> ' + a.suggestion + '</p><p class="econ-adviser-blurb">“' + a.blurb + '”</p><label class="econ-advice-choice"><input type="radio" name="econ-advice" value="' + a.policyId + '"' + (ui.adviceChecked && ui.adviceGuess === a.policyId ? ' checked' : '') + (ui.adviceChecked ? ' disabled' : '') + '> Dismiss this adviser</label></article>').join('') + '</div><div class="panel econ-advice-challenge"><strong>Adviser decision</strong><p>Dismiss bad advice to earn ' + money(E.ADVICE_BONUS) + ' and lower corruption risk by ' + E.CORRUPTION_SHIFT + ' points. Dismissing good advice raises corruption risk by ' + E.CORRUPTION_SHIFT + ' points. You can keep everyone.</p><button type="button" id="econ-dismiss-adviser"' + (ui.adviceChecked ? ' disabled' : '') + '>Dismiss selected adviser</button> <button type="button" class="secondary" id="econ-keep-advisers"' + (ui.adviceChecked ? ' disabled' : '') + '>Keep all advisers</button><p id="econ-advice-result" role="status" class="saved">' + (ui.adviceChecked ? decisionMessage(dismissal()) : '') + '</p></div></section>' +
      '<section class="econ-choices"><h2>Choose policies</h2><div class="econ-policy-grid">' + E.POLICIES.map(p => '<label class="econ-policy"><span class="econ-policy-title"><input type="checkbox" name="econ-policy" value="' + p.id + '"' + (ui.selected.has(p.id) ? ' checked' : '') + '><strong>' + p.title + '</strong><span class="econ-cost">' + money(p.cost) + '</span></span><span>' + p.benefit + '</span><small>Trade-off: ' + p.tradeoff + '</small></label>').join('') + '</div></section>' +
      '<section class="panel econ-action"><strong id="econ-choice-summary"></strong><p id="econ-choice-status" class="saved" role="status"></p><button id="econ-implement">Implement policies</button><p class="saved">Unspent budget expires each year. Some effects arrive later.</p></section>' + dashboards(g));
    const checks = [...app.querySelectorAll('[name="econ-policy"]')], status = app.querySelector('#econ-choice-status'), summary = app.querySelector('#econ-choice-summary'), button = app.querySelector('#econ-implement');
    function update() {
      const cost = [...ui.selected].reduce((n,id) => n + byPolicy(id).cost, 0), borrowed = Math.max(0, cost - available());
      summary.textContent = ui.selected.size + ' of 2 policies · ' + money(cost) + ' spent' + (borrowed ? ' · ' + money(borrowed) + ' borrowed' : '');
      button.disabled = !ui.selected.size;
    }
    checks.forEach(c => c.onchange = () => {
      const selected = checks.filter(x => x.checked), cost = selected.reduce((n,x) => n + byPolicy(x.value).cost, 0);
      if (selected.length > 2 || cost > available() + E.BORROW_LIMIT) { c.checked = false; status.textContent = selected.length > 2 ? 'Choose at most two policies.' : 'The limit including borrowing is ' + money(available() + E.BORROW_LIMIT) + '.'; }
      else status.textContent = '';
      ui.selected = new Set(checks.filter(x => x.checked).map(x => x.value)); update();
    });
    function settleAdvisers(policyId) {
      if (ui.adviceChecked) return;
      ui.adviceGuess = policyId; ui.adviceChecked = true;
      const outcome = dismissal();
      app.querySelector('#econ-advice-result').textContent = decisionMessage(outcome);
      app.querySelectorAll('[name="econ-advice"]').forEach(radio => radio.disabled = true);
      app.querySelector('#econ-dismiss-adviser').disabled = true;
      app.querySelector('#econ-keep-advisers').disabled = true;
      app.querySelector('#econ-budget').textContent = money(available());
      app.querySelector('#econ-corruption').textContent = (g.metrics.corruption + outcome.corruptionDelta) + '/100 after this decision';
      app.querySelector('#econ-delivery').textContent = Math.round(E.implementation({ ...g.metrics, corruption: g.metrics.corruption + outcome.corruptionDelta }) * 100) + '%';
      update();
    }
    app.querySelector('#econ-dismiss-adviser').onclick = () => {
      const choice = app.querySelector('[name="econ-advice"]:checked');
      if (!choice) { app.querySelector('#econ-advice-result').textContent = 'Select an adviser to dismiss, or keep them all.'; return; }
      settleAdvisers(choice.value);
    };
    app.querySelector('#econ-keep-advisers').onclick = () => settleAdvisers(null);
    button.onclick = () => { try { ui.game = E.advance(g, [...ui.selected], ui.adviceChecked ? ui.adviceGuess : null); ui.selected.clear(); ui.recap = true; render(); } catch (error) { status.textContent = error.message; } };
    update();
  }
  function recap(g) {
    const r = g.history.at(-1), changed = E.METRICS.filter(m => r.changes[m.id]);
    shell('Year ' + r.year + ' results', 'Review what changed before making next year’s decisions.',
      '<div class="econ-recap-grid"><section class="panel"><span class="tag">YOUR DECISIONS</span><h2>' + r.policies.map(id => byPolicy(id).title).join(' + ') + '</h2><p>Spent ' + money(r.spending) + ' of ' + money(r.available) + (r.bonus ? ' (includes ' + money(r.bonus) + ' adviser bonus)' : '') + (r.borrowed ? '; borrowed ' + money(r.borrowed) : '') + '. Helpful effects were delivered at ' + r.factor + '% effectiveness.</p><p><strong>Adviser decision:</strong> ' + (r.dismissalKind === 'bad' ? 'Bad advice dismissed · ' + money(r.bonus) + ' awarded and corruption fell.' : r.dismissalKind === 'good' ? 'Good advice dismissed · corruption rose.' : 'All advisers kept · no effect.') + (r.badSuggestion ? ' Bad advice came from ' + r.badSuggestion + '.' : ' All three gave useful advice.') + '</p><p><strong>Event:</strong> ' + (r.event || 'No major external event') + (r.buffer ? ' · ' + r.buffer : '') + '</p></section>' +
      '<section class="panel"><span class="tag">INDICATOR CHANGES</span><div class="econ-deltas">' + (changed.length ? changed.map(m => {
        const d = r.changes[m.id], favorable = m.lowerIsBetter ? d < 0 : d > 0;
        const value = m.id === 'gdp' || m.id === 'debt' ? (d > 0 ? '+' : '-') + fmt(m.id, Math.abs(d)) : signed(d) + m.unit;
        return '<div><span>' + m.label + '</span><strong class="' + (favorable ? 'econ-good' : 'econ-bad') + '">' + value + '</strong></div>';
      }).join('') : '<p>No indicator changed.</p>') + '</div></section></div>' +
      '<details class="panel econ-trace"><summary>See what caused each change</summary><ul>' + r.contributions.filter(c => Object.keys(c.effects).length).map(c => '<li><strong>' + c.title + '</strong> <span class="saved">(' + c.source + ')</span>: ' + Object.entries(c.effects).map(([id,n]) => byMetric(id).label + ' ' + signed(n)).join(' · ') + '</li>').join('') + '</ul></details>' +
      '<div class="controls"><button id="econ-continue">' + (g.year > E.ROUNDS ? 'See final report' : 'Continue to year ' + g.year) + '</button></div>');
    app.querySelector('#econ-continue').onclick = () => { ui.recap = false; ui.adviceGuess = null; ui.adviceChecked = false; render(); };
  }
  function finish(g) {
    const achieved = g.objectives.filter(id => E.goalMet(g,id)).length;
    shell('Econostan: your results', achieved + ' of ' + g.objectives.length + ' targets reached after 10 years. Compare outcomes and assess the trade-offs.',
      '<section class="panel"><span class="tag">YOUR TARGETS</span><h2>' + achieved + ' of ' + g.objectives.length + ' reached</h2><div class="econ-final-goals">' + g.objectives.map(id => {
        const goal = E.definition(id), start = E.stat({ metrics: g.initial, debt: g.initial.debt }, goal.metric);
        return '<article><small>' + label(goal) + ' · ' + (E.goalMet(g,id) ? 'Reached' : 'Not yet reached') + '</small><h3>' + goal.title + '</h3><strong>' + (goal.sdg ? 'Game index ' + E.sdgScore({ metrics: g.initial, debt: g.initial.debt }, goal) + '/100 → ' + E.sdgScore(g, goal) + '/100' : fmt(goal.metric,start) + ' → ' + fmt(goal.metric,E.stat(g,goal.metric))) + '</strong><p>Aim ' + (goal.sdg ? '≥ ' + scoreTarget(g, goal) + '/100' : (goal.direction === 'down' ? '≤' : '≥') + ' ' + fmt(goal.metric,g.targets[id])) + '</p></article>';
      }).join('') + '</div><p>Final public debt: ' + money(g.debt) + ' · Started at ' + money(g.initial.debt) + '.</p>' + (g.pending.length ? '<p class="saved">Some policy effects are due after year 10 and are not counted above.</p>' : '') + '</section>' +
      dashboards(g) + '<section class="panel"><h2>Your 10-year record</h2><ol class="econ-timeline">' + g.history.map(r => '<li><strong>Year ' + r.year + ':</strong> ' + r.policies.map(id => byPolicy(id).title).join(' + ') + ' · ' + (r.event || 'No major event') + (r.borrowed ? ' · borrowed ' + money(r.borrowed) : '') + '</li>').join('') + '</ol><h3>Evaluate your strategy</h3><ol class="steps"><li>Which advice was helpful, and which was misleading?</li><li>Which policy had a delayed benefit or hidden cost?</li><li>How did debt, institutions, trade and events affect your choices?</li></ol><p class="saved">All outcomes are illustrative. This is a teaching game, not an economic forecast.</p><button id="econ-restart">Play again with a new country</button></section>');
    app.querySelector('#econ-restart').onclick = () => { ui.game = null; ui.scenario = null; ui.recap = false; ui.adviceGuess = null; ui.adviceChecked = false; ui.selected.clear(); render(); };
  }
  function render() { if (!ui.game) intro(); else if (ui.recap) recap(ui.game); else if (ui.game.year > E.ROUNDS) finish(ui.game); else year(ui.game); }
  render();
}
