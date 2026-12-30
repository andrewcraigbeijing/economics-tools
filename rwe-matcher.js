/* Deterministic matching for the curated textbook and archive examples. */
(function () {
  const stop = new Set('a an and are as at be can case could do economic economics effect effects example examples find for from give how i in international is it me my need of on or please policies policy real related show some that the their these this three to use using want what when where which with world would year'.split(' '));
  const aliases = new Map([
    ['uk', 'United Kingdom'], ['u.k.', 'United Kingdom'], ['usa', 'United States'],
    ['u.s.', 'United States'], ['south korea', 'South Korea'],
    ['ivory coast', "Cote d'Ivoire"], ['russia', 'Russian Federation'],
    ['egypt', 'Egypt, Arab Rep.'], ['iran', 'Iran, Islamic Rep.']
  ]);
  const synonyms = new Map([
    ['jobs', 'employment'], ['job', 'employment'], ['cpi', 'inflation'],
    ['prices', 'price'], ['emissions', 'pollution'], ['emission', 'pollution'],
    ['devaluation', 'depreciation'], ['devalued', 'depreciation'],
    ['gdp', 'growth'], ['investment', 'fdi']
  ]);
  const policyPattern = /\b(tax|taxes|tariff|tariffs|subsidy|subsidies|quota|quotas|price ceiling|price floor|minimum wage|carbon pricing|monetary policy|fiscal policy|interest rates?|public spending|government spending|regulation|regulate|trade protection|quantitative easing)\b/i;

  function words(value) {
    return new Set(String(value || '').toLowerCase().match(/[a-z]+/g) || []);
  }
  function sameCase(left, right) {
    const place = item => String(item.country || item.where || '').toLowerCase().trim();
    const title = item => new Set(String(item.title || '').toLowerCase()
      .replace(/sugary|sugar|soda|beverages?|drinks?/g, 'drink').replace(/taxation|taxes|levy/g, 'tax')
      .match(/[a-z0-9]+/g)?.filter(word => !['the','a','an','of','in','for','on','and','policy','example','case','introduction'].includes(word)) || []);
    const a = title(left), b = title(right);
    const shared = [...a].filter(word => b.has(word)).length;
    const leftPlace = place(left), rightPlace = place(right);
    const sharedPlace = leftPlace && rightPlace &&
      (leftPlace === rightPlace || leftPlace.includes(rightPlace) || rightPlace.includes(leftPlace));
    return sharedPlace &&
      ((shared === a.size && shared === b.size) ||
        (shared >= 3 && shared / Math.min(a.size, b.size) >= .75));
  }

  function countryIn(query, cases) {
    const us = query.match(/(?:^|[^a-zA-Z])((?:US|USA|U\.S\.|U\.S\.A\.))(?=$|[^a-zA-Z])/);
    if (us) return { country: 'United States', phrase: us[1] };
    const names = [...new Set(cases.map(item => item.country).filter(Boolean))];
    const candidates = [...aliases.keys(), ...names].sort((a, b) => b.length - a.length);
    const lower = query.toLowerCase();
    for (const name of candidates) {
      const escaped = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp('(^|[^a-z])' + escaped + '($|[^a-z])').test(lower)) {
        return { country: aliases.get(name) || name, phrase: name };
      }
    }
    return null;
  }

  function rankRweCases(query, cases, level) {
    const country = countryIn(query, cases);
    const years = [...new Set(query.match(/\b(?:19|20)\d{2}\b/g) || [])];
    const policy = policyPattern.test(query);
    let topicText = query.toLowerCase();
    if (country) topicText = topicText.replace(country.phrase.toLowerCase(), ' ');
    topicText = topicText.replace(/\b(?:19|20)\d{2}\b/g, ' ');
    const terms = [...new Set([...words(topicText)].filter(word => word.length > 2 && !stop.has(word))
      .map(word => synonyms.get(word) || word))];

    const matches = [];
    for (const item of cases) {
      if (level !== 'HL' && item.level === 'HL') continue;
      if (/^multiple countries\b/i.test(item.where || '') && !item.country) continue;
      if (country && !(item.country?.toLowerCase() === country.country.toLowerCase() ||
        item.countries?.some(name => name.toLowerCase() === country.country.toLowerCase()) ||
        item.where?.toLowerCase().includes(country.country.toLowerCase()))) continue;
      if (years.length && !years.some(year => String(item.year || '') === year ||
        item.years?.includes(year) || (!item.year && item.where?.includes(year)))) continue;

      const topicWords = words(item.topic);
      const titleWords = words(item.title);
      const tagWords = words((item.tags || []).join(' ') + ' ' + (item.search || ''));
      const detailWords = words((item.fact || '') + ' ' + (item.use || ''));
      const matched = [];
      let score = 0;
      for (const term of terms) {
        const weight = topicWords.has(term) ? 10 : titleWords.has(term) ? 7 :
          tagWords.has(term) ? 4 : detailWords.has(term) ? 1 : 0;
        if (weight) { score += weight; matched.push(term); }
      }
      if (terms.length && score < 4) continue;
      if (terms.length > 1 && matched.length < 2) continue;
      if (!terms.length && !country && !years.length) continue;
      if (!score) score = 1;
      if (query.trim().toLowerCase() === String(item.title || '').trim().toLowerCase()) score += 1000 + (item.reviewed ? 50 : 0);
      score += item.rank ? item.rank * 3 : 6;
      if (item.scopeCheck) score -= 3;
      if (policy && /\b(interest rates?|quantitative easing|asset purchases?|central bank)\b/i.test(
        (item.title || '') + ' ' + (item.fact || ''))) score += 5;
      matches.push({ case: item, score, matched });
    }
    matches.sort((a, b) => b.score - a.score || (b.case.year || 0) - (a.case.year || 0) ||
      a.case.title.localeCompare(b.case.title));

    // For broad searches, give students examples from different places when possible.
    const chosen = [];
    const usedCountries = new Set();
    for (const item of matches) {
      const place = item.case.country || item.case.where || item.case.id;
      if ((!country && usedCountries.has(place)) || chosen.some(other => sameCase(other.case, item.case))) continue;
      chosen.push(item);
      usedCountries.add(place);
      if (chosen.length === 3) break;
    }
    if (chosen.length < 3) for (const item of matches) {
      if (chosen.includes(item) || chosen.some(other => sameCase(other.case, item.case))) continue;
      chosen.push(item);
      if (chosen.length === 3) break;
    }
    return { matches: chosen, country: country?.country || '', years, policy };
  }

  window.rankRweCases = rankRweCases;
})();
