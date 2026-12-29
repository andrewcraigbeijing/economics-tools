const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const sent = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/functions/v1/policy-dojo/health', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ready":true}' }));
  await page.route('**/functions/v1/policy-dojo', route => {
    const body = JSON.parse(route.request().postData());
    sent.push(body);
    const result = body.action === 'generate'
      ? { case: { title: 'New city', unit: body.unit, context: 'Rents are rising.', question: 'Recommend a policy.', evidence: ['Rents rose 20%.', 'Vacancies fell to 1%.', 'Wages rose 3%.'] } }
      : { accepted: body.stage === 1, reply: body.stage === 1 ? 'Oh, really? At least you used the case fact. Give another reason.' : 'Too bad you have not provided text support.' };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(result) });
  });

  await page.goto((process.env.ECON_TEST_URL || 'http://127.0.0.1:3000') + '/#play');
  if (await page.locator('.study-tool-grid a[href="#policy-dojo"]').count() !== 1) throw Error('Policy Dojo missing from Play');
  await page.locator('.study-tool-grid a[href="#policy-dojo"]').click();
  await page.locator('#dojo-case-content').waitFor();
  await page.locator('#dojo-code').fill('class123456');
  await page.locator('#dojo-policy').fill('Build protected cycling lanes across the city.');
  await page.locator('#dojo-start').click();
  await page.locator('#dojo-message').fill('Protected lanes address the safety concern cited by 58% of potential cyclists.');
  await page.locator('#dojo-send').click();
  await page.getByText('Reason 2 of 3', { exact: false }).waitFor();
  if (sent[0].stage !== 1 || !sent[0].message.includes('58%')) throw Error('Debate argument missing');
  await page.locator('#dojo-message').fill('A second unsupported point without any case fact.');
  await page.locator('#dojo-send').click();
  await page.getByText('Strengthen your answer and try again.').waitFor();
  if (sent[1].stage !== 2) throw Error('Unsupported argument advanced the debate');
  await page.locator('#dojo-generate').click();
  await page.getByText('New case ready.', { exact: false }).waitFor();
  if (await page.locator('.dojo-case h2').innerText() !== 'New city') throw Error('Generated case not displayed');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile overflow');
  if (errors.length) throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: Play navigation, staged debate, unsupported argument retry, generated case, mobile layout.');
})().catch(error => { console.error(error); process.exit(1); });
