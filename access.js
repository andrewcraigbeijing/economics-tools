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
      <div class="access-options">${accessOptions.map(option => `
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

const studySections = [
  ['flashcards', 'Flashcards', 'Recall definitions and recognise or draw diagrams.'],
  ['diagrams', 'Diagram practice', 'Draw on screen and compare your work with a model.'],
  ['writing', 'Exam writing', 'Build an explanation one step at a time.'],
  ['evaluation', 'Evaluation', 'Practise weighing trade-offs and making a judgement.'],
  ['papers', 'Paper practice', 'Generate a practice paper or find past-paper references.'],
  ['sources', 'Reference shelf', 'Browse the sources behind the study materials.']
];

function studyDashboard() {
  app.innerHTML = intro(studentSession ? 'Your study space' : 'Explore Econ Studio',
    studentSession ? esc(studentSession.className) : 'Choose a way to practise.') +
    `<div class="cards study-dashboard">${studySections.map(([page, title, description]) => `
      <a class="card" href="#${page}">
        <h2>${title}</h2>
        <p>${description}</p>
        <span class="arrow" aria-hidden="true">→</span>
      </a>`).join('')}</div>`;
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

const routeStudyTool = route;
route = function () {
  const screen = location.hash.slice(1);
  const knownTool = [...nav.querySelectorAll('a')].some(link => link.hash === location.hash);
  const page = knownTool || screen === 'student' ? screen : 'home';
  studentLoginRequest?.abort();
  studentLoginRequest = null;
  if (['home', 'teacher', 'student'].includes(page)) endStudentSession();
  document.body.dataset.screen = 'study';

  if (!['home', 'student', 'study'].includes(page)) {
    routeStudyTool();
    return;
  }

  if (flashSketch) {
    flashSketch.destroy();
    flashSketch = null;
  }
  stopDiagramReview();
  teacherKey = '';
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
  } else {
    studyDashboard();
  }
  window.scrollTo(0, 0);
  if (screen) {
    const heading = app.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
};
route();
