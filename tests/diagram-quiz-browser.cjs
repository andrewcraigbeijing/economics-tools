const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
  let requestBody = null;
  await page.route('**/functions/v1/diagram-check/health', route => route.fulfill({ json: { ready: true }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.route('**/functions/v1/diagram-check', route => {
    requestBody = route.request().postDataJSON();
    return route.fulfill({ json: { readability: 'clear', summary: 'A market diagram is visible.', observed: {}, strengths: ['Axes are readable.'], issues: [], nextSteps: ['Check your curve labels.'] }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto(base + '/#diagram-quiz');
  const canvas = page.locator('#quiz-pad canvas'); await canvas.waitFor();
  await page.getByText('Ready to draw. Changes save on this device.').waitFor();
  await page.locator('#quiz-unit').selectOption('2');
  await page.locator('#quiz-task').fill('Show a price ceiling below equilibrium and the resulting shortage.');
  await page.locator('#quiz-class').fill('class123456');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 85, Math.max(100, box.y + 180)); await page.mouse.down(); await page.mouse.move(box.x + 120, Math.max(160, box.y + 240)); await page.mouse.up();
  await page.locator('#quiz-send').click();
  await page.getByRole('heading', { name: 'Diagram feedback' }).waitFor();
  if (!requestBody || !requestBody.context.includes('price ceiling') || requestBody.diagramId !== 'other' || !requestBody.image.data) throw Error('AI did not receive the written task and drawing');
  if (errors.length) throw Error(errors.join('\n'));
  await browser.close(); console.log('PASS: Diagram Quiz sends the student drawing and custom task for AI review.');
})().catch(error => { console.error(error); process.exit(1); });
