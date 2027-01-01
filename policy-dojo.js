/* Policy recommendation practice, shared AI case archive and evidence-based debate. */
let dojoCase = window.ECON_POLICY_CASES[0];
let dojoPolicy = '';
let dojoStage = 0;
let dojoHistory = [];
let dojoMessages = [];
let dojoSummary = null;
let dojoBusy = false;

function policyDojoEndpoint() {
  const url = window.RWE_CONFIG?.supabase?.url;
  return url?.startsWith('https://') ? url.replace(/\/$/, '') + '/functions/v1/policy-dojo' : '';
}
function policyDojoAccess() {
  const typed = document.querySelector('#dojo-code')?.value.trim() || '';
  const classCode = studentSession?.code || typed;
  const teacher = teacherAuthenticated ? teacherKey : typed;
  return {
    ...(classCode ? { 'X-Class-Code': classCode } : {}),
    ...(teacher ? { Authorization: 'Bearer ' + teacher } : {})
  };
}
function dojoBarChart(diagram) {
  if (diagram?.type === 'economic') {
    const curves = diagram.template === 'negative_externality_production'
      ? [['M55 55L485 185','D = MPB = MSB',420,165],['M55 185L485 55','MPC',440,52],['M55 150L485 20','MSC',440,19]]
      : diagram.template === 'positive_externality_consumption'
        ? [['M55 185L485 55','S = MPC = MSC',345,50],['M55 75L485 195','MPB',420,187],['M55 35L485 155','MSB',420,144]]
        : diagram.template === 'supply_demand'
          ? [['M55 55L485 185','D',458,183],['M55 185L485 55','S',458,54]] : null;
    if (!curves) return '';
    return `<figure class="dojo-chart"><figcaption>${esc(diagram.title)}</figcaption><svg viewBox="0 0 540 250" role="img" aria-label="${esc(diagram.title)}"><path d="M50 15V205H515" fill="none" stroke="#263f36" stroke-width="2"/>${curves.map(([path,label,x,y],i)=>`<path d="${path}" fill="none" stroke="${['#356580','#9a653c','#597d51'][i]}" stroke-width="3"/><text x="${x}" y="${y}" font-size="13">${esc(label)}</text>`).join('')}<text x="505" y="226" text-anchor="end" font-size="13">${esc(diagram.xLabel)}</text><text x="55" y="20" font-size="13">${esc(diagram.yLabel)}</text></svg></figure>`;
  }
  if (!diagram || !Array.isArray(diagram.labels) || !Array.isArray(diagram.values) || diagram.labels.length !== diagram.values.length) return '';
  const max = Math.max(1, ...diagram.values.map(Number));
  const width = 430 / diagram.values.length;
  const bars = diagram.values.map((raw, index) => {
    const value = Number(raw);
    const height = 145 * value / max;
    const x = 58 + index * width + 9;
    const y = 184 - height;
    return `<rect x="${x}" y="${y}" width="${Math.max(14,width-18)}" height="${height}" fill="#627d4a"/><text x="${x+(width-18)/2}" y="${Math.max(17,y-6)}" text-anchor="middle" font-size="12">${esc(String(raw))}</text><text x="${x+(width-18)/2}" y="207" text-anchor="middle" font-size="11">${esc(diagram.labels[index])}</text>`;
  }).join('');
  return `<figure class="dojo-chart"><figcaption>${esc(diagram.title)}${diagram.unit?' · '+esc(diagram.unit):''}</figcaption><svg viewBox="0 0 540 225" role="img" aria-label="${esc(diagram.title)}"><path d="M50 15V185H520" fill="none" stroke="#59634e" stroke-width="2"/>${bars}</svg></figure>`;
}
function dojoTable(table) {
  if (!Array.isArray(table.columns) || !Array.isArray(table.rows)) return '';
  return `<div class="dojo-table-wrap"><table><caption>${esc(table.title)}</caption><thead><tr>${table.columns.map(column=>`<th scope="col">${esc(column)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row=>`<tr>${row.map(cell=>`<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function dojoQuestion(raw) {
  return String(raw || '').trim();
}
function policyDojoPage() {
  dojoCase = window.ECON_POLICY_CASES[0];
  dojoPolicy = '';
  dojoStage = 0;
  dojoHistory = [];
  dojoMessages = [];
  dojoSummary = null;
  const builtIn = [...window.ECON_POLICY_CASES, ...(window.ECON_PAST_POLICY_CASES || [])];
  const archived = [];
  let archiveOffset = 0;
  let archiveHasMore = false;
  let generatedCase = null;
  let connected = false;
  let archiveReady = false;
  let selectedUnits = ['Micro'];
  app.innerHTML = intro('Policy Dojo', 'Recommend one policy. Defend three distinct reasons with case evidence, then explain one evidence-based limitation. Dojo Coach will assemble your final summary.') + `
    <section class="dojo-layout">
      <div class="dojo-left">
        <section class="panel"><div class="library-kicker">THE CASE</div>
          <label for="dojo-case-select">Choose a practice case</label><select id="dojo-case-select"></select>
          <div id="dojo-archive-picker" hidden><label for="dojo-archive-select">Shared AI-generated cases</label><select id="dojo-archive-select"></select></div>
          <div class="dojo-archive-tools"><button id="dojo-more" class="secondary" hidden>Show more saved cases</button><span id="dojo-archive-count" class="saved" role="status">Loading shared cases…</span></div>
          <fieldset class="dojo-unit-filter"><legend>Include units in a new AI case</legend><div class="flash-unit-buttons">${['Micro','Macro','Global'].map(unit=>`<button type="button" data-dojo-unit="${unit}" aria-pressed="${unit==='Micro'}">${unit}</button>`).join('')}</div><p>Choose one or combine units for a connected case.</p></fieldset>
          <div class="dojo-generate"><button id="dojo-generate" class="secondary">Generate and save a new case</button></div>
          <div id="dojo-case-content"></div>
        </section>
        <section class="panel dojo-access"><label for="dojo-code">Class code or teacher login key for AI practice</label><input id="dojo-code" type="password" autocomplete="off" placeholder="Enter a code if you are not signed in"><p>Cases generated by anyone appear in the shared archive. Only case content is saved there; your policy and debate are not. Your policy, arguments and case go to DeepSeek when sent.</p><p id="dojo-connection" role="status">Checking the AI connection…</p></section>
      </div>
      <div class="dojo-right">
        <section class="panel"><div class="library-kicker">YOUR POLICY</div><label for="dojo-policy">What policy do you recommend?</label><textarea id="dojo-policy" rows="3" maxlength="500" placeholder="State a specific policy and how it would work…"></textarea><button id="dojo-start">Start debate</button></section>
        <section class="panel"><div class="library-kicker">THE DEBATE</div><p id="dojo-progress">Choose a case and recommend a policy to begin.</p><div id="dojo-chat" class="dojo-chat" aria-live="polite"></div><label for="dojo-message">Your response</label><textarea id="dojo-message" rows="4" maxlength="1000" placeholder="Give one reason and support it with a fact from the case…" disabled></textarea><div class="controls"><button id="dojo-send" disabled>Send argument</button><button id="dojo-summary-retry" class="secondary" hidden>Try summary again</button><span id="dojo-status" role="status"></span></div><div id="dojo-summary" hidden></div></section>
      </div>
    </section>`;
  const caseSelect = app.querySelector('#dojo-case-select');
  const archiveSelect = app.querySelector('#dojo-archive-select');
  const caseContent = app.querySelector('#dojo-case-content');
  const policyInput = app.querySelector('#dojo-policy');
  const start = app.querySelector('#dojo-start');
  const messageInput = app.querySelector('#dojo-message');
  const status = app.querySelector('#dojo-status');
  const send = app.querySelector('#dojo-send');
  const generate = app.querySelector('#dojo-generate');
  const connection = app.querySelector('#dojo-connection');
  const retry = app.querySelector('#dojo-summary-retry');
  const more = app.querySelector('#dojo-more');

  function populateCases(selected = caseSelect.value || 'built:0') {
    caseSelect.innerHTML = `<optgroup label="Thirty Paper 3 practice cases">${window.ECON_POLICY_CASES.map((item,index)=>`<option value="built:${index}">${esc(item.units.join(' + '))} · ${esc(item.title)}</option>`).join('')}</optgroup><optgroup label="Adapted past paper questions">${(window.ECON_PAST_POLICY_CASES || []).map((item,index)=>`<option value="built:${window.ECON_POLICY_CASES.length+index}">${esc(item.units.join(' + '))} · ${esc(item.title)}</option>`).join('')}</optgroup>${generatedCase?`<option value="generated">Current AI case · ${esc(generatedCase.title)}</option>`:''}`;
    if (caseSelect.querySelector(`option[value="${CSS.escape(selected)}"]`)) caseSelect.value = selected;
    else caseSelect.value = 'built:0';
  }
  function populateArchiveCases() {
    const selected = archiveSelect.value;
    archiveSelect.innerHTML = `<option value="">Choose a shared AI case</option>${archived.map((item,index)=>`<option value="archive:${index}">${esc(item.case.units.join(' + '))} · ${esc(item.case.title)}</option>`).join('')}`;
    if (archiveSelect.querySelector(`option[value="${CSS.escape(selected)}"]`)) archiveSelect.value = selected;
    app.querySelector('#dojo-archive-picker').hidden = archived.length === 0;
  }
  function renderCase() {
    const paragraphs = dojoCase.paragraphs?.length ? dojoCase.paragraphs : [dojoCase.context];
    const label = dojoCase.kind === 'generated' ? 'AI-generated fictional case' : dojoCase.kind === 'past-paper' ? 'Adapted past paper question' : 'Fictional Paper 3 practice case';
    const figure = /^assets\/policy-dojo\/case-\d\d\.png$/.test(dojoCase.figure?.src || '') ? `<figure class="dojo-source-figure"><figcaption>${esc(dojoCase.figure.title)}</figcaption><a href="${esc(dojoCase.figure.src)}" target="_blank" rel="noopener"><img src="${esc(dojoCase.figure.src)}" alt="${esc(dojoCase.figure.description)}"><span>Open figure full size</span></a></figure>` : '';
    caseContent.innerHTML = `<article class="dojo-case"><span class="tag">${esc((dojoCase.units||[dojoCase.unit]).join(' + '))} · ${label}</span><h2>${esc(dojoCase.title)}</h2>${paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}${(dojoCase.tables||[]).map(dojoTable).join('')}${figure}${dojoBarChart(dojoCase.diagram)}<p class="dojo-question">${esc(dojoQuestion(dojoCase.question))}</p>${dojoCase.source?`<p class="flash-source">${esc(dojoCase.source)}</p>`:''}</article>`;
  }
  function renderDebate() {
    const prompt = dojoSummary ? 'Debate complete. Read the coach’s summary below.' : dojoStage === 5 ? 'All four arguments accepted. Dojo Coach is preparing your summary.' : dojoStage === 4 ? 'Give one drawback or limitation, supported by case evidence.' : dojoStage ? `Reason ${dojoStage} of 3: explain why your policy is appropriate and cite case evidence.` : 'Choose a case and recommend a policy to begin.';
    app.querySelector('#dojo-progress').textContent = prompt;
    app.querySelector('#dojo-chat').innerHTML = dojoMessages.map(item=>`<div class="dojo-bubble dojo-${item.role}"><strong>${item.role==='coach'?'Dojo Coach':'You'}</strong><p>${esc(item.text)}</p></div>`).join('');
    messageInput.disabled = dojoStage === 0 || dojoStage > 4 || dojoBusy;
    send.disabled = messageInput.disabled;
    generate.disabled = dojoBusy || !connected || !archiveReady || !selectedUnits.length;
    retry.hidden = dojoStage !== 5 || !!dojoSummary || dojoBusy;
    const summary = app.querySelector('#dojo-summary');
    summary.hidden = !dojoSummary;
    if (dojoSummary) summary.innerHTML = `<h3>Dojo Coach’s summary</h3><p>${esc(dojoSummary.opening)}</p><ol>${dojoSummary.reasons.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ol><h4>Limitation</h4><p>${esc(dojoSummary.limitation)}</p><h4>Overall judgement</h4><p>${esc(dojoSummary.judgement)}</p>`;
  }
  function resetDebate() {
    dojoPolicy = '';
    dojoStage = 0;
    dojoHistory = [];
    dojoMessages = [];
    dojoSummary = null;
    policyInput.value = '';
    policyInput.readOnly = false;
    start.textContent = 'Start debate';
    messageInput.value = '';
    status.textContent = '';
    renderCase();
    renderDebate();
  }
  async function requestAi(body) {
    const headers = { 'Content-Type': 'application/json', apikey: window.RWE_CONFIG.supabase.publishableKey, ...policyDojoAccess() };
    if (!headers['X-Class-Code'] && !headers.Authorization) throw new Error('Enter your class code or teacher login key first.');
    const response = await fetch(policyDojoEndpoint(), { method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(70000) });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error || 'The AI service did not respond.');
    return data;
  }
  async function loadArchive() {
    try {
      const response = await fetch(policyDojoEndpoint()+'/cases?offset='+archiveOffset, { credentials:'omit', signal:AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load saved cases.');
      for (const item of result.cases) if (!archived.some(existing=>existing.id===item.id)) archived.push(item);
      archiveOffset += result.cases.length;
      archiveHasMore = result.hasMore;
      populateArchiveCases();
      more.hidden = !archiveHasMore;
      app.querySelector('#dojo-archive-count').textContent = `${archived.length} saved AI ${archived.length===1?'case':'cases'} loaded`;
    } catch(error) { app.querySelector('#dojo-archive-count').textContent = error.message; }
  }
  async function finishSummary() {
    dojoBusy = true;
    status.textContent = 'Dojo Coach is organizing your evidence…';
    renderDebate();
    try {
      const result = await requestAi({ action:'summary', case:dojoCase, policy:dojoPolicy, history:dojoHistory });
      dojoSummary = result.summary;
      status.textContent = 'Summary ready.';
    } catch(error) { status.textContent = error.message + ' Use “Try summary again”.'; }
    dojoBusy = false;
    renderDebate();
  }
  caseSelect.onchange = () => {
    if (caseSelect.value === 'generated') dojoCase = generatedCase;
    else dojoCase = builtIn[Number(caseSelect.value.slice(6))];
    archiveSelect.value = '';
    resetDebate();
  };
  archiveSelect.onchange = () => {
    if (!archiveSelect.value) return;
    dojoCase = archived[Number(archiveSelect.value.slice(8))].case;
    resetDebate();
  };
  more.onclick = loadArchive;
  app.querySelectorAll('[data-dojo-unit]').forEach(button=>button.onclick=()=>{
    const unit = button.dataset.dojoUnit;
    selectedUnits = selectedUnits.includes(unit) ? selectedUnits.filter(value=>value!==unit) : ['Micro','Macro','Global'].filter(value=>selectedUnits.includes(value)||value===unit);
    app.querySelectorAll('[data-dojo-unit]').forEach(item=>item.setAttribute('aria-pressed',String(selectedUnits.includes(item.dataset.dojoUnit))));
    renderDebate();
  });
  start.onclick = () => {
    if (dojoStage) { const prior = dojoPolicy; resetDebate(); policyInput.value = prior; policyInput.focus(); return; }
    const policy = policyInput.value.trim();
    if (policy.length < 10) { status.textContent = 'Describe a specific policy before starting.'; policyInput.focus(); return; }
    dojoPolicy = policy;
    policyInput.readOnly = true;
    start.textContent = 'Change policy';
    dojoStage = 1;
    dojoMessages = [{ role:'coach', text:`What kind of policy is that? Give me three distinct reasons why it fits ${dojoCase.title}, each supported by evidence in the case. Then give one limitation with evidence. Start with your first reason.` }];
    status.textContent = connected ? '' : 'AI debate is waiting for the server connection.';
    renderDebate();
    messageInput.focus();
  };
  send.onclick = async () => {
    const message = messageInput.value.trim();
    if (message.length < 15) { status.textContent = 'Give a fuller argument and a fact from the case.'; return; }
    dojoBusy = true;
    status.textContent = 'The coach is considering your argument…';
    renderDebate();
    try {
      const stage = dojoStage;
      const result = await requestAi({ action:'debate', case:dojoCase, policy:dojoPolicy, stage, message, history:dojoHistory });
      dojoMessages.push({ role:'student', text:message }, { role:'coach', text:result.reply });
      dojoHistory.push({ student:message, coach:result.reply, stage, accepted:result.accepted });
      if (result.accepted) { dojoStage++; messageInput.value = ''; }
      status.textContent = result.accepted ? (dojoStage > 4 ? 'Four supported arguments accepted.' : 'Evidence accepted. Continue.') : 'Revise this argument and try again.';
    } catch(error) { status.textContent = error.message; }
    dojoBusy = false;
    renderDebate();
    if (dojoStage === 5 && !dojoSummary) await finishSummary();
  };
  retry.onclick = finishSummary;
  generate.onclick = async () => {
    dojoBusy = true;
    status.textContent = 'Generating and saving a detailed case…';
    renderDebate();
    try {
      const result = await requestAi({ action:'generate', units:selectedUnits });
      generatedCase = result.case;
      dojoCase = generatedCase;
      archived.unshift({ id:result.id, createdAt:result.createdAt, case:result.case });
      archiveOffset++;
      populateCases('generated');
      populateArchiveCases();
      archiveSelect.value = '';
      resetDebate();
      app.querySelector('#dojo-archive-count').textContent = `${archived.length} saved AI cases loaded`;
      status.textContent = 'New case saved to the shared archive. Check its figures and logic before using it.';
    } catch(error) { status.textContent = error.message; }
    dojoBusy = false;
    renderDebate();
  };
  populateCases();
  renderCase();
  renderDebate();
  const endpoint = policyDojoEndpoint();
  if (!endpoint) { connection.textContent = 'AI debate is not connected yet. You can read the practice cases.'; return; }
  loadArchive();
  fetch(endpoint+'/health', { credentials:'omit', signal:AbortSignal.timeout(12000) })
    .then(response=>response.json()).then(result=>{
      if (!connection.isConnected) return;
      connected = result.ready === true;
      archiveReady = result.archiveReady === true;
      connection.textContent = connected ? (archiveReady ? 'AI practice and the shared case archive are ready.' : 'AI debate is ready. Shared case saving needs the archive setup.') : 'AI debate is not connected yet. You can read the practice cases.';
      renderDebate();
    }).catch(()=>{ if (connection.isConnected) connection.textContent = 'AI connection could not be checked. Try again shortly.'; });
}

nav.insertAdjacentHTML('beforeend', '<a href="#policy-dojo">◈ <span>Policy Dojo</span></a>');
const beforePolicyDojoRoute = route;
route = function () {
  if (location.hash === '#policy-dojo') {
    if (flashSketch) { flashSketch.destroy(); flashSketch = null; }
    app.classList.remove('flashcard-page');
    document.querySelectorAll('nav a').forEach(link=>link.classList.toggle('active',link.hash==='#policy-dojo'));
    policyDojoPage();
    window.scrollTo(0,0);
  } else beforePolicyDojoRoute();
};
route();
