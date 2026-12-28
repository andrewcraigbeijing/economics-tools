const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/\/rwe-config\.js(?:\?|$)/, route => route.fulfill({ contentType: 'application/javascript', body: 'window.RWE_CONFIG={};' }));
    const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
    await page.goto(base + '/#play');
    await page.locator('.study-tool-grid a[href="#econostan"]').click();
    await page.getByRole('heading', { name: 'Econostan', exact: true }).waitFor();
    if (!await page.locator('#econ-start').isDisabled()) throw Error('The game must require two objectives.');
    await page.locator('[name="econ-objective"][value="poverty"]').check();
    await page.locator('[name="econ-objective"][value="institutions"]').check();
    await page.locator('#econ-start').click();
    await page.getByRole('heading', { name: 'Round 1 of 5' }).waitFor();
    await page.locator('[name="econ-policy"][value="roads"]').check();
    await page.locator('[name="econ-policy"][value="renewables"]').check();
    await page.getByText('2 of 2 policies · 10 units spent · 2 borrowed').waitFor();
    await page.locator('#econ-implement').click();
    await page.getByRole('heading', { name: 'Round 1 results' }).waitFor();
    await page.locator('.econ-trace summary').click();
    await page.getByText('Build rural roads', { exact: false }).last().waitFor();
    await page.locator('#econ-continue').click();
    await page.getByRole('heading', { name: 'Round 2 of 5' }).waitFor();
    await page.locator('[name="econ-policy"][value="roads"]').check();
    await page.locator('[name="econ-policy"][value="renewables"]').click();
    if (await page.locator('[name="econ-policy"][value="renewables"]').isChecked()) throw Error('Over-budget choice was accepted.');
    await page.getByText('These policies cost more than 9 units', { exact: false }).waitFor();
    await page.locator('[name="econ-policy"][value="transfers"]').check();
    await page.locator('#econ-implement').click();
    await page.getByRole('heading', { name: 'Round 2 results' }).waitFor();
    await page.goto(base + '/#play');
    await page.locator('.study-tool-grid a[href="#econostan"]').click();
    await page.getByRole('heading', { name: 'Round 2 results' }).waitFor();
    for (let round = 3; round <= 5; round++) {
      await page.locator('#econ-continue').click();
      await page.getByRole('heading', { name: `Round ${round} of 5` }).waitFor();
      await page.locator('[name="econ-policy"][value="transfers"]').check();
      await page.locator('[name="econ-policy"][value="audit"]').check();
      await page.locator('#econ-implement').click();
      await page.getByRole('heading', { name: `Round ${round} results` }).waitFor();
    }
    await page.locator('#econ-continue').click();
    await page.getByRole('heading', { name: 'Econostan: your results' }).waitFor();
    if (await page.locator('.econ-timeline li').count() !== 5) throw Error('The final report is missing policy rounds.');
    if (await page.locator('.econ-indicator').count() !== 9) throw Error('The SDG dashboard is incomplete.');
    await page.setViewportSize({ width: 390, height: 844 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('The mobile layout overflows horizontally.');
    await page.locator('#econ-restart').click();
    await page.getByRole('heading', { name: 'Econostan', exact: true }).waitFor();
    if (errors.length) throw Error(errors.join('; '));
    console.log('PASS: Play entry, objectives, borrowing, fiscal limit, five rounds, navigation, SDG report, restart, and mobile layout.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
