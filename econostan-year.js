/* Year screen for the fictional Econostan policy game. */
function econostanYearPage(g, ctx) {
  const { E, ui, app, shell, fmt, money, byPolicy, goals, dashboards, progressMarkup, render } = ctx;
  const ongoing = E.activeProjects(g);
  const advisers = E.advice(g);
  const badAdvice = advisers.find(item => item.quality === 'bad');
  const dismissal = () => E.dismissalOutcome(g, ui.adviceChecked ? ui.adviceGuess : null);
  const options = () => ({
    taxChange: { direction: ui.taxDirection, focus: ui.taxFocus },
    tradeDecision: g.tradeOffer ? ui.tradeDecision : null,
    seekTrade: !g.tradeSearch && !g.tradeOffer && ui.seekTrade
  });
  const finance = () => E.fiscalPlan(g, { ...options(), dismissedPolicyId: ui.adviceChecked ? ui.adviceGuess : null });
  const newSpending = () => [...ui.selected].reduce((total, id) => total + byPolicy(id).cost, 0);
  const decisionMessage = outcome => {
    const result = outcome.kind === 'bad'
      ? 'You fired an adviser who gave bad advice. Your budget gains ' + money(outcome.bonus) + ' and corruption risk falls by ' + E.CORRUPTION_SHIFT + ' points.'
      : outcome.kind === 'good'
        ? 'You fired an adviser who gave good advice. Corruption risk rises by ' + E.CORRUPTION_SHIFT + ' points. There is no budget bonus.'
        : 'You kept all three advisers. There is no budget or corruption change.';
    return result + (badAdvice ? ' The bad recommendation was ' + badAdvice.suggestion + '.' : ' All three recommendations were useful this year.');
  };
  const plan = finance();
  const projectedCorruption = g.metrics.corruption + dismissal().corruptionDelta;
  const projectCard = project => {
    const active = ongoing.find(item => item.id === project.id);
    const remaining = active ? active.endYear - g.year + 1 : project.duration;
    return '<label class="econ-policy' + (active ? ' econ-policy-ongoing' : '') + '"><span class="econ-policy-title"><input type="checkbox" name="econ-policy" value="' + project.id + '"' +
      (active || ui.selected.has(project.id) ? ' checked' : '') + (active ? ' disabled' : '') + '><strong>' + project.title + '</strong><span class="econ-cost">' + money(project.cost) + '/year</span></span>' +
      '<span>' + project.benefit + '</span><small>' + (active ? 'Ongoing · ' + remaining + ' year' + (remaining === 1 ? '' : 's') + ' left · preselected' : project.duration + ' year' + (project.duration === 1 ? '' : 's') + ' total') +
      ' · Trade-off: ' + project.tradeoff + '</small></label>';
  };
  const categories = [
    ['micro', 'Microeconomic Policy making'],
    ['macro', 'Macroeconomic policy making'],
    ['global', 'Global economic policy making']
  ];
  const projectTabs = '<div class="econ-policy-tabs" role="tablist" aria-label="Policy areas">' +
    categories.map(([id, title]) => '<button type="button" role="tab" id="econ-tab-' + id + '" aria-controls="econ-panel-' + id + '" aria-selected="' + (ui.policyTab === id) + '" data-tab="' + id + '">' + title + '</button>').join('') + '</div>' +
    categories.map(([id, title]) => '<section class="econ-policy-panel" role="tabpanel" id="econ-panel-' + id + '" aria-labelledby="econ-tab-' + id + '"' + (ui.policyTab === id ? '' : ' hidden') + '>' +
      (id === 'macro'
        ? '<div class="panel econ-tax"><h3>Change taxes</h3><p>Choose a change and who it focuses on. The revenue change continues in later years.</p><label>Tax change <select id="econ-tax-direction"><option value="none"' + (ui.taxDirection === 'none' ? ' selected' : '') + '>No change</option><option value="increase"' + (ui.taxDirection === 'increase' ? ' selected' : '') + '>Increase taxes</option><option value="decrease"' + (ui.taxDirection === 'decrease' ? ' selected' : '') + '>Decrease taxes</option></select></label><label>Income focus <select id="econ-tax-focus"' + (ui.taxDirection === 'none' ? ' disabled' : '') + '><option value="higher"' + (ui.taxFocus === 'higher' ? ' selected' : '') + '>Higher income</option><option value="lower"' + (ui.taxFocus === 'lower' ? ' selected' : '') + '>Lower income</option><option value="balanced"' + (ui.taxFocus === 'balanced' ? ' selected' : '') + '>Balanced</option></select></label><p class="saved" id="econ-tax-preview"></p></div>'
        : '') +
      (id === 'global' ? '<div class="panel econ-trade"><h3>Trade agreement search</h3>' +
        (g.tradeOffer
          ? '<p class="tag">OFFER RECEIVED</p><h4>' + g.tradeOffer.type + ' · ' + g.tradeOffer.group + '</h4><p>Partners: ' + g.tradeOffer.partners.join(', ') + '. Annual commitment: ' + money(g.tradeOffer.annualCost) + '.</p><p><strong>Potential benefit:</strong> ' + g.tradeOffer.benefits + '</p><p><strong>Possible cost:</strong> ' + g.tradeOffer.drawback + '</p><fieldset class="econ-trade-decisions"><legend>Choose what to do with this offer</legend>' +
            [['accept','Accept'],['reject-keep','Reject and keep searching'],['reject-stop','Reject and stop looking']].map(([value, title]) => '<label><input type="radio" name="econ-trade-decision" value="' + value + '"' + (ui.tradeDecision === value ? ' checked' : '') + '> ' + title + '</label>').join('') + '</fieldset>'
          : g.tradeSearch
            ? '<p>Search underway. No offer arrived this year. Searching continues at no cost; there is a 50% chance of an offer next year.</p>'
            : '<label><input type="checkbox" id="econ-seek-trade"' + (ui.seekTrade ? ' checked' : '') + '> Seek trade agreement · free to start</label><p class="saved">Next year has a 50% chance of an offer. The type and partner group are random. Any accepted agreement has annual costs and benefits.</p>') +
        (g.agreements.length ? '<h4>Agreements in force</h4><ul>' + g.agreements.map(deal => '<li>' + deal.type + ' with ' + deal.group + ' · ' + money(deal.annualCost) + '/year</li>').join('') + '</ul>' : '') + '</div>' : '') +
      '<div class="econ-policy-grid">' + E.POLICIES.filter(project => project.category === id).map(projectCard).join('') + '</div></section>').join('');
  const commitmentsList = '<section class="panel econ-commitments"><h2>Committed spending at the start of year ' + g.year + '</h2><ul><li><strong>Debt servicing</strong> · ' + money(plan.interestCost) + '/year</li>' +
      ongoing.map(item => { const p = byPolicy(item.id); return '<li><strong>' + p.title + '</strong> · ' + money(p.cost) + '/year · ' + (item.endYear - g.year + 1) + ' year(s) left</li>'; }).join('') +
      g.agreements.map(deal => '<li><strong>' + deal.type + ' with ' + deal.group + '</strong> · ' + money(deal.annualCost) + '/year</li>').join('') + '</ul>' +
    '<p class="saved">Ongoing projects appear prechecked in their policy tabs. Their annual costs are already in the budget.</p></section>';
  const adviserCards = advisers.map(adviser => '<article class="panel econ-adviser"><h3>' + adviser.name + '</h3><div class="econ-highlights">' +
    adviser.highlights.map(item => '<div><small>' + item.label + '</small><strong>' + fmt(E.METRICS.find(m => m.label === item.label).id, item.value) + '</strong><span>' + (item.change ? (item.change > 0 ? '+' : '') + item.change + ' since last year' : 'Current level') + '</span></div>').join('') +
    '</div><p><strong>Suggested policy:</strong> ' + adviser.suggestion + '</p><p class="econ-adviser-blurb">“' + adviser.blurb + '”</p>' +
    '<button type="button" class="econ-fire-adviser" data-policy="' + adviser.policyId + '"' + (ui.adviceChecked ? ' disabled' : '') + '>' +
    (ui.adviceChecked && ui.adviceGuess === adviser.policyId ? 'Adviser fired' : 'Fire this adviser') + '</button></article>').join('');
  shell('Year ' + g.year + ' of ' + E.ROUNDS, 'Review the budget and advisers, then manage taxes, projects and trade.',
    '<section class="panel econ-fiscal"><h2>Government budget · year ' + g.year + '</h2><div class="econ-fiscal-grid">' +
    [['Annual resources','econ-resources',money(plan.resources)],['Committed spending incl. debt service','econ-committed',money(plan.committed)],['Available for new projects','econ-free',money(plan.leftForNew)],
      ['Total debt','econ-debt',money(g.debt)],['Debt / GDP','econ-debt-ratio',plan.debtToGdp + '%'],['Government interest rate','econ-rate',plan.interestRate + '%'],
      ['Debt servicing','econ-service',money(plan.interestCost)],['International credit rating','econ-rating',plan.creditRating]].map(([title,id,value]) =>
      '<div><small>' + title + '</small><strong id="' + id + '">' + value + '</strong></div>').join('') + '</div>' +
    '<p id="econ-fiscal-breakdown" class="saved"></p><p id="econ-fiscal-result" class="econ-budget-result"></p></section>' +
    commitmentsList +
    '<details class="panel econ-target-panel"' + (g.objectives.length <= 4 ? ' open' : '') + '><summary>Your game targets <span>' + g.objectives.length + ' targets</span></summary>' + goals(g) + '</details>' +
    progressMarkup(g) +
    '<section class="panel econ-event"><span class="tag">THIS YEAR’S EVENT</span><h2>' + (E.eventForYear(g)?.title || 'No major external event') + '</h2><p>' + (E.eventForYear(g)?.detail || 'Conditions are relatively stable this year.') + '</p></section>' +
    '<section class="econ-advisers"><h2>Three policy advisers</h2><p class="saved">Some years all three give good advice. You may fire one adviser or keep them all. The result is shown immediately.</p><div class="econ-adviser-grid">' + adviserCards + '</div>' +
    '<div class="panel econ-advice-challenge"><button type="button" class="secondary" id="econ-keep-advisers"' + (ui.adviceChecked ? ' disabled' : '') + '>Keep all advisers</button>' +
    '<p id="econ-advice-result" role="status" class="saved">' + (ui.adviceChecked ? decisionMessage(dismissal()) : '') + '</p></div></section>' +
    '<section class="econ-choices"><h2>Choose new projects and policies</h2><p class="saved">New projects cost the amount shown each year until completed. Existing projects are prechecked and cannot be selected again. You may start up to two new projects this year.</p>' + projectTabs + '</section>' +
    '<section class="panel econ-action"><strong id="econ-choice-summary"></strong><p id="econ-choice-status" class="saved" role="status"></p><button id="econ-implement">Finish year ' + g.year + '</button><p class="saved">Spending above resources adds to debt. Any surplus repays debt. Next year’s interest rate and debt service respond to the debt level.</p></section>' +
    dashboards(g));
  const status = app.querySelector('#econ-choice-status');
  function update() {
    const f = finance(), newCost = newSpending(), gap = f.resources - f.committed - newCost;
    const repay = Math.min(g.debt, Math.max(0, gap));
    const projectedDebt = Math.round((g.debt + Math.max(0, -gap) - repay) * 100) / 100;
    app.querySelector('#econ-resources').textContent = money(f.resources);
    app.querySelector('#econ-committed').textContent = money(f.committed);
    app.querySelector('#econ-free').textContent = money(f.leftForNew);
    app.querySelector('#econ-fiscal-breakdown').textContent = 'Base revenue ' + money(f.baseBudget) + ' · Tax change ' + money(f.taxChange) + ' · Adviser bonus ' + money(f.adviserBonus) + ' · Debt service ' + money(f.interestCost) + (f.newAgreementCost ? ' · New agreement ' + money(f.newAgreementCost) + '/year' : '') + '.';
    app.querySelector('#econ-fiscal-result').textContent = gap < 0
      ? 'Projected deficit ' + money(-gap) + ' → debt rises to ' + money(projectedDebt) + '.'
      : 'Projected surplus ' + money(gap) + ' → ' + money(repay) + ' repays debt. Projected debt ' + money(projectedDebt) + '.';
    app.querySelector('#econ-choice-summary').textContent = ongoing.length + ' ongoing · ' + ui.selected.size + ' of 2 new projects · ' + money(newCost) + '/year newly committed';
    const tax = E.taxPlan(g, options().taxChange);
    const taxPreview = app.querySelector('#econ-tax-preview');
    if (taxPreview) taxPreview.textContent = 'Annual revenue change this year and later: ' + money(tax.delta) + '. ' + tax.description + '.';
    app.querySelector('#econ-implement').disabled = !!g.tradeOffer && !ui.tradeDecision;
    if (g.tradeOffer && !ui.tradeDecision) status.textContent = 'Choose whether to accept or reject the trade offer.';
    else if (status.textContent === 'Choose whether to accept or reject the trade offer.') status.textContent = '';
  }
  function settleAdviser(policyId) {
    if (ui.adviceChecked) return;
    ui.adviceGuess = policyId; ui.adviceChecked = true;
    app.querySelector('#econ-advice-result').textContent = decisionMessage(dismissal());
    app.querySelectorAll('.econ-fire-adviser').forEach(button => {
      button.disabled = true;
      if (button.dataset.policy === policyId) button.textContent = 'Adviser fired';
    });
    app.querySelector('#econ-keep-advisers').disabled = true;
    update();
  }
  app.querySelectorAll('.econ-fire-adviser').forEach(button => button.onclick = () => settleAdviser(button.dataset.policy));
  app.querySelector('#econ-keep-advisers').onclick = () => settleAdviser(null);
  app.querySelectorAll('[role="tab"]').forEach(button => button.onclick = () => {
    ui.policyTab = button.dataset.tab;
    app.querySelectorAll('[role="tab"]').forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
    app.querySelectorAll('[role="tabpanel"]').forEach(panel => { panel.hidden = panel.id !== 'econ-panel-' + ui.policyTab; });
  });
  app.querySelectorAll('[name="econ-policy"]:not(:disabled)').forEach(check => check.onchange = () => {
    const selected = [...app.querySelectorAll('[name="econ-policy"]:checked:not(:disabled)')].map(item => item.value);
    if (selected.length > 2) { check.checked = false; status.textContent = 'Choose at most two new projects.'; }
    else status.textContent = '';
    ui.selected = new Set([...app.querySelectorAll('[name="econ-policy"]:checked:not(:disabled)')].map(item => item.value));
    update();
  });
  const taxDirection = app.querySelector('#econ-tax-direction'), taxFocus = app.querySelector('#econ-tax-focus');
  taxDirection.onchange = () => { ui.taxDirection = taxDirection.value; taxFocus.disabled = ui.taxDirection === 'none'; update(); };
  taxFocus.onchange = () => { ui.taxFocus = taxFocus.value; update(); };
  const seek = app.querySelector('#econ-seek-trade');
  if (seek) seek.onchange = () => { ui.seekTrade = seek.checked; update(); };
  app.querySelectorAll('[name="econ-trade-decision"]').forEach(radio => radio.onchange = () => { ui.tradeDecision = radio.value; update(); });
  app.querySelector('#econ-implement').onclick = () => {
    try {
      ui.game = E.advance(g, [...ui.selected], ui.adviceChecked ? ui.adviceGuess : null, options());
      ui.selected.clear(); ui.recap = true; render();
    } catch (error) { status.textContent = error.message; }
  };
  update();
}
