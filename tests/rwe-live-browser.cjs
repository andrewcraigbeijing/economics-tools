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
    await page.route('**/functions/v1/rwe/health', route => route.fulfill({ json: { ready: true } }));
    await page.route('**/functions/v1/rwe', route => {
      const query = route.request().postDataJSON().query;
      if (query !== 'interventionist supply side policy') throw Error('The student request was changed.');
      return route.fulfill({ json: resultMode === 'empty'
        ? { examples: [], limitations: 'No relevant examples were found.' }
        : { examples: [{
          title: 'A documented infrastructure policy', country: 'Japan', date: '2025',
          summary: 'The government funded a transport project.', fit: 'Infrastructure can expand productive capacity.',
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
    if (!await card.getByText('Why it may fit:', { exact: false }).count() ||
        !await card.getByText('Evaluation angle:', { exact: false }).count() ||
        await card.locator(`a[href="${source}"]`).count() !== 1 ||
        !await result.isVisible()) throw Error('Web results did not use the archive layout with a source.');
    resultMode = 'unlinked';
    await page.locator('#find-rwe').click();
    await result.getByText('No source link supplied.', { exact: false }).waitFor();
    if (await result.locator('a').count() !== 0 || !await result.getByText('Unverified AI suggestion', { exact: false }).count()) {
      throw Error('An unlinked example was not clearly marked as unverified.');
    }
    resultMode = 'empty';
    await page.locator('#find-rwe').click();
    await page.getByRole('heading', { name: 'No relevant examples found' }).waitFor();
    if (!await result.getByText('No relevant examples were found.').isVisible()) {
      throw Error('A zero-result search was blank.');
    }
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS: live RWE cards display linked and unlinked examples, clearly mark unverified cases, and show an explicit empty state.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
