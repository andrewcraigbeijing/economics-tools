/* Original policy recommendation practice with optional DeepSeek debate. */
let dojoCase = window.ECON_POLICY_CASES[0];
let dojoPolicy = '';
let dojoStage = 0;
let dojoHistory = [];
let dojoMessages = [];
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

function policyDojoPage() {
  dojoCase = window.ECON_POLICY_CASES[0];
  dojoPolicy = '';
  dojoStage = 0;
  dojoHistory = [];
  dojoMessages = [];
  app.innerHTML = intro('Policy Dojo', 'Make a Paper 3 style policy recommendation. Defend three reasons with case evidence, then acknowledge one evidence-based limitation.') + `
    <section class="dojo-layout">
      <div class="dojo-left">
        <section class="panel"><div class="library-kicker">THE CASE</div>
          <label for="dojo-case-select">Choose a practice case</label>
          <select id="dojo-case-select">${window.ECON_POLICY_CASES.map((item, index) => `<option value="${index}">${esc(item.unit)} · ${esc(item.title)}</option>`).join('')}</select>
          <div class="dojo-generate"><label for="dojo-unit">New AI case</label><select id="dojo-unit"><option>Micro</option><option>Macro</option><option>Global</option></select><button id="dojo-generate" class="secondary">Generate a new case</button></div>
          <div id="dojo-case-content"></div>
        </section>
        <section class="panel dojo-access"><label for="dojo-code">Class code or teacher login key for AI practice</label><input id="dojo-code" type="password" autocomplete="off" placeholder="Enter a code if you are not signed in"><p>Signed-in class and teacher access is used automatically. Your policy, arguments and case go to DeepSeek when you send a debate turn; the code is checked by Econ Studio's server.</p><p id="dojo-connection" role="status">Checking the AI connection…</p></section>
      </div>
      <div class="dojo-right">
        <section class="panel"><div class="library-kicker">YOUR POLICY</div><label for="dojo-policy">What policy do you recommend?</label><textarea id="dojo-policy" rows="4" maxlength="500" placeholder="State a specific policy and how it would work…"></textarea><button id="dojo-start">Start debate</button></section>
        <section class="panel"><div class="library-kicker">THE DEBATE</div><p id="dojo-progress">Choose a case and recommend a policy to begin.</p><div id="dojo-chat" class="dojo-chat" aria-live="polite"></div><label for="dojo-message">Your response</label><textarea id="dojo-message" rows="4" maxlength="1000" placeholder="Give one reason and support it with a fact from the case…" disabled></textarea><div class="controls"><button id="dojo-send" disabled>Send argument</button><span id="dojo-status" role="status"></span></div></section>
      </div>
    </section>`;

  const caseSelect = app.querySelector('#dojo-case-select');
  const caseContent = app.querySelector('#dojo-case-content');
  const policyInput = app.querySelector('#dojo-policy');
  const start = app.querySelector('#dojo-start');
  const messageInput = app.querySelector('#dojo-message');
  const status = app.querySelector('#dojo-status');
  const send = app.querySelector('#dojo-send');
  const generate = app.querySelector('#dojo-generate');
  const connection = app.querySelector('#dojo-connection');
  let connected = false;
  let generatedCase = null;

  function renderCase() {
    caseContent.innerHTML = `<article class="dojo-case"><span class="tag">${esc(dojoCase.unit)} · Fictional practice case</span><h2>${esc(dojoCase.title)}</h2><p>${esc(dojoCase.context)}</p><h3>Evidence</h3><ul>${dojoCase.evidence.map(item => `<li>${esc(item)}</li>`).join('')}</ul><p class="dojo-question"><strong>Task:</strong> ${esc(dojoCase.question)}</p></article>`;
  }
  function renderDebate() {
    const prompt = dojoStage > 4 ? 'Debate complete. Try another policy or case.' : dojoStage === 4 ? 'Now give one drawback or limitation, supported by case evidence.' : dojoStage ? `Reason ${dojoStage} of 3: explain why your policy is appropriate and cite case evidence.` : 'Choose a case and recommend a policy to begin.';
    app.querySelector('#dojo-progress').textContent = prompt;
    app.querySelector('#dojo-chat').innerHTML = dojoMessages.map(item => `<div class="dojo-bubble dojo-${item.role}"><strong>${item.role === 'coach' ? 'Dojo coach' : 'You'}</strong><p>${esc(item.text)}</p></div>`).join('');
    messageInput.disabled = dojoStage === 0 || dojoStage > 4 || dojoBusy;
    send.disabled = messageInput.disabled;
    generate.disabled = dojoBusy || !connected;
  }
  function resetDebate() {
    dojoPolicy = '';
    dojoStage = 0;
    dojoHistory = [];
    dojoMessages = [];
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
    const response = await fetch(policyDojoEndpoint(), { method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The AI service did not respond.');
    return data;
  }

  caseSelect.onchange = () => { dojoCase = caseSelect.value === 'generated' ? generatedCase : window.ECON_POLICY_CASES[Number(caseSelect.value)]; resetDebate(); };
  start.onclick = () => {
    if (dojoStage) {
      const previousPolicy = dojoPolicy;
      resetDebate();
      policyInput.value = previousPolicy;
      policyInput.focus();
      return;
    }
    const policy = policyInput.value.trim();
    if (policy.length < 10) { status.textContent = 'Describe a specific policy before starting.'; policyInput.focus(); return; }
    dojoPolicy = policy;
    policyInput.readOnly = true;
    start.textContent = 'Change policy';
    dojoStage = 1;
    dojoHistory = [];
    dojoMessages = [{ role: 'coach', text: `What kind of policy is that? Give me three distinct reasons why it fits ${dojoCase.title}, each supported by evidence in the case. Then tell me one drawback. Start with your first reason.` }];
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
      const result = await requestAi({ action: 'debate', case: dojoCase, policy: dojoPolicy, stage: dojoStage, message, history: dojoHistory });
      dojoMessages.push({ role: 'student', text: message }, { role: 'coach', text: result.reply });
      dojoHistory.push({ student: message, coach: result.reply });
      if (result.accepted) dojoStage++;
      messageInput.value = '';
      status.textContent = result.accepted ? (dojoStage > 4 ? 'You completed the debate.' : 'Evidence accepted. Continue.') : 'Strengthen your answer and try again.';
    } catch (error) { status.textContent = error.message; }
    dojoBusy = false;
    renderDebate();
  };
  generate.onclick = async () => {
    dojoBusy = true;
    status.textContent = 'Generating a new fictional case…';
    renderDebate();
    try {
      const result = await requestAi({ action: 'generate', unit: app.querySelector('#dojo-unit').value });
      generatedCase = result.case;
      dojoCase = generatedCase;
      const option = document.createElement('option');
      option.value = 'generated';
      option.textContent = dojoCase.unit + ' · ' + dojoCase.title + ' (AI generated)';
      caseSelect.querySelector('[value="generated"]')?.remove();
      caseSelect.append(option);
      caseSelect.value = 'generated';
      resetDebate();
      status.textContent = 'New case ready. Check its figures and logic before using it.';
    } catch (error) { status.textContent = error.message; }
    dojoBusy = false;
    renderDebate();
  };
  renderCase();
  renderDebate();
  const endpoint = policyDojoEndpoint();
  if (!endpoint) { connection.textContent = 'AI debate is not connected yet. You can read the practice cases.'; return; }
  fetch(endpoint + '/health', { credentials: 'omit', signal: AbortSignal.timeout(12000) })
    .then(response => response.json()).then(result => {
      if (!connection.isConnected) return;
      connected = result.ready === true;
      connection.textContent = connected ? 'AI debate is available for class-code or teacher access.' : 'AI debate is not connected yet. You can read the practice cases.';
      renderDebate();
    }).catch(() => { if (connection.isConnected) connection.textContent = 'AI connection could not be checked. Try again shortly.'; });
}

nav.insertAdjacentHTML('beforeend', '<a href="#policy-dojo">◈ <span>Policy Dojo</span></a>');
const beforePolicyDojoRoute = route;
route = function () {
  if (location.hash === '#policy-dojo') {
    if (flashSketch) { flashSketch.destroy(); flashSketch = null; }
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('active', link.hash === '#policy-dojo'));
    policyDojoPage();
    window.scrollTo(0, 0);
  } else beforePolicyDojoRoute();
};
route();
