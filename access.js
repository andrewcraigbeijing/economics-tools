/* Entry routes sit alongside the existing study tools and direct links. */
let studentSession = null;
let studentLoginRequest = null;

const accessOptions = [
  { route: 'teacher', label: 'Teacher login', detail: 'View student submissions', icon: '▤' },
  { route: 'student', label: 'Student login', detail: 'Join your class study space', icon: '✎' },
  { route: 'study', label: 'Continue as guest', detail: 'Explore the study tools', icon: '○' }
];

function accessLanding() {
  app.innerHTML = `
    <section class="access-landing" aria-labelledby="access-title">
      <div class="access-intro">
        <h1 id="access-title">Your economics<br>study space.</h1>
        <p>Study and practise IB Diploma Economics at SL or HL.</p>
      </div>
      <div class="access-options" aria-label="Choose how to enter">${accessOptions.map(option => `
        <a class="access-option access-${option.route}" href="#${option.route}">
          <span class="access-icon" aria-hidden="true">${option.icon}</span>
          <span class="access-option-label">${option.label}</span>
          <span class="access-option-detail">${option.detail}</span>
          <span class="access-arrow" aria-hidden="true">→</span>
        </a>`).join('')}
      </div>
    </section>`;
}

function studentLogin() {
  const endpoint = submissionsEndpoint();
  app.innerHTML = `
    <section class="panel access-form" aria-labelledby="student-login-title">
      <h1 id="student-login-title">Student login</h1>
      <p>Enter the class submission code your teacher gave you.</p>
      <form id="student-login">
        <label for="student-login-name">Your name or student ID</label>
        <input id="student-login-name" name="student" required maxlength="100" autocomplete="off">
        <label for="student-login-class">Class name</label>
        <input id="student-login-class" name="className" required maxlength="100" autocomplete="off">
        <label for="student-login-code">Class submission code</label>
        <input id="student-login-code" name="code" type="password" required autocomplete="off">
        <p id="student-login-status" role="status">${endpoint ? '' : 'Class access is currently unavailable.'}</p>
        <button type="submit" ${endpoint ? '' : 'disabled'}>Enter study space</button>
      </form>
      <a class="access-guest-link" href="#study">Continue as guest</a>
    </section>`;

  const form = document.querySelector('#student-login');
  const status = form.querySelector('#student-login-status');
  const submit = form.querySelector('button');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!endpoint || studentLoginRequest) return;

    const fields = new FormData(form);
    const student = fields.get('student').trim();
    const className = fields.get('className').trim();
    const code = fields.get('code').trim();
    if (!student || !className || !code) {
      status.textContent = 'Enter your name, class name and class submission code.';
      return;
    }

    const controller = new AbortController();
    studentLoginRequest = controller;
    submit.disabled = true;
    status.textContent = 'Checking your class code…';
    try {
      const response = await fetch(endpoint + '/teachers', {
        headers: submissionHeaders({ 'X-Class-Code': code }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      const data = await response.json().catch(() => null);
      if (!form.isConnected || controller.signal.aborted) return;
      if (response.status === 403) throw new Error('That class code didn’t work. Check the code from your teacher.');
      if (!response.ok || !Array.isArray(data?.teachers) || !data.teachers.length) {
        throw new Error('Class access is temporarily unavailable. Try again or continue as a guest.');
      }
      studentSession = { student, className, code };
      sessionLabel.textContent = student;
      entryLink.textContent = 'Sign out';
      location.hash = '#study';
    } catch (error) {
      if (!form.isConnected || controller.signal.aborted) return;
      status.textContent = error.name === 'TimeoutError' || error instanceof TypeError
        ? 'Couldn’t connect to the class service. Try again or continue as a guest.'
        : error.message;
    } finally {
      if (studentLoginRequest === controller) studentLoginRequest = null;
      submit.disabled = false;
    }
  });
}

const studyAreas = new Map([
  ['learn', {
    title: 'Learn',
    description: 'Practise concepts and diagrams with flashcards.',
    tools: [
      ['#flashcards', 'Vocabulary flashcards', 'Recall definitions from Micro, Macro and Global economics.'],
      ['#diagram-flashcards', 'Diagram flashcards', 'Identify diagrams from your economics reference PDF.']
    ]
  }],
  ['explore', {
    title: 'Explore',
    description: 'Connect theory to the world.',
    tools: [
      ['#genie', 'RWE Genie', 'Find real-world examples linked to economic ideas.'],
      ['#ia-buddy', 'IA Buddy', 'Find and evaluate news articles for your commentary.']
    ]
  }],
  ['practice', {
    title: 'Practice',
    description: 'Apply what you know.',
    tools: [
      ['#diagrams', 'Diagram practice', 'Draw on screen and compare your work with a model.'],
      ['#diagram-checker', 'Diagram checker', 'Upload a drawing and compare it with the model checklist.'],
      ['#writing', 'Exam writing', 'Build an explanation one step at a time.'],
      ['#evaluation', 'Evaluation', 'Weigh trade-offs and make a judgement.'],
      ['#exemplars', 'Marked work', 'Read examiner feedback and see where marks were earned.'],
      ['#papers', 'Practice paper generator', 'Build an original practice paper for SL or HL.'],
      ['#past-papers', 'Past-paper index', 'Find exam question references by topic and skill.'],
      ['#peers', 'Peer assessment', 'Review a classmate’s work or read feedback on your own.']
    ]
  }],
  ['play', {
    title: 'Play',
    description: 'Try an economics game.',
    tools: [
      ['#econostan', 'Econostan', 'Guide a fictional country through 10 years of development policies, advice and events.'],
      ['#policy-dojo', 'Policy Dojo', 'Recommend a policy and defend it with case evidence in an AI debate.'],
      ['https://be-the-banker-test.racingrobin20.chatgpt.site/', 'Be the Banker', 'Open the banking simulation.']
    ]
  }]
]);

