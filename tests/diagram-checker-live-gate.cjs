const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
    let ready = false;
    let posts = 0;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/\/rwe-config\.js(?:\?|$)/, route => route.fulfill({
      contentType: 'application/javascript',
      body: "window.RWE_CONFIG={supabase:{url:'https://test.supabase.co',publishableKey:'public-test-key',diagramEnabled:true}};"
    }));
    await page.route('https://test.supabase.co/functions/v1/diagram-check/health', route => route.fulfill({ json: { ready } }));
    await page.route('https://test.supabase.co/functions/v1/diagram-check', route => {
      posts++;
      const request = route.request();
      if (request.headers()['x-class-code'] !== 'synthetic-class-code' || request.headers().apikey !== 'public-test-key') {
        throw Error('The backend did not receive the expected class code and public key.');
      }
      return route.fulfill({ json: {
        readability: 'unreadable', summary: 'Retake this photo.',
        observed: { axes: [], curves: [], shifts: [] }, strengths: [], issues: [],
        nextSteps: ['Retake the photo.'], limitations: 'The diagram is too faint.'
      } });
    });
    const photo = async () => {
      const data = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 200; canvas.height = 200;
        canvas.getContext('2d').fillRect(10, 10, 100, 100);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await page.locator('#checker-upload').setInputFiles({ name: 'diagram.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
      await page.getByText('Photo ready · 200 × 200. Nothing has been sent.', { exact: true }).waitFor();
    };
    await page.goto(base + '/#diagram-checker');
    await photo();
    await page.getByText('AI photo feedback is unavailable right now.', { exact: false }).waitFor();
    if (!await page.locator('#checker-submit').isDisabled() || posts) throw Error('Unavailable AI must not accept an image.');
    ready = true;
    await page.reload();
    await photo();
    await page.getByText('AI photo feedback is available for a class-code trial.', { exact: true }).waitFor();
    if (await page.locator('#checker-submit').isDisabled()) throw Error('Ready AI did not enable sending.');
    await page.locator('#checker-task').fill('Show how a tax shifts the supply curve.');
    await page.locator('#checker-class-code').fill('synthetic-class-code');
    await page.locator('#checker-submit').click();
    await page.getByRole('heading', { name: 'Diagram feedback' }).waitFor();
    if (posts !== 1 || errors.length) throw Error(`Unexpected requests or page errors: ${posts}; ${errors.join('; ')}`);
    console.log('PASS: unhealthy AI stays disabled; healthy AI sends only after consent with the class code.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
