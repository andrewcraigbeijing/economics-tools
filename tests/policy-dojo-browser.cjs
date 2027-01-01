const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const sent = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/functions/v1/policy-dojo/health', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ready":true,"archiveReady":true}' }));
  await page.route('**/functions/v1/policy-dojo/cases?*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({cases:[{id:'saved-1',createdAt:'2026-12-30T00:00:00Z',case:{title:'Saved city',unit:'Macro',units:['Macro'],context:'Saved case context.',evidence:['Growth 2%.','Inflation 4%.','Unemployment 8%.'],question:'Using the information provided, recommend a policy to increase growth.'}}],hasMore:false}) }));
  await page.route('**/functions/v1/policy-dojo', route => {
    const body = JSON.parse(route.request().postData());
    sent.push(body);
    const result = body.action === 'generate'
      ? { id:'new-1', case:{title:'New city',unit:'Micro',units:body.units,kind:'generated',paragraphs:['First paragraph.','Second paragraph.','Third paragraph.','Fourth paragraph.'],context:'First paragraph. Second paragraph. Third paragraph. Fourth paragraph.',tables:[{title:'Table A',columns:['Year','Value'],rows:[['1','2'],['2','3']]},{title:'Table B',columns:['Year','Value'],rows:[['1','4'],['2','5']]}],diagram:{type:'bar',title:'Output',unit:'units',labels:['A','B'],values:[3,4]},question:'Using the information provided and your knowledge of economics, recommend a policy to improve outcomes.',evidence:['Rents rose 20%.','Vacancies fell to 1%.','Wages rose 3%.','A fourth fact.']} }
      : body.action === 'summary'
      ? {summary:{opening:'Introduce protected lanes.',reasons:['Safety fact.','Traffic fact.','Budget fact.'],limitation:'Budget is limited.',judgement:'The safety gains justify a trial.'}}
      : { accepted: !body.message.includes('unsupported'), reply: body.message.includes('unsupported') ? 'Oh, really? Where is your case evidence? Revise it.' : 'Fine. You used case evidence.' };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(result) });
  });
  await page.goto((process.env.ECON_TEST_URL || 'http://127.0.0.1:3000') + '/#play');
  if (await page.locator('.study-tool-grid a[href="#policy-dojo"]').count() !== 1) throw Error('Policy Dojo missing from Play');
  await page.locator('.study-tool-grid a[href="#policy-dojo"]').click();
  await page.locator('#dojo-archive-select option[value="archive:0"]').waitFor({state:'attached'});
  if (await page.locator('#dojo-case-select option[value^="built:"]').count() !== 38) throw Error('Thirty teacher cases and eight adapted past papers are not the only listed practice cases');
  if (await page.locator('#dojo-case-select').innerText().then(text => text.includes('Bicycle access in Bellmere'))) throw Error('Old generic practice cases are still listed');
  if (await page.locator('.dojo-case .dojo-table-wrap').count() !== 2) throw Error('Teacher data tables missing');
  await page.locator('#dojo-case-select').selectOption('built:10');
  if (await page.locator('.dojo-source-figure img').count() !== 1) throw Error('Teacher figure missing');
  if (!await page.locator('.dojo-question').innerText().then(text => text.includes('(other than a tax on single-use packaging)'))) throw Error('Policy restriction missing');
  await page.locator('#dojo-case-select').selectOption('built:30');
  if (await page.locator('.dojo-case h2').innerText() !== 'US current-account deficit') throw Error('Adapted past papers missing');
  await page.locator('#dojo-case-select').selectOption('built:0');
  await page.locator('#dojo-code').fill('class123456');
  await page.locator('#dojo-policy').fill('Build protected cycling lanes across the city.');
  await page.locator('#dojo-start').click();
  await page.locator('#dojo-message').fill('Protected lanes address the safety concern cited by 58% of potential cyclists.');
  await page.locator('#dojo-send').click();
  await page.getByText('Reason 2 of 3', { exact: false }).waitFor();
  await page.locator('#dojo-message').fill('A second unsupported point without any case fact.');
  await page.locator('#dojo-send').click();
  await page.getByText('Revise this argument and try again.').waitFor();
  for (let stage=2;stage<=4;stage++) {
    await page.locator('#dojo-message').fill(`Evidence for stage ${stage}: car trips rose 18%, so the policy can help; the budget may constrain it.`);
    await page.locator('#dojo-send').click();
  }
  await page.getByText('Dojo Coach’s summary').waitFor();
  if (!sent.some(item=>item.action==='summary')) throw Error('Summary request missing');
  await page.locator('[data-dojo-unit="Macro"]').click();
  await page.locator('#dojo-generate').click();
  await page.getByText('New case saved to the shared archive.', { exact: false }).waitFor();
  if (await page.locator('.dojo-case h2').innerText() !== 'New city') throw Error('Generated case not displayed');
  if (!sent.some(item=>item.action==='generate'&&item.units.join(',')==='Micro,Macro')) throw Error('Mixed-unit generation missing');
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error('Mobile overflow');
  if (errors.length) throw Error(errors.join('\n'));
  await browser.close();
  console.log('PASS: shared archive, past papers, staged revisions, coach summary, mixed-unit case, mobile layout.');
})().catch(error => { console.error(error); process.exit(1); });
