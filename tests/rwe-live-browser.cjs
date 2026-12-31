const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
    const source = 'https://research.example.org/policy';
    let resultMode = 'linked';
    await page.route('**/functions/v1/rwe/health', route => route.fulfill({ json: { ready: true }, headers: { 'Access-Control-Allow-Origin': '*' } }));
    await page.route('**/functions/v1/rwe', route => {
      const query = route.request().postDataJSON().query;
      if (query !== 'interventionist supply side policy') throw Error('The student request was changed.');
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: resultMode === 'empty'
        ? { examples: [], limitations: 'No relevant examples were found.' }
        : { examples: [{
          title: 'A documented infrastructure policy', country: 'Japan', date: '2025',
          summary: 'The government funded a transport project.', fit: 'Infrastructure can expand productive capacity.',
          rationale: 'The government sought to reduce transport bottlenecks.',
          concepts: [{ name: 'Long-run aggregate supply', connection: 'Better transport may raise potential output.' }],
          keyDetails: ['The government funded a transport project.'], benefits: ['Potential output may rise.'],
          limitations: ['Benefits depend on project quality and timing.'],
          theory: 'Potential output may increase.', diagram: 'Shift LRAS right.',
          evaluation: 'Benefits depend on the quality and timing of investment.',
          sources: resultMode === 'linked' ? [{ title: 'Policy report', url: source }] : []
        }], limitations: resultMode === 'unlinked' ? '1 example has no verified source link.' : '', citationNote: 'Check the original source.' } });
    });
    await page.goto(base + '/#genie');
    await page.locator('#rwe-mode option[value="web"]:not([disabled])').waitFor({ state: 'attached' });
    await page.locator('#rwe-mode').selectOption('web');
    await page.locator('#rwe-teacher-key').fill('synthetic-teacher-key');
    await page.locator('#rwe-request').fill('interventionist supply side policy');
    await page.locator('#find-rwe').click();
    await page.getByRole('heading', { name: '1 AI-suggested example' }).waitFor();
    const result = page.locator('#rwe-results');
    const card = result.locator('.panel');
    if (!await card.getByText('Why it fits this topic:', { exact: false }).count() ||
        !await card.getByRole('heading', { name: 'Rationale and context' }).count() ||
        !await card.getByRole('heading', { name: 'Benefits' }).count() ||
        !await card.getByRole('heading', { name: 'Limitations' }).count() ||
        await card.locator(`a[href="${source}"]`).count() !== 1 ||
        !await result.isVisible()) throw Error('Web results did not use the archive layout with a source.');
    if (await page.locator('.rwe-suggestion').count() !== 0) throw Error('Topic suggestion buttons remain.');
    await page.route('**/functions/v1/rwe/archive?*', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { searches: [{
      id: 'saved-1', created_at: '2026-12-30T00:00:00Z', query: 'interventionist supply side policy', course_level: 'SL',
      examples: [{ title: 'A documented infrastructure policy', country: 'Japan', date: '2025', summary: 'A transport project.',
        fit: 'Infrastructure can expand productive capacity.', rationale: 'Reduce bottlenecks.',
        concepts: [{ name: 'Long-run aggregate supply', connection: 'Potential output.' }], keyDetails: ['Transport project.'],
        benefits: ['Potential output.'], limitations: ['Time lag.'], theory: 'LRAS rises.', diagram: 'LRAS shifts right.',
        evaluation: 'Time lag.', sources: [{ title: 'Policy report', url: source }] }], limitations: ''
    }], more: false } }));
    await page.locator('#rwe-mode').selectOption('history');
    await page.locator('#find-rwe').click();
    await page.getByRole('heading', { name: 'Previous searches' }).waitFor();
    if (await page.locator('#rwe-results a[href="' + source + '"]').count() !== 1) throw Error('Saved result link missing.');
    await page.locator('#rwe-mode').selectOption('web');
    await page.locator('#rwe-teacher-key').fill('synthetic-teacher-key');
    resultMode = 'empty';
    await page.locator('#find-rwe').click();
    await page.getByRole('heading', { name: 'No relevant examples found' }).waitFor();
    if (!await result.getByText('No relevant examples were found.').isVisible()) {
      throw Error('A zero-result search was blank.');
    }
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS: live RWE cards display links, shared history is searchable, and zero results are explicit.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
