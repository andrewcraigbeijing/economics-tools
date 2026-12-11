const archiveGenie = genie;

function rweConnection() {
  const config = window.RWE_CONFIG || {};
  const cloud = config.supabase;
  try {
    const url = new URL(cloud?.rweEnabled ? cloud.url + '/functions/v1/rwe' : config.apiUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    if (cloud?.rweEnabled && url.pathname === '/functions/v1/rwe') {
      return { url: url.href, publishableKey: cloud.publishableKey, native: true };
    }
    if (url.pathname === '/api/rwe') return { url: url.href, native: false };
  } catch {
    return null;
  }
  return null;
}

function citedLink(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function showRweResults(target, result, level) {
  const count = result.examples.length;
  target.innerHTML = `
    <div class="section-title"><h2>${count === 3 ? 'Three web-sourced examples' : count + ' supported examples'}</h2></div>
    <p>${esc(result.limitations || 'Read the cited sources to check the facts and their relevance.')}</p>
    <div class="rwe-grid">${result.examples.map((example, index) => `
      <article class="panel">
        <span class="tag">${index + 1} · DeepSeek + web search · ${level}</span>
        <h3>${esc(example.title)}</h3>
        <strong class="saved">${esc(example.country)} · ${esc(example.date)}</strong>
        <p>${esc(example.summary)}</p>
        <p><strong>Why it fits:</strong> ${esc(example.fit)}</p>
        <p><strong>IB theory:</strong> ${esc(example.theory)}</p>
        <p><strong>Diagram:</strong> ${esc(example.diagram)}</p>
        <p><strong>Evaluation:</strong> ${esc(example.evaluation)}</p>
        <div class="web-citations"><strong>Sources</strong><ul>${(example.sources || []).map(source => {
          const url = citedLink(source.url);
          return url ? `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(source.title || new URL(url).hostname)}</a></li>` : '';
        }).join('')}</ul></div>
      </article>`).join('')}</div>
    <p class="saved">${esc(result.citationNote || 'Check AI-generated guidance against the original sources.')}</p>`;
}

genie = function () {
  archiveGenie();
  const connection = rweConnection();
  const input = app.querySelector('#rwe-request');
  const panel = input.closest('.panel');
  const button = panel.querySelector('#find-rwe');
  const archiveFind = button.onclick;
  const target = document.querySelector('#rwe-results');
  let pending = null;
  panel.insertAdjacentHTML('afterbegin', `
    <label for="rwe-mode">Example source</label>
    <select id="rwe-mode">
      <option value="archive">Reference collection</option>
      <option value="web" disabled>DeepSeek + web search${connection?.native ? ' · Teacher trial' : ''}</option>
    </select>
    <p class="saved" id="rwe-mode-note" role="status"></p>
    <div id="rwe-trial-access" hidden>
      <label for="rwe-teacher-key">Teacher login key</label>
      <input id="rwe-teacher-key" type="password" autocomplete="off" maxlength="256">
    </div>`);
  const mode = panel.querySelector('#rwe-mode');
  const note = panel.querySelector('#rwe-mode-note');
  const trialAccess = panel.querySelector('#rwe-trial-access');
  const teacherKeyInput = panel.querySelector('#rwe-teacher-key');

  function selectMode() {
    pending?.abort();
    pending = null;
    const live = mode.value === 'web';
    trialAccess.hidden = !live || !connection?.native;
    if (!live) teacherKeyInput.value = '';
    button.disabled = false;
    button.textContent = live ? 'Search the web with AI ✧' : 'Find my three examples ✧';
    target.innerHTML = '';
    note.textContent = live
      ? (connection.native
        ? 'Live search is open to teachers during the trial and has a shared daily limit. DeepSeek receives your question and course level. Leave out personal information and read the cited sources.'
        : 'Your question goes to Tavily for search and to DeepSeek for analysis. Leave out personal information and read the cited sources.')
      : 'Search historical cases from the reference collection.';
  }

  async function search() {
    if (mode.value === 'archive') return archiveFind();
    if (pending) return;
    const query = input.value.trim();
    if (query.length < 8 || query.length > 400) {
      target.textContent = 'Describe what you need in 8–400 characters.';
      return;
    }
    const headers = { 'Content-Type': 'application/json' };
    if (connection.native) {
      const key = teacherKeyInput.value.trim();
      if (!key) {
        target.textContent = 'Enter your teacher login key to use live search.';
        teacherKeyInput.focus();
        return;
      }
      headers.Authorization = 'Bearer ' + key;
    }
    if (connection.publishableKey) headers.apikey = connection.publishableKey;

    const level = courseLevel();
    save('rwe-request', query);
    const controller = new AbortController();
    pending = controller;
    button.disabled = true;
    button.textContent = 'Searching and checking sources…';
    target.textContent = 'Looking for up to three examples with sources.';
    try {
      const response = await fetch(connection.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, level }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(100000)]),
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'The search could not complete.');
      if (!Array.isArray(result?.examples) || result.examples.length > 3 || typeof result.limitations !== 'string') {
        throw new Error('The search returned an invalid answer.');
      }
      if (pending !== controller || !target.isConnected) return;
      showRweResults(target, result, level);
    } catch (error) {
      if (pending !== controller || !target.isConnected) return;
      target.textContent = error.name === 'TimeoutError' ? 'The search timed out. Try a narrower request.' : error.message;
    } finally {
      if (pending === controller) {
        pending = null;
        button.disabled = false;
        button.textContent = 'Search the web with AI ✧';
      }
    }
  }

  mode.onchange = () => {
    selectMode();
    save('rwe-mode', mode.value);
  };
  button.onclick = search;
  panel.querySelectorAll('.rwe-suggestion').forEach(suggestion => {
    suggestion.onclick = () => {
      input.value = suggestion.textContent;
      search();
    };
  });

  function enableLiveSearch() {
    if (!panel.isConnected) return;
    mode.options[1].disabled = false;
    if (get('rwe-mode') === 'web') mode.value = 'web';
    if (mode.value === 'web') selectMode();
    else note.textContent = 'Choose live search for examples beyond the reference collection.';
  }

  selectMode();
  if (connection?.native) {
    note.textContent = 'Checking live search availability…';
    // This public check needs no credentials or custom headers.
    fetch(connection.url + '/health', { signal: AbortSignal.timeout(8000), credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async response => response.ok && (await response.json()).ready === true)
      .catch(() => false)
      .then(ready => {
        if (!panel.isConnected) return;
        if (ready) enableLiveSearch();
        else note.textContent = 'Live search is unavailable. You can still search the reference collection.';
      });
  } else if (connection) {
    enableLiveSearch();
  }
  window.addEventListener('hashchange', () => pending?.abort(), { once: true });
};

if (location.hash === '#genie') route();
