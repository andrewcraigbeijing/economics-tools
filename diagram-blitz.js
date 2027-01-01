/* Timed recognition game. No AI service is involved. */
let blitzTimer = null;
function diagramBlitzPage() {
  clearInterval(blitzTimer);
  app.classList.add('blitz-page');
  app.innerHTML = intro('Diagram Blitz', 'Identify the diagram in 10 seconds. Choose Micro, Macro or Global, then pick one of three answers.') +
    `<section class="panel"><div class="flash-unit-buttons" role="group" aria-label="Choose a course unit"><button data-blitz-unit="2">Micro</button><button data-blitz-unit="3">Macro</button><button data-blitz-unit="4">Global</button></div><p id="blitz-score" class="saved"></p><div id="blitz-stage" aria-live="polite"></div></section>`;
  const stage = app.querySelector('#blitz-stage'), score = app.querySelector('#blitz-score');
  let unit = null, hits = 0, attempts = 0, last = null, locked = false, remainingCards = [];
  // The uploaded diagram review PDF supplies figure references; redrawings keep answer labels out of the timed question.
  const figures = { ppc: '1.1', demand: '2.12', tax: '4.11', externality: '5.3', ad: '13.2', supplyshock: '10.6', currency: '16.1a', tariff: '14.6', subsidy: '4.15', ceiling: '4.1', lorenz: '12.4', cycle: '8.3', quota: '14.8', jcurve: '17.3' };
  const topicCards = [...EconDiagramCards.decks.filter(card => !card.level || courseLevel() === 'HL'), ...window.ECON_BLITZ_EXTRA_CARDS, ...window.ECON_BLITZ_HUNDRED_CARDS].map(card => ({ ...card, reference: window.ECON_PDF_DIAGRAM_CARDS.find(item => item.figure === figures[card.id]) }));
  function pool() { return topicCards.filter(card => card.unit === unit); }
  function familyOf(card) { return card.family || ({ subsidy: 'm-supply-rise', 'blitz-supply-rise': 'm-supply-rise', 'blitz-depreciation-demand-fall': 'g-fx-demand-fall' }[card.id] || card.id); }
  function shuffle(items) { for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; } return items; }
  function next() {
    clearInterval(blitzTimer);
    const cards = pool(); if (cards.length < 3) { stage.textContent = 'This unit needs at least three diagrams.'; return; }
    if (!remainingCards.length) { remainingCards = shuffle(cards.map(card => card.id)); if (remainingCards.at(-1) === last) [remainingCards[0], remainingCards[remainingCards.length - 1]] = [remainingCards.at(-1), remainingCards[0]]; }
    const nextId = remainingCards.pop();
    const card = cards.find(item => item.id === nextId); last = card.id;
    const distractors = cards.filter(other => other.id !== card.id && other.title !== card.title && familyOf(other) !== familyOf(card));
    const seenTitles = new Set([card.title]), choices = [card];
    for (const other of shuffle(distractors)) { if (seenTitles.has(other.title)) continue; choices.push(other); seenTitles.add(other.title); if (choices.length === 3) break; }
    shuffle(choices);
    locked = false; let remaining = 10;
    stage.innerHTML = `<p><strong>Time: <span id="blitz-time">10</span>s</strong></p><div class="diagram-blitz-figure">${EconDiagramCards.svg(card, true)}</div><div class="diagram-blitz-options">${choices.map(option => `<button data-answer="${esc(option.id)}">${esc(option.title)}</button>`).join('')}</div><p id="blitz-result" role="status"></p><button id="blitz-next" class="secondary" hidden>Next diagram</button>`;
    stage.querySelectorAll('[data-answer]').forEach(button => button.onclick = () => finish(button.dataset.answer === card.id, card));
    stage.querySelector('#blitz-next').onclick = next;
    stage.scrollIntoView({ block: 'start' });
    blitzTimer = setInterval(() => { if (!stage.isConnected) { clearInterval(blitzTimer); return; } remaining--; stage.querySelector('#blitz-time').textContent = remaining; if (!remaining) finish(false, card, true); }, 1000);
  }
  function finish(correct, card, timedOut = false) {
    if (locked) return; locked = true; clearInterval(blitzTimer); attempts++; if (correct) hits++;
    stage.querySelectorAll('[data-answer]').forEach(button => { button.disabled = true; if (button.dataset.answer === card.id) button.classList.add('correct'); });
    stage.querySelector('#blitz-result').textContent = correct ? 'Correct!' : `${timedOut ? 'Time is up. ' : ''}This is ${card.title}. ${card.answer}${card.reference ? ` Reference PDF: figure ${card.reference.figure}.` : ''}`;
    stage.querySelector('#blitz-next').hidden = false; score.textContent = `${hits} correct out of ${attempts}`;
  }
  app.querySelectorAll('[data-blitz-unit]').forEach(button => button.onclick = () => { unit = Number(button.dataset.blitzUnit); hits = attempts = 0; last = null; remainingCards = []; score.textContent = '0 correct out of 0'; app.querySelectorAll('[data-blitz-unit]').forEach(choice => choice.setAttribute('aria-pressed', String(choice === button))); next(); });
}
const beforeDiagramBlitzRoute = route;
route = function() { if (location.hash === '#diagram-blitz') { diagramBlitzPage(); window.scrollTo(0, 0); } else { clearInterval(blitzTimer); app.classList.remove('blitz-page'); beforeDiagramBlitzRoute(); } };

if (location.hash === '#diagram-blitz') route();
