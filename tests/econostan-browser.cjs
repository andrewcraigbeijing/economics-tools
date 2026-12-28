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
    if (!await page.locator('#econ-start').isDisabled()) throw Error('Manual target mode must require four SDGs.');
    if (await page.locator('[name="econ-objective"]').count() !== 17) throw Error('Target selector must include 17 SDGs.');
    for (const id of ['sdg1','sdg2','sdg3','sdg4']) await page.locator('[name="econ-objective"][value="' + id + '"]').check();
    await page.evaluate(() => { econostanUi.scenario.profile.seed = 2; });
    await page.locator('#econ-start').click();
    await page.getByRole('heading', { name: 'Year 1 of 10' }).waitFor();
    if (await page.locator('.econ-adviser').count() !== 3) throw Error('There must be three advisers.');
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('The three-adviser layout overflows horizontally.');
    if (await page.locator('.econ-tab').count() !== 4) throw Error('There must be four dashboard tabs.');
    if (!await page.getByText('Public debt / GDP').count()) throw Error('Debt-to-GDP is missing.');
    if (!await page.getByText('HDI proxy').count()) throw Error('HDI context is missing.');
    await page.locator('.econ-tab summary').first().click();
    if (await page.locator('.econ-sdg-card').count() !== 17) throw Error('Dashboard must include all 17 SDGs.');
    if (!await page.locator('.econ-sdg-card').first().getByText('Game index:', { exact: false }).count()) throw Error('SDG index is unlabeled.');
    if (await page.locator('.econ-advisers').getByText('good', { exact: true }).count()) throw Error('Advice quality is shown to the player.');
    const good = await page.evaluate(() => EconostanEngine.advice(econostanUi.game)[0].policyId);
    await page.locator('[name="econ-advice"][value="' + good + '"]').check();
    await page.locator('#econ-dismiss-adviser').click();
    await page.getByText('You dismissed useful advice.', { exact: false }).waitFor();
    if (!await page.locator('#econ-dismiss-adviser').isDisabled()) throw Error('Adviser decision allowed another dismissal.');
    await page.goto(base + '/#play');
    await page.locator('.study-tool-grid a[href="#econostan"]').click();
    await page.getByRole('heading', { name: 'Year 1 of 10' }).waitFor();
    await page.getByText('You dismissed useful advice.', { exact: false }).waitFor();
    if (!await page.locator('#econ-dismiss-adviser').isDisabled()) throw Error('Adviser decision was lost after navigation.');
    if (await page.locator('[name="econ-policy"]').count() !== 16) throw Error('Bonus should add money, not policies.');
    for (let year = 1; year <= 10; year++) {
      await page.getByRole('heading', { name: 'Year ' + year + ' of 10' }).waitFor();
      await page.locator('[name="econ-policy"][value="transfers"]').check();
      await page.locator('#econ-implement').click();
      await page.getByRole('heading', { name: 'Year ' + year + ' results' }).waitFor();
      if (year === 1) await page.getByText('Good advice dismissed', { exact: false }).waitFor();
      if (year === 2) await page.getByText('adviser bonus', { exact: false }).waitFor();
      await page.locator('#econ-continue').click();
      if (year === 1) {
        const bad = await page.evaluate(() => EconostanEngine.advice(econostanUi.game).find(a => a.quality === 'bad').policyId);
        await page.locator('[name="econ-advice"][value="' + bad + '"]').check();
        await page.locator('#econ-dismiss-adviser').click();
        await page.getByText('You dismissed bad advice.', { exact: false }).waitFor();
      }
      if (year === 2) {
        await page.locator('#econ-keep-advisers').click();
        await page.getByText('You kept all three advisers.', { exact: false }).waitFor();
      }
    }
    await page.getByRole('heading', { name: 'Econostan: your results' }).waitFor();
    if (await page.locator('.econ-timeline li').count() !== 10) throw Error('The final report needs 10 years.');
    await page.setViewportSize({ width: 390, height: 844 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile layout overflows horizontally.');
    await page.locator('#econ-restart').click();
    for (const [mode, count] of [['random',4],['all',17],['macro',4]]) {
      await page.locator('[name="econ-mode"][value="' + mode + '"]').check();
      await page.locator('#econ-start').click();
      await page.getByRole('heading', { name: 'Year 1 of 10' }).waitFor();
      if (await page.locator('.econ-target').count() !== count) throw Error('Wrong targets for ' + mode);
      await page.reload();
      await page.getByRole('heading', { name: 'Econostan', exact: true }).waitFor();
    }
    if (errors.length) throw Error(errors.join('; '));
    console.log('PASS: three advisers, good and bad dismissals, keep all, indices, measures, 10 years and mobile layout.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
