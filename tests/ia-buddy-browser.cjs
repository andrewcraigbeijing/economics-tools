const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
    let empty = false;
    await page.route('**/functions/v1/rwe/ia/health', route => route.fulfill({ json: { ready: true } }));
    await page.route('**/functions/v1/rwe/ia', route => {
      const request = route.request().postDataJSON();
      if (request.query !== 'interventionist supply side policy' || request.unit !== 'macroeconomics') {
        throw Error('IA Buddy did not send the selected topic and unit.');
      }
      return route.fulfill({ json: empty
        ? { articles: [], limitations: 'No matching article links were found.' }
        : { articles: [{
          url: 'https://www.reuters.com/world/europe/a-policy-change-2026-04-01/',
          title: 'Government announces policy change', publisher: 'Reuters', publishedOn: '2026-04-01',
          topic: 'Supply-side policy', unitConcept: 'Interventionist supply-side policy', market: 'National economy', fit: 'The policy could affect productive capacity.',
          keyConcept: 'Intervention', question: 'How might the policy affect potential output?',
          linkBasis: 'ai_suggestion'
        }], limitations: 'Open the original article to confirm its date.' } });
    });
    await page.goto(base + '/#ia-buddy');
    const form = page.locator('#ia-search-form');
    await form.locator('button[type="submit"]:not([disabled])').waitFor();
    await page.locator('#ia-topic').fill('interventionist supply side policy');
    await page.locator('#ia-unit').selectOption('macroeconomics');
    await page.locator('#ia-writing-date').fill('2026-12-11');
    await page.locator('#ia-teacher-key').fill('synthetic-teacher-key');
    await form.locator('button[type="submit"]').click();
    await page.getByRole('heading', { name: '1 candidate article' }).waitFor();
    const target = page.locator('#ia-results');
    if (!await target.getByText('AI-suggested link', { exact: false }).count() ||
        await target.locator('a[href^="https://www.reuters.com/"]').count() !== 1) {
      throw Error('Suggested news article or verification label is missing.');
    }
    empty = true;
    await form.locator('button[type="submit"]').click();
    await page.getByRole('heading', { name: 'No suitable articles found' }).waitFor();
    if (!await target.getByText('No matching article links were found.').isVisible()) {
      throw Error('Empty search response is not explained.');
    }
    if (errors.length) throw Error(errors.join('\n'));
    console.log('PASS: IA Buddy shows outlet article links, verification warning and explicit empty state.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
