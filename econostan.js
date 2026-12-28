/* Econostan runs locally; it does not submit student choices to a service. */
const econostanUi = { game: null, selected: new Set(), recap: false };

function econostanPage() {
  const E = EconostanEngine;
  const ui = econostanUi;
  let game = ui.game;
  const number = value => (value > 0 ? '+' : '') + value;
  const valueText = (metric, value) => `${value}${metric.unit}`;
  const byId = id => E.GOALS.find(goal => goal.id === id);
  const policyById = id => E.POLICIES.find(policy => policy.id === id);

  function dashboard(metrics, selected = []) {
    return `<div class="econ-indicators">${E.METRICS.map(metric => {
      const value = metrics[metric.id];
      const progress = metric.lowerIsBetter ? 100 - value : value;
      const priority = selected.some(id => byId(id).sdg === metric.sdg);
      return `<article class="econ-indicator${priority ? ' is-priority' : ''}">
        <span class="econ-sdg">SDG ${metric.sdg}${priority ? ' · Priority' : ''}</span>
        <strong>${metric.label}</strong><span class="econ-number">${valueText(metric, value)}</span>
        <span class="econ-meter" role="img" aria-label="${metric.label}: ${valueText(metric, value)}; ${metric.lowerIsBetter ? 'lower' : 'higher'} is better"><i style="width:${progress}%"></i></span>
        <small>${metric.lowerIsBetter ? 'Lower is better' : 'Higher is better'}</small>
      </article>`;
    }).join('')}</div>`;
  }
  function goals(metrics, ids) {
    return `<div class="econ-goals">${ids.map(id => {
      const goal = byId(id);
      return `<div class="econ-goal"><span class="econ-sdg">SDG ${goal.sdg}</span><strong>${goal.title}</strong><span>Now ${E.goalValue(metrics, goal)}${goal.unit} · Aim ${goal.direction === 'down' ? '≤' : '≥'} ${goal.target}${goal.unit}</span></div>`;
    }).join('')}</div>`;
  }
  function shell(heading, description, content) {
    app.innerHTML = `<div class="econostan"><a class="entry-link" href="#play">← Play</a>
      <div class="page-top"><div class="eyebrow">DEVELOPMENT ECONOMICS · POLICY GAME</div><h1>${heading}</h1><p>${description}</p></div>
      ${content}</div>`;
  }
  function intro() {
    shell('Econostan', 'Lead a fictional country through five policy rounds. Choose two development goals, then decide how to use a limited public budget.', `
      <div class="econ-intro">
        <section class="panel"><span class="tag">COUNTRY BRIEF</span><h2>A difficult starting point</h2>
          <p>Econostan depends heavily on one export. Many rural households struggle to reach clinics, schools and markets. Public services face limited administrative capacity and procurement risks. Debt already absorbs part of the budget.</p>
          <p>Growth, poverty reduction, equality and sustainability may pull in different directions. Policies can take several rounds to work.</p>
          <p class="saved">All figures are invented teaching indices. Results illustrate economic mechanisms; they are not forecasts or official SDG measurements. Your choices stay in this tab until reload.</p>
        </section>
        <section class="panel"><fieldset class="econ-objectives"><legend>Choose two SDG objectives</legend>
          ${E.GOALS.map(goal => `<label><input type="checkbox" value="${goal.id}" name="econ-objective"><span class="econ-sdg">SDG ${goal.sdg}</span><strong>${goal.title}</strong><small>Starting ${E.goalValue(E.START, goal)}${goal.unit} · Aim ${goal.direction === 'down' ? '≤' : '≥'} ${goal.target}${goal.unit}</small></label>`).join('')}
        </fieldset><p id="econ-start-status" class="saved" role="status">Choose two goals to begin.</p><button id="econ-start" disabled>Start governing</button></section>
      </div>`);
    const checks = [...app.querySelectorAll('[name="econ-objective"]')];
    const button = app.querySelector('#econ-start');
    const status = app.querySelector('#econ-start-status');
    checks.forEach(check => check.onchange = () => {
      const selected = checks.filter(item => item.checked);
      if (selected.length > 2) {
        check.checked = false;
        status.textContent = 'Choose exactly two objectives.';
      } else {
        status.textContent = selected.length === 2 ? 'Ready to govern.' : 'Choose two goals to begin.';
      }
      button.disabled = checks.filter(item => item.checked).length !== 2;
    });
    button.onclick = () => {
      ui.game = E.create(checks.filter(item => item.checked).map(item => item.value));
      ui.selected.clear();
      ui.recap = false;
      render();
    };
  }
  function round() {
    const available = E.budget(game);
    const event = E.shock(game.round, game.metrics);
    const factor = Math.round(E.implementation(game.metrics) * 100);
    shell(`Round ${game.round} of ${E.ROUNDS}`, 'Choose one or two policies. Spending above this round’s budget becomes new debt, up to the borrowing limit.', `
      ${goals(game.metrics, game.objectives)}
      <section class="panel econ-finance"><div><span class="tag">THIS ROUND</span><h2>${available} budget units</h2><p>Debt: ${game.debt} units · Debt service: ${Math.ceil(game.debt / 15)} unit${Math.ceil(game.debt / 15) === 1 ? '' : 's'} · Borrow up to ${E.BORROW_LIMIT} more units.</p></div>
        <div><span class="tag">POLICY DELIVERY</span><h2>${factor}% effective</h2><p>Administrative capacity and corruption risk reduce helpful policy effects. Harmful side effects still occur.</p></div></section>
      <section class="panel econ-event"><span class="tag">EXTERNAL CONDITIONS</span><h3>${event.title}</h3><p>${event.detail}</p></section>
      <h2>Your policy choices</h2><div class="econ-policy-grid">${E.POLICIES.map(policy => `<label class="econ-policy">
        <span class="econ-policy-title"><input type="checkbox" name="econ-policy" value="${policy.id}" ${ui.selected.has(policy.id) ? 'checked' : ''}><strong>${policy.title}</strong><span class="econ-cost">${policy.cost} units</span></span>
        <span>${policy.benefit}</span><small>Trade-off: ${policy.tradeoff}</small>
      </label>`).join('')}</div>
      <section class="panel econ-action"><strong id="econ-choice-summary"></strong><p id="econ-choice-status" class="saved" role="status"></p><button id="econ-implement">Implement policies</button><p class="saved">Unspent budget expires each round. Delayed effects appear in later rounds.</p></section>
      <section class="econ-dashboard"><h2>SDG dashboard</h2>${dashboard(game.metrics, game.objectives)}<p class="saved">The institutional goal combines administrative capacity with lower corruption risk. These are simplified indices, not official SDG statistics.</p></section>`);
    const checks = [...app.querySelectorAll('[name="econ-policy"]')];
    const status = app.querySelector('#econ-choice-status');
    const summary = app.querySelector('#econ-choice-summary');
    const button = app.querySelector('#econ-implement');
    function update() {
      const cost = [...ui.selected].reduce((total, id) => total + policyById(id).cost, 0);
      const borrowed = Math.max(0, cost - available);
      summary.textContent = `${ui.selected.size} of 2 policies · ${cost} units spent${borrowed ? ` · ${borrowed} borrowed` : ''}`;
      button.disabled = ui.selected.size === 0;
    }
    checks.forEach(check => check.onchange = () => {
      const selected = checks.filter(item => item.checked).map(item => item.value);
      const cost = selected.reduce((total, id) => total + policyById(id).cost, 0);
      if (selected.length > 2 || cost > available + E.BORROW_LIMIT) {
        check.checked = false;
        status.textContent = selected.length > 2 ? 'Choose at most two policies.' : `These policies cost more than ${available + E.BORROW_LIMIT} units, including borrowing.`;
      } else {
        status.textContent = '';
      }
      ui.selected = new Set(checks.filter(item => item.checked).map(item => item.value));
      update();
    });
    button.onclick = () => {
      try {
        ui.game = E.advance(ui.game, [...ui.selected]);
        ui.selected.clear();
        ui.recap = true;
        render();
      } catch (error) {
        status.textContent = error.message;
      }
    };
    update();
  }
  function recap() {
    const report = game.history.at(-1);
    const changed = E.METRICS.filter(metric => report.changes[metric.id] !== 0);
    shell(`Round ${report.round} results`, 'See how your choices and the external conditions affected Econostan.', `
      <div class="econ-recap-grid"><section class="panel"><span class="tag">YOUR DECISIONS</span><h2>${report.policies.map(id => policyById(id).title).join(' + ')}</h2>
        <p>Spent ${report.spending} of ${report.available} budget units${report.borrowed ? `; borrowed ${report.borrowed}` : ''}. Helpful effects were delivered at ${report.factor}% effectiveness.</p>
        <p><strong>External event:</strong> ${report.event}.</p>
        <p><strong>Earlier investments delivered:</strong> ${report.delivered.length ? [...new Set(report.delivered)].join(', ') : 'None this round.'}</p>
        <p class="saved">Some effects from this round are scheduled for later. A result can combine policy effects, delayed benefits and the external event.</p></section>
      <section class="panel"><span class="tag">WHAT CHANGED</span><div class="econ-deltas">${changed.length ? changed.map(metric => {
        const delta = report.changes[metric.id];
        const favorable = metric.lowerIsBetter ? delta < 0 : delta > 0;
        return `<div><span>${metric.label}</span><strong class="${favorable ? 'econ-good' : 'econ-bad'}">${number(delta)}${metric.unit}</strong></div>`;
      }).join('') : '<p>No measured indicators changed this round.</p>'}</div></section></div>
      <details class="panel econ-trace"><summary>See what caused each change</summary><ul>${report.contributions.filter(item => Object.keys(item.effects).length).map(item => `<li><strong>${item.title}</strong> <span class="saved">(${item.source})</span>: ${Object.entries(item.effects).map(([id, delta]) => `${E.METRICS.find(metric => metric.id === id).label} ${number(delta)}`).join(' · ')}</li>`).join('')}</ul></details>
      ${goals(game.metrics, game.objectives)}
      <div class="controls"><button id="econ-continue">${game.round > E.ROUNDS ? 'See final report' : `Continue to round ${game.round}`}</button></div>`);
    app.querySelector('#econ-continue').onclick = () => { ui.recap = false; render(); };
  }
  function finalReport() {
    const selected = game.objectives.map(byId);
    const achieved = selected.filter(goal => E.goalMet(game.metrics, goal)).length;
    shell('Econostan: your results', `${achieved} of 2 chosen development objectives reached their illustrative targets after five rounds.`, `
      <section class="panel"><span class="tag">YOUR PRIORITIES</span><div class="econ-final-goals">${selected.map(goal => {
        const start = E.goalValue(E.START, goal);
        const finish = E.goalValue(game.metrics, goal);
        return `<article><span class="econ-sdg">SDG ${goal.sdg}</span><h2>${goal.title}</h2>
          <strong>${start}${goal.unit} → ${finish}${goal.unit}</strong><p>${E.goalMet(game.metrics, goal) ? 'Target reached' : 'Target not yet reached'} · Aim ${goal.direction === 'down' ? '≤' : '≥'} ${goal.target}${goal.unit}</p></article>`;
      }).join('')}</div><p>Final debt: ${game.debt} budget units${game.debt > 15 ? ` · ${game.debt - 15} more than at the start` : ''}.</p>
      ${game.pending.length ? `<p class="saved">Effects still due beyond the game: ${[...new Set(game.pending.map(item => item.title))].join(', ')}. Their future outcomes are not counted above.</p>` : ''}</section>
      <section class="econ-dashboard"><h2>All SDG indicators</h2>${dashboard(game.metrics, game.objectives)}</section>
      <section class="panel"><h2>Your policy record</h2><ol class="econ-timeline">${game.history.map(item => `<li><strong>Round ${item.round}:</strong> ${item.policies.map(id => policyById(id).title).join(' + ')} · ${item.event}${item.borrowed ? ` · borrowed ${item.borrowed}` : ''}</li>`).join('')}</ol>
        <h3>Evaluate your strategy</h3><ol class="steps"><li>Which policy had a delayed benefit, and was it worth its cost?</li><li>Who might have gained or lost even when an average indicator improved?</li><li>How did institutions, trade and debt limit your choices?</li></ol>
        <p class="saved">Econostan is a fictional teaching simulation. Its indices and targets are illustrative, not official SDG measurements or evidence that a policy would have the same effect in a real country.</p>
        <button id="econ-restart">Play again with new objectives</button></section>`);
    app.querySelector('#econ-restart').onclick = () => { ui.game = null; ui.selected.clear(); ui.recap = false; render(); };
  }
  function render() {
    game = ui.game;
    if (!ui.game) intro();
    else if (ui.recap) recap();
    else if (ui.game.round > E.ROUNDS) finalReport();
    else round();
    const heading = app.querySelector('.econostan h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  render();
}
