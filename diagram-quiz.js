/* Draw first; only an explicit request sends the image to the existing vision service. */
let diagramQuizPad = null;
let diagramQuizPending = null;
function diagramQuizPage() {
  diagramQuizPending?.abort(); diagramQuizPad?.destroy();
  const cards = EconDiagramCards.decks.filter(card => !card.level || courseLevel() === 'HL');
  app.innerHTML = intro('Diagram Quiz', 'Choose a unit or describe a diagram task, draw it, then ask AI to check your economic relationships and labels.') +
    `<section class="panel"><div class="paper-options"><label>Unit <select id="quiz-unit"><option value="">Choose a unit</option><option value="2">Micro</option><option value="3">Macro</option><option value="4">Global</option></select></label><label>Drawing task <select id="quiz-model"><option value="">Choose a model or enter your own task</option></select></label></div><label for="quiz-task">Or write your own request</label><textarea id="quiz-task" rows="3" maxlength="1500" placeholder="For example: show how a subsidy affects a competitive market"></textarea><p class="saved">AI will interpret your written task when you request feedback. It will check the drawing against that task.</p><p id="quiz-prompt" role="status"></p></section><section class="panel"><div id="quiz-pad"></div><label for="quiz-class">Class submission code (if you are not signed in)</label><input id="quiz-class" type="password" autocomplete="off"><div class="controls"><button id="quiz-send">Get AI feedback</button><button id="quiz-teacher" class="secondary">Submit as teacher</button><button id="quiz-cancel" class="secondary" hidden>Cancel</button></div><p id="quiz-status" role="status" class="saved"></p></section><div id="quiz-feedback" aria-live="polite"></div>`;
  const unit = app.querySelector('#quiz-unit'), model = app.querySelector('#quiz-model'), task = app.querySelector('#quiz-task'), prompt = app.querySelector('#quiz-prompt'), status = app.querySelector('#quiz-status'), result = app.querySelector('#quiz-feedback'), classCode = app.querySelector('#quiz-class');
  const send = app.querySelector('#quiz-send'), teacher = app.querySelector('#quiz-teacher'), cancel = app.querySelector('#quiz-cancel');
  if (studentSession?.code) classCode.value = studentSession.code;
  function selected() { return cards.find(card => card.id === model.value); }
  function populate() { const options = cards.filter(card => !unit.value || String(card.unit) === unit.value); model.innerHTML = '<option value="">Choose a model or enter your own task</option>' + options.map(card => `<option value="${esc(card.id)}">${esc(card.title)}</option>`).join(''); prompt.textContent = 'Choose a model or describe your own diagram.'; }
  unit.onchange = populate;
  model.onchange = () => { const card = selected(); if (card) { task.value = card.prompt; prompt.textContent = card.prompt; } };
  task.oninput = () => { if (task.value.trim() !== selected()?.prompt) model.value = ''; prompt.textContent = task.value.trim(); result.innerHTML = ''; };
  populate();
  diagramQuizPad = EconSketchPad.mount(app.querySelector('#quiz-pad'), 'diagram-quiz');
  cancel.onclick = () => { diagramQuizPending?.abort(); diagramQuizPending = null; status.textContent = 'Review cancelled.'; cancel.hidden = true; send.disabled = teacher.disabled = false; };
  async function review(asTeacher) {
    const context = task.value.trim() || selected()?.prompt || '';
    if (context.length < 8) { status.textContent = 'Choose a model or describe the drawing task first.'; task.focus(); return; }
    const endpoint = diagramCheckEndpoint();
    if (!endpoint || !await diagramCheckReady(endpoint)) { status.textContent = 'AI diagram review is unavailable. You can keep drawing and download your work.'; return; }
    const credentials = {};
    if (asTeacher) {
      if (!teacherKey) { status.textContent = 'Sign in as a teacher first, then return to this quiz.'; return; }
      credentials.Authorization = 'Bearer ' + teacherKey;
    } else {
      const code = studentSession?.code || classCode.value.trim();
      if (code.length < 8) { status.textContent = 'Enter your class submission code.'; classCode.focus(); return; }
      credentials['X-Class-Code'] = code;
    }
    const submission = await diagramQuizPad.exportSubmission();
    if (!submission.image) { status.textContent = 'Draw a diagram or upload a photo first.'; return; }
    const controller = new AbortController(); diagramQuizPending = controller;
    send.disabled = teacher.disabled = true; cancel.hidden = false; status.textContent = 'Reviewing your diagram…'; result.innerHTML = '';
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: window.RWE_CONFIG?.supabase?.publishableKey || '', ...credentials }, body: JSON.stringify({ context, diagramId: selected()?.id || 'other', level: courseLevel(), image: submission.image }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]), credentials: 'omit', referrerPolicy: 'no-referrer' });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw Error(data?.error || 'Review could not complete.');
      if (diagramQuizPending === controller && result.isConnected) { renderDiagramFeedback(result, data); status.textContent = 'Feedback ready. Compare it with your task.'; }
    } catch (error) { if (diagramQuizPending === controller && status.isConnected) status.textContent = error.name === 'AbortError' ? 'Review cancelled or timed out.' : error.message; }
    finally { if (diagramQuizPending === controller) { diagramQuizPending = null; send.disabled = teacher.disabled = false; cancel.hidden = true; } }
  }
  send.onclick = () => review(false); teacher.onclick = () => review(true);
}
const beforeDiagramQuizRoute = route;
route = function() { if (location.hash === '#diagram-quiz') { diagramQuizPage(); window.scrollTo(0, 0); } else { diagramQuizPending?.abort(); diagramQuizPending = null; diagramQuizPad?.destroy(); diagramQuizPad = null; beforeDiagramQuizRoute(); } };

if (location.hash === '#diagram-quiz') route();