function studyDashboard() {
  app.innerHTML = `
    <section class="library-study-home" aria-labelledby="study-home-title">
      <div class="library-home-lead">
        <span class="library-kicker">STUDY / 01</span>
        <h1 id="study-home-title">Choose a direction.</h1>
        <p>Find the right place to learn, practise and apply economics.</p>
      </div>
      <nav class="study-areas" aria-label="Student study menu" tabindex="-1">
        ${[...studyAreas].map(([page, area], index) => `
          <a class="study-area study-area-${page}" href="#${page}">
            <span class="study-area-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
            <span class="study-area-copy"><strong>${area.title}</strong><small>${area.description}</small></span>
            <span class="study-area-arrow" aria-hidden="true">→</span>
          </a>`).join('')}
      </nav>
    </section>`;
}

function studyAreaPage(area) {
  const current = [...studyAreas].find(([, item]) => item === area)?.[0];
  app.innerHTML = `
    <section class="study-hub study-area-page library-area-shell" aria-labelledby="study-area-title">
      <aside class="library-side" aria-label="Study section index">
        <span class="library-kicker">STUDY</span>
        <nav class="library-side-nav" aria-label="Study sections">
          <a href="#study">Study home</a>
          ${[...studyAreas].map(([page, item]) => `<a href="#${page}"${page === current ? ' aria-current="page"' : ''}>${item.title}</a>`).join('')}
        </nav>
      </aside>
      <div class="library-area-main">
        <a class="entry-link" href="#study">← Study home</a>
        <h1 id="study-area-title">${area.title}</h1>
        <p>${area.description}</p>
        <div class="cards study-tool-grid">${area.tools.map(([url, title, description], index) => `
          <a class="card library-tool" href="${url}"${url.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>
            <span class="library-tool-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
            <span class="library-tool-copy"><h2>${title}</h2><p>${description}</p></span>
            <span class="arrow" aria-hidden="true">→</span>
          </a>`).join('')}
        </div>
      </div>
    </section>`;
}

function prefillStudentForm(dialog, fields) {
  if (!studentSession) return;
  for (const [field, selector] of Object.entries(fields)) {
    const input = dialog.querySelector(selector);
    if (input) input.value = studentSession[field];
  }
}

const sessionLabel = document.querySelector('#session-label');
const entryLink = document.querySelector('.entry-link');
function endStudentSession() {
  studentSession = null;
  sessionLabel.textContent = '';
  entryLink.textContent = 'Choose login';
}

const toolMenu = document.querySelector('.tool-menu');
const studyNav = document.querySelector('.study-navigation');
toolMenu.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toolMenu.open) {
    toolMenu.open = false;
    toolMenu.querySelector('summary').focus();
  }
});
document.addEventListener('click', event => {
  if (!toolMenu.open) return;
  if (!toolMenu.contains(event.target)) toolMenu.open = false;
  else if (event.target.closest('a')) {
    toolMenu.open = false;
    toolMenu.querySelector('summary').focus({ preventScroll: true });
  }
});

const routeStudyTool = route;
route = function () {
  const screen = location.hash.slice(1);
  const knownTool = [...nav.querySelectorAll('a')].some(link => link.hash === location.hash) || [...studyAreas.values()].some(group => group.tools.some(([url]) => url === location.hash));
  const area = studyAreas.get(screen);
  const page = knownTool || area || ['study', 'student', 'econostan'].includes(screen) ? screen : 'home';
  const currentArea = [...studyAreas].find(([, group]) => group.tools.some(([url]) => url === '#' + page));
  for (const link of studyNav.querySelectorAll('a')) {
    if (link.hash === '#' + (currentArea?.[0] || page)) {
      link.setAttribute('aria-current', currentArea ? 'true' : 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
  toolMenu.open = false;
  studentLoginRequest?.abort();
  studentLoginRequest = null;
  if (['home', 'teacher', 'student'].includes(page)) endStudentSession();
  document.body.dataset.screen = 'study';

  if (!area && !['home', 'student', 'study', 'ia-buddy', 'econostan'].includes(page)) {
    routeStudyTool();
    return;
  }

  if (flashSketch) {
    flashSketch.destroy();
    flashSketch = null;
  }
  stopDiagramReview();
  if (page === 'home' || page === 'student') {
    teacherKey = '';
    teacherAuthenticated = false;
  }
  inboxAbort?.abort();
  for (const link of nav.querySelectorAll('a')) {
    link.classList.toggle('active', link.hash === '#' + page);
  }

  if (page === 'home') {
    document.body.dataset.screen = 'landing';
    accessLanding();
  } else if (page === 'student') {
    document.body.dataset.screen = 'sign-in';
    studentLogin();
  } else if (page === 'ia-buddy') {
    iaBuddyPage();
  } else if (page === 'econostan') {
    econostanPage();
  } else {
    document.body.dataset.screen = area ? 'study-hub' : 'study-menu';
    if (area) studyAreaPage(area);
    else studyDashboard();
  }
  window.scrollTo(0, 0);
  if (screen) {
    const focusTarget = app.querySelector('h1, .study-areas');
    focusTarget?.setAttribute('tabindex', '-1');
    focusTarget?.focus({ preventScroll: true });
  }
};
route();
