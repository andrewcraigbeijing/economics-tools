function showIaArticles(target, result) {
  const count = result.articles.length;
  const heading = count ? count + (count === 1 ? ' candidate article' : ' candidate articles') : 'No suitable articles found';
  target.innerHTML = `
    <div class="section-title"><h2>${heading}</h2></div>
    ${result.limitations ? `<p>${esc(result.limitations)}</p>` : ''}
    <div class="rwe-grid">${result.articles.map(article => {
      const link = citedLink(article.url);
      if (!link) return '';
      return `<article class="panel">
        <h3><a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(article.title)}</a></h3>
        <p>${esc(article.publisher)} · <time datetime="${esc(article.publishedOn)}">${esc(article.publishedOn)}</time></p>
        ${article.linkBasis === 'ai_suggestion' ? '<p class="saved">AI-suggested link · Open the original article to confirm it exists and check its publication date.</p>' : ''}
        <p><strong>Topic:</strong> ${esc(article.topic)}</p>
        ${article.market ? `<p><strong>Market or economy:</strong> ${esc(article.market)}</p>` : ''}
        ${article.unitConcept ? `<p><strong>Syllabus concept:</strong> ${esc(article.unitConcept)}</p>` : ''}
        <p><strong>Why it fits:</strong> ${esc(article.fit)}</p>
        <p><strong>Possible key concept:</strong> ${esc(article.keyConcept)}</p>
        <p><strong>Question to explore:</strong> ${esc(article.question)}</p>
      </article>`;
    }).join('')}</div>
    ${count ? '<p class="saved">Open each original article to confirm its date, publisher and suitability with your teacher. Check it against the other articles and key concepts in your portfolio.</p>' : ''}`;
}

function iaBuddyPage() {
  const connection = rweConnection();
  const url = connection?.native ? connection.url + '/ia' : '';
  const today = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Shanghai'
  }).formatToParts();
  const date = Object.fromEntries(today.map(({ type, value }) => [type, value]));

  app.innerHTML = intro('IA Buddy', 'Find recent economics news articles from established outlets for a possible IB Economics commentary.') + `
    <form id="ia-search-form" class="panel">
      <label for="ia-topic">Topic or policy</label>
      <input id="ia-topic" name="query" required minlength="8" maxlength="400" placeholder="e.g. A recent city congestion charge">
      <div class="paper-options">
        <div>
          <label for="ia-unit">Syllabus unit</label>
          <select id="ia-unit" name="unit">
            <option value="microeconomics">Microeconomics</option>
            <option value="macroeconomics">Macroeconomics</option>
            <option value="global economy">Global economy</option>
          </select>
        </div>
        <div>
          <label for="ia-writing-date">Commentary writing date</label>
          <input id="ia-writing-date" name="writingDate" type="date" required value="${date.year}-${date.month}-${date.day}">
        </div>
      </div>
      <p class="saved">Search covers the year leading up to your writing date and looks across established news outlets. DeepSeek receives the topic, unit and date range. Leave out personal information. Check every suggested article and its date yourself.</p>
      <label for="ia-teacher-key">Teacher login key</label>
      <input id="ia-teacher-key" type="password" autocomplete="off" maxlength="256" required>
      <div class="controls">
        <button type="submit" disabled>Find articles</button>
        <span class="saved">Teacher trial · Daily search allowance shared with RWE Genie</span>
      </div>
      <p id="ia-status" role="status">${url ? 'Checking search availability…' : 'Live search is unavailable.'}</p>
    </form>
    <section id="ia-results" aria-live="polite"></section>`;

  const form = app.querySelector('#ia-search-form');
  const status = form.querySelector('#ia-status');
  const button = form.querySelector('button');
  const target = app.querySelector('#ia-results');
  let pending = null;
  if (url) liveSearchReady(url).then(ready => {
    if (!form.isConnected) return;
    status.textContent = ready ? '' : 'Live search is unavailable. Try again later.';
    button.disabled = !ready;
  });

  form.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled || pending) return;
    const payload = Object.fromEntries(new FormData(form));
    payload.query = payload.query.trim();
    const keyInput = form.querySelector('#ia-teacher-key');
    const key = keyInput.value.trim();
    if (!key || payload.query.length < 8) {
      status.textContent = 'Enter a topic of at least 8 characters and your teacher login key.';
      return;
    }

    const controller = new AbortController();
    pending = controller;
    button.disabled = true;
    target.replaceChildren();
    status.textContent = 'Searching established news outlets for up to three articles…';
    try {
      const result = await requestLiveSearch({ ...connection, url }, payload, key, controller.signal);
      if (!Array.isArray(result?.articles) || result.articles.length > 3) {
        throw new Error('The search returned an invalid article list.');
      }
      if (!form.isConnected) return;
      status.textContent = '';
      showIaArticles(target, result);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      if (form.isConnected) status.textContent = error.name === 'TimeoutError'
        ? 'The search timed out. Try a more specific topic.' : error.message;
    } finally {
      pending = null;
      button.disabled = false;
    }
  };
  window.addEventListener('hashchange', () => pending?.abort(), { once: true });
}

nav.querySelector('a[href="#genie"]').insertAdjacentHTML('afterend', '<a href="#ia-buddy">▤ <span>IA Buddy</span></a>');
