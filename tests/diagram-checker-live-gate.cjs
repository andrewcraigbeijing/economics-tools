const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    const base = process.env.ECON_TEST_URL || 'http://127.0.0.1:3000';
    let ready = false;
    let posts = 0;
    let teacherPosts = 0;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/\/rwe-config\.js(?:\?|$)/, route => route.fulfill({
      contentType: 'application/javascript',
      body: "window.RWE_CONFIG={supabase:{url:'https://test.supabase.co',publishableKey:'public-test-key',diagramEnabled:true,submissionsEnabled:true}};"
    }));
    await page.route('https://test.supabase.co/functions/v1/diagram-check/health', route => route.fulfill({ json: { ready } }));
    await page.route('https://test.supabase.co/functions/v1/submissions', route => {
      if (route.request().headers().authorization !== 'Bearer synthetic-teacher-key') throw Error('Teacher sign-in key missing.');
      return route.fulfill({ json: { submissions: [], teacher: { id: 'teacher', name: 'Teacher' }, teachers: [{ id: 'teacher', name: 'Teacher' }] } });
    });
    await page.route('https://test.supabase.co/functions/v1/diagram-check', route => {
      posts++;
      const request = route.request();
      const headers = request.headers();
      if (headers.authorization === 'Bearer invalid-teacher-key') {
        if (headers['x-class-code']) throw Error('Teacher requests must not send a class code.');
        return route.fulfill({ status: 403, json: { error: 'Teacher login was not accepted.' } });
      }
      if (!(headers['x-class-code'] === 'synthetic-class-code' || headers.authorization === 'Bearer synthetic-teacher-key') || headers.apikey !== 'public-test-key') {
        throw Error('The backend did not receive valid class or teacher access and the public key.');
      }
      if (headers.authorization) {
        teacherPosts++;
        if (headers['x-class-code']) throw Error('Teacher requests must not send a class code.');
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
    await page.locator('#checker-task').fill('Show a subsidy that shifts supply outward.');
    await page.locator('#checker-submit-teacher').click();
    await page.locator('#checker-teacher-key').fill('invalid-teacher-key');
    await page.locator('#checker-teacher-form button[type="submit"]').click();
    await page.getByText('Teacher key was not accepted.', { exact: false }).waitFor();
    await page.locator('#checker-submit-teacher').click();
    await page.locator('#checker-teacher-key').fill('synthetic-teacher-key');
    await page.locator('#checker-teacher-form button[type="submit"]').click();
    await page.getByRole('heading', { name: 'Diagram feedback' }).waitFor();
    await page.locator('#checker-task').fill('Show a price ceiling below equilibrium.');
    await page.locator('#checker-submit-teacher').click();
    await page.getByRole('heading', { name: 'Diagram feedback' }).waitFor();
    if (await page.locator('#checker-teacher-key').count()) throw Error('Teacher key was requested again in the same tab.');
    await page.goto(base + '/#teacher');
    await page.getByText('Signed in as Teacher', { exact: false }).waitFor();
    await page.getByRole('link', { name: 'Explore Econ Studio' }).click();
    await page.locator('.study-areas a[href="#practice"]').click();
    await page.locator('.study-tool-grid a[href="#diagram-checker"]').click();
    if (await page.locator('#checker-class-code').count()) throw Error('Signed-in teacher was still asked for a class code.');
    await photo();
    await page.locator('#checker-task').fill('Show how a tax shifts the supply curve.');
    await page.locator('#checker-submit').click();
    await page.getByRole('heading', { name: 'Diagram feedback' }).waitFor();
    await page.goto(base + '/#teacher');
    await page.locator('#teacher-logout').click();
    await page.goto(base + '/#diagram-checker');
    if (!await page.locator('#checker-class-code').count()) throw Error('Signed-out teacher was not asked for a class code.');
    if (posts !== 5 || teacherPosts !== 3 || errors.length) throw Error(`Unexpected requests or page errors: ${posts}/${teacherPosts}; ${errors.join('; ')}`);
    console.log('PASS: class access, direct teacher access, key reuse, rejection, and signed-in teacher access work.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
