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

async function liveSearchReady(url) {
  try {
    const response = await fetch(url + '/health', {
      signal: AbortSignal.timeout(8000), credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    return response.ok && (await response.json()).ready === true;
  } catch {
    return false;
  }
}

async function requestLiveSearch(connection, payload, key, signal) {
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key;
  if (connection.publishableKey) headers.apikey = connection.publishableKey;
  const response = await fetch(connection.url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.any([signal, AbortSignal.timeout(100000)]),
    credentials: 'omit',
    referrerPolicy: 'no-referrer'
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || 'The search could not complete.');
  return result;
}

function showRweResults(target, result, level) {
  const count = result.examples.length;
  target.innerHTML = `
    <div class="section-title"><h2>${count ? (count === 3 ? 'Three AI-suggested examples' : count + ' AI-suggested ' + (count === 1 ? 'example' : 'examples')) : 'No relevant examples found'}</h2></div>
    <p>${esc(result.limitations || 'Check each example against a reliable source before using it.')}</p>
    <div class="rwe-grid">${result.examples.map((example, index) => {
      const links = (Array.isArray(example.sources) ? example.sources : []).flatMap(source => {
        const url = citedLink(source.url);
        return url ? [`<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(source.title || new URL(url).hostname)}</a></li>`] : [];
      });
      const concepts = Array.isArray(example.concepts) && example.concepts.length
        ? example.concepts.map(item => `<li><strong>${esc(item.name)}:</strong> ${esc(item.connection)}</li>`).join('')
        : `<li>${esc(example.theory)}</li>`;
      const details = Array.isArray(example.keyDetails) && example.keyDetails.length ? example.keyDetails : [example.summary];
      const benefits = Array.isArray(example.benefits) ? example.benefits : [];
      const limits = Array.isArray(example.limitations) && example.limitations.length ? example.limitations : [example.evaluation];
      return `
      <article class="panel rwe-outline">
        <span class="tag">${index + 1} · ${links.length ? 'Web search' : 'Unverified AI suggestion'} · ${level}</span>
        <h3>${esc(example.title)}</h3><p class="rwe-byline"><strong>Event:</strong> ${esc(example.title)}<br><strong>Country:</strong> ${esc(example.country)}<br><strong>Date:</strong> ${esc(example.date)}</p>
        <h4>Rationale and context</h4><p>${esc(example.rationale || example.summary)}</p>
        <h4>Economic concepts and theories</h4><ul>${concepts}</ul>
        <h4>Key details</h4><ul>${details.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
        ${benefits.length ? `<h4>Benefits</h4><ul>${benefits.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>` : ''}
        <h4>Limitations</h4><ul>${limits.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
        <p><strong>Why it fits this topic:</strong> ${esc(example.fit)}</p>
        <details><summary>Suggested IB diagram</summary><p>${esc(example.diagram)}</p></details>
        ${links.length ? `<div class="web-citations"><strong>Source links</strong><ul>${links.join('')}</ul></div>` : '<p class="saved">No source link supplied. Check that this event and its details are accurate before using it.</p>'}
      </article>`;
    }).join('')}</div>
    ${count ? `<p class="saved">${esc(result.citationNote || 'Check AI-generated guidance against the original sources.')}</p>` : ''}`;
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
    panel.querySelectorAll('.rwe-archive-only').forEach(element => { element.hidden = live; });
    if (!live) teacherKeyInput.value = '';
    button.disabled = false;
    button.textContent = live ? 'Search the web with AI ✧' : 'Find my three examples ✧';
    target.innerHTML = '';
    note.textContent = live
      ? (connection.native
        ? 'Live search is open to teachers during the trial and has a shared daily limit. DeepSeek receives your question and course level. Leave out personal information. Verify suggestions, especially when no source link is supplied.'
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
    const key = connection.native ? teacherKeyInput.value.trim() : '';
    if (connection.native && !key) {
      target.textContent = 'Enter your teacher login key to use live search.';
      teacherKeyInput.focus();
      return;
    }

    const level = courseLevel();
    save('rwe-request', query);
    const controller = new AbortController();
    pending = controller;
    button.disabled = true;
    button.textContent = 'Searching for examples…';
    target.textContent = 'Looking for up to three relevant examples.';
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const result = await requestLiveSearch(connection, { query, level }, key, controller.signal);
      if (!Array.isArray(result?.examples) || result.examples.length > 3 || typeof result.limitations !== 'string') {
        throw new Error('The search returned an invalid answer.');
      }
      if (pending !== controller || !target.isConnected) return;
      showRweResults(target, result, level);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      if (pending !== controller || !target.isConnected) return;
      target.textContent = error.name === 'TimeoutError' ? 'The search timed out. Try a narrower request.' : error.message;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    liveSearchReady(connection.url).then(ready => {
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
