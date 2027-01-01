// Full CBT, download and public-page check in Chromium.
//   node test/dev-server.js &   then   NO_SANDBOX=1 node test/browser/cbt.js   (restart the server between runs)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), B = 'http://localhost:4173/', OUT = process.env.OUT || '/tmp/gov-cbt';
fs.mkdirSync(OUT, { recursive: true });
const AUTH = `;window.GOVAuth={async start(){const u=localStorage.u;return u?{localAccountId:u}:null},async signIn(){},async token(){return localStorage.u||null},async signOut(){delete localStorage.u}};`;
const api = async (m, p, b, u) => (await fetch(B + 'api/' + p, { method: m, body: b && JSON.stringify(b), headers: { 'content-type': 'application/json', ...(u ? { authorization: 'Bearer ' + u } : {}) } })).json();
let failed = 0, passed = 0; const ok = (name, cond, extra = '') => { cond ? passed++ : failed++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + extra)); };
const problems = [];
(async () => {
  const cls = (n, subs, stu) => ({ n, term: 'First Term', sess: '2026/27', subs, stu, parent: { 0: '08031234567', 1: '08039999999' }, sc: {}, st: 'Scoring', pub: 0 });
  const firstClass = cls('JSS 1', ['Mathematics', 'English Language'], ['Ada Obi', 'Bola Ade', 'Chidi Eze']);
  firstClass.timetable = { url: 'https://cdn.example/timetable.pdf', name: 'JSS 1 timetable.pdf', type: 'application/pdf' };
  const state = { u: { biz: 'UI School', sess: '2026/27', term: 'First Term', own: 'Daniel Oke', done: 1, sitePublished: 1, notices: 'School opens at 8:00 AM.' }, team: [], notifs: [], log: [], classes: [firstClass, cls('JSS 2', ['Basic Science'], ['Dayo Ola'])] };
  const report = cls('JSS 3', ['Mathematics'], ['Ada Obi']); Object.assign(report, { st: 'Approved', pub: 1, sc: { 0: { Mathematics: ['30', '40'] } } }); state.classes.push(report);
  ok('school seeded', (await api('PUT', 'state', { state }, 'owner')).version);
  const browser = await chromium.launch({ args: process.env.NO_SANDBOX ? ['--no-sandbox'] : [] });
  async function page(user, hash = '', { diditEnabled = false, publicDelay = 0, wait = 1200 } = {}) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true });
    await c.route('**/fonts.*/**', (r) => r.abort());
    await c.route('**/gov-config.js', (r) => r.fulfill({ body: `window.GOV_CONFIG=${JSON.stringify({ apiBase: '/api', diditEnabled })}`, contentType: 'text/javascript' }));
    await c.route('**/gov-frontend.js', (r) => r.fulfill({ body: fs.readFileSync(ROOT + '/frontend/app/gov-frontend.js', 'utf8') + AUTH, contentType: 'text/javascript' }));
    if (publicDelay) await c.route('**/api/public/school**', async (r) => { await new Promise((resolve) => setTimeout(resolve, publicDelay)); await r.continue(); });
    if (user) await c.addInitScript((u) => { localStorage.u = u; }, user);
    const p = await c.newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => problems.push('script error: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !p.expectErrors && !/Failed to load resource/.test(m.text())) problems.push('console: ' + m.text()); });
    p.on('response', (r) => { // The app probes for /landing/ with HEAD and falls back when it is not published, as on this test server.
      if (r.status() >= 400 && !p.expectErrors && !(r.request().method() === 'HEAD' && r.url().endsWith('/landing/'))) problems.push(r.status() + ' ' + r.url()); });
    await p.goto(B + hash); await p.waitForTimeout(wait); return p;
  }
  const sheetText = (p) => p.locator('#sheet.show #sh').innerText();
  const closeSheet = (p) => p.evaluate(() => closeS());
  const settle = (p) => p.waitForTimeout(900);
  const download = async (p, click, name) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), click()]); const file = OUT + '/' + (name || d.suggestedFilename()); await d.saveAs(file); return fs.readFileSync(file); };
  const png = (b) => b.length > 3000 && b.subarray(1, 4).toString() === 'PNG', pdf = (b) => b.length > 3000 && b.subarray(0, 5).toString() === '%PDF-';
  const awayAndBack = async (p) => { await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(900); };

  const kyc = await page('owner', '#kyc', { diditEnabled: true });
  ok('Didit verification requests a live face check without photo uploads', /NIN/.test(await kyc.innerText('#app')) && /live face check/.test(await kyc.innerText('#app')) && !(await kyc.locator('#app input[type=file]').count()));
  await kyc.context().close();

  /* teacher workspace (owner) */
  const t = await page('owner', '#cbt');
  await t.locator('select[data-cbt=cls]').waitFor();
  ok('class list shown', (await t.locator('select[data-cbt=cls] option').count()) === 3);
  ok('subject list follows class', (await t.locator('select[data-cbt=subject] option').allInnerTexts()).join() === 'Mathematics,English Language,Other subject…');
  await t.selectOption('select[data-cbt=cls]', 'JSS 2');
  ok('changing class changes subjects', (await t.locator('select[data-cbt=subject] option').first().innerText()) === 'Basic Science');
  await t.selectOption('select[data-cbt=cls]', 'JSS 1'); await t.selectOption('select[data-cbt=subject]', 'English Language');
  await awayAndBack(t); ok('chosen subject survives leaving the app', (await t.inputValue('select[data-cbt=subject]')) === 'English Language');
  await t.selectOption('select[data-cbt=subject]', 'Mathematics');

  const type = async (text) => { await t.fill('textarea[data-cbt=typed]', text); await t.click('text=Save questions'); await settle(t); const m = await sheetText(t); await closeSheet(t); return m; };
  ok('missing answer is refused', /Question 1: add a line/.test(await type('What is 1+1?\n1\n2')));
  ok('unmatched answer is refused', /does not match/.test(await type('What is 1+1?\nA. 1\nB. 2\nAnswer: D')));
  ok('typed text kept after an error', (await t.inputValue('textarea[data-cbt=typed]')).includes('What is 1+1?'));
  ok('typed questions saved', /3 questions saved/.test(await type('1. What is 2 + 2?\nA. 3\nB. 4\nAnswer: B\n\nWhat is 3 x 3?\n6\n9\n12\nAnswer: 2\n\nSeven is a prime number.\nAnswer: True')));
  const bank = (await api('GET', 'cbt/questions', null, 'owner')).questions;
  ok('options and answers stored correctly', JSON.stringify(bank.map((q) => [q.options.join('/'), q.answer])) === '[["3/4",1],["6/9/12",1],["True/False",0]]', JSON.stringify(bank.map((q) => [q.options, q.answer])));
  await t.click('button:has-text("Create exam")'); await settle(t); ok('exam created from typed questions', /Exam created/.test(await sheetText(t))); await closeSheet(t);

  await t.setInputFiles('input[data-cbtfile=q]', ROOT + '/test/fixtures/questions.pdf');
  await t.setInputFiles('input[data-cbtfile=a]', ROOT + '/test/fixtures/answers.pdf');
  await awayAndBack(t); await t.evaluate(() => draw()); await settle(t);
  ok('chosen PDFs survive leaving the app and redraws', (await t.innerText('#cbtRoot')).includes('questions.pdf'));
  await t.click('text=Check PDF'); await t.waitForSelector('text=questions found'); ok('PDF preview reads 5 questions', (await t.innerText('#cbtPdfOut')).includes('5 questions found'), await t.innerText('#cbtPdfOut'));
  await t.click('text=Create test from PDF'); await t.waitForSelector('text=Test created with'); ok('PDF test created', true);
  await t.screenshot({ path: OUT + '/teacher.png', fullPage: true });
  let exams = (await api('GET', 'cbt/exams', null, 'owner')).exams; ok('two exams listed', exams.length === 2);
  const typedExam = exams.find((e) => e.questionCount === 3), pdfExam = exams.find((e) => e.questionCount === 5);
  const openPins = async (e) => { await t.click(`button[onclick="cbtAccess('${e.id}')"]`); await t.waitForSelector('text=Student PINs'); const rows = await t.$$eval('#sh table tr', (r) => r.slice(1).map((x) => [...x.cells].map((c) => c.innerText))); return Object.fromEntries(rows); };
  const pins = await openPins(typedExam); ok('a PIN for every student', Object.keys(pins).length === 3);
  ok('PIN list downloads', (await download(t, () => t.click('text=Download PIN list'))).toString().includes('Ada Obi')); await closeSheet(t);
  await t.click(`button[onclick="cbtAccess('${typedExam.id}')"]`); await settle(t); ok('asks before replacing PINs', /replace/.test(await sheetText(t))); await t.click('#sheet >> text=Cancel');

  /* students */
  const link = '?school=ui-school#cbt-start';
  const enter = async (s, name, pin, code = typedExam.code) => { await s.fill('#cbtStudent', name); await s.fill('#cbtCode', code.toLowerCase()); await s.fill('#cbtPin', pin); await s.click('text=Start CBT'); await settle(s); };
  const answer = async (s, question, option) => { await s.locator('.box', { hasText: question }).getByText(option, { exact: true }).click(); };
  const s = await page(null, link);
  ok('school ID filled from the link', (await s.inputValue('#cbtSchool')) === 'ui-school');
  s.expectErrors = true; await enter(s, 'Ada Obi', '000000'); ok('wrong PIN refused', /PIN is not valid/.test(await s.innerText('#cbtStudentMsg'))); s.expectErrors = false;
  await enter(s, 'ada obi', pins['Ada Obi']); ok('student starts', await s.locator('#cbtClock').isVisible());
  await answer(s, '2 + 2', '4'); await s.evaluate(() => scrollTo(0, 500)); const y = await s.evaluate(() => scrollY); await s.waitForTimeout(2300);
  ok('page does not jump while the clock runs', (await s.evaluate(() => scrollY)) === y && y > 0);
  await s.reload(); await s.waitForSelector('#cbtClock'); ok('reload resumes with the saved answer', (await s.locator('input[type=radio]:checked').count()) === 1);
  await answer(s, '3 x 3', '9'); await answer(s, 'prime', 'False'); await s.locator('text=Flag to review').first().click(); await settle(s);
  await s.screenshot({ path: OUT + '/student.png', fullPage: true });
  await s.click('text=Submit CBT'); await s.click('text=Yes, continue'); await s.waitForSelector('text=Score:'); ok('score shown: 2 of 3', /Score: 2\/3/.test(await s.innerText('#app')));
  await s.click('text=Done'); s.expectErrors = true; await enter(s, 'Ada Obi', pins['Ada Obi']); ok('cannot sit it twice', /already submitted/.test(await s.innerText('#cbtStudentMsg')));

  const u = await page(null, link); await enter(u, 'Bola Ade', pins['Bola Ade']); await answer(u, '2 + 2', '4'); await settle(u);
  await u.evaluate(() => { const real = Date.now; Date.now = () => real() + 3600e3; }); await u.waitForSelector('text=Score:'); ok('time up submits automatically', /Score: 1\/3/.test(await u.innerText('#app')));

  const pdfPins = await openPins(pdfExam); await closeSheet(t);
  const v = await page(null, link); await enter(v, 'Chidi Eze', pdfPins['Chidi Eze'], pdfExam.code); ok('student sits the PDF exam', (await v.locator('input[type=radio]').count()) >= 10);

  /* monitor, results, downloads, score sheets */
  await t.click(`button[onclick="cbtMonitor('${typedExam.id}')"]`); await t.waitForSelector('text=Live monitor'); ok('monitor counts students', /Started: 2 · Submitted: 2/.test(await sheetText(t)), await sheetText(t)); await closeSheet(t);
  await t.click(`button[onclick="cbtResults('${typedExam.id}')"]`); await t.waitForSelector('#sh >> text=Results'); ok('results listed', /Ada Obi/.test(await sheetText(t)));
  ok('results PDF downloads', pdf(await download(t, () => t.click('text=Download PDF'), 'results.pdf')));
  ok('results image downloads', png(await download(t, () => t.click('text=Download image'), 'results.png')));
  ok('results CSV downloads', (await download(t, () => t.click('text=Download CSV'))).toString().includes('"Ada Obi","2","3"'));
  await t.click('text=Add scores to result sheets'); await t.click('text=Yes, continue'); await t.waitForSelector('text=added to the result sheets');
  const sc = (await api('GET', 'me', null, 'owner')).state.classes[0].sc;
  ok('CA scores on the sheet, only for those who sat', sc[0].Mathematics[0] === '26.67' && sc[1].Mathematics[0] === '13.33' && !sc[2], JSON.stringify(sc)); await closeSheet(t);
  await t.click(`button[onclick="cbtToggleExam('${typedExam.id}')"]`); await settle(t); ok('exam closes', (await t.innerText('#cbtRoot')).includes('Closed'));

  /* teacher account sees only the assigned class */
  const inv = await api('POST', 'invites', { name: 'Mrs Bello' }, 'owner');
  await api('POST', 'invites/accept', { schoolId: inv.schoolId, token: inv.token, name: 'Mrs Bello', phone: '08011111111' }, 'teach');
  const me = await api('GET', 'me', null, 'owner'); me.state.classes[1].t = me.state.team.findIndex((m) => m.n === 'Mrs Bello'); await api('PUT', 'state', { state: me.state, baseVersion: me.version }, 'owner');
  const k = await page('teach', '#cbt'); await k.locator('select[data-cbt=cls]').waitFor();
  ok('teacher sees only their class and exams', (await k.locator('select[data-cbt=cls] option').allInnerTexts()).join() === 'JSS 2' && /No exams yet/.test(await k.innerText('#cbtRoot')));
  await k.fill('textarea[data-cbt=typed]', 'Water boils at 100 degrees Celsius.\nAnswer: True'); await k.click('text=Save questions'); await k.waitForSelector('text=1 question saved'); ok('teacher saves a question', true);
  await k.evaluate(() => go('klass'));
  await k.locator('#classTimetableFile').waitFor();
  ok('teacher class page exposes image/PDF timetable upload', (await k.locator('#classTimetableFile').getAttribute('accept')).includes('application/pdf'));

  /* student result downloads: GOV approves the school, then the owner publishes the signed class */
  await api('POST', 'platform/verify', { schoolId: 'ui-school', decision: 'approved' }, 'boss');
  const cur = await api('GET', 'me', null, 'owner'); Object.assign(cur.state.classes[2], { st: 'Approved', pub: 1 }); cur.state.u.sitePublished = 1;
  const saved = await api('PUT', 'state', { state: cur.state, baseVersion: cur.version }, 'owner'); ok('signed class published', saved.state?.classes[2].pub === 1, JSON.stringify(saved).slice(0, 200));
  const r = await page(null, '?school=ui-school#school-result');
  await r.fill('#pp', '08031234567'); await r.fill('#pn', 'Ada Obi'); await r.selectOption('#pc', 'JSS 3'); await r.selectOption('#pt', 'First Term'); await r.click('text=Find and view report'); await r.waitForSelector('text=Download image');
  ok('result image is a real PNG', png(await download(r, () => r.click('text=Download image'), 'report.png')));
  ok('result PDF is a real PDF', pdf(await download(r, () => r.click('text=Download PDF'), 'report.pdf')));

  /* the owner's in-app pupil report, with a signature and logo on it */
  { const cur2 = await api('GET', 'me', null, 'owner'), px = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><path d="M5 45C40 5 60 55 100 30S170 10 195 40" stroke="#0E2A6B" stroke-width="4" fill="none"/></svg>').toString('base64');
    Object.assign(cur2.state.u, { sig: px, logo: px }); await api('PUT', 'state', { state: cur2.state, baseVersion: cur2.version }, 'owner');
    const o = await page('owner', '#classes'); await o.evaluate(() => { S.kc = 2; go('pupil'); }); await o.waitForTimeout(1500);
    ok('owner downloads a pupil report image', png(await download(o, () => o.click('text=Download image'), 'owner.png')));
    ok('owner downloads a pupil report PDF', pdf(await download(o, () => o.click('text=Download PDF'), 'owner.pdf'))); }

  /* public website */
  const portal = await page(null, '?school=ui-school#student');
  await portal.locator('#stName').waitFor();
  ok('school student portal is bound to this school and asks only two sign-in fields', await portal.locator('#stBox input').count() === 2 && await portal.locator('#app select').count() === 0 && !/Find my school|Choose a school/.test(await portal.innerText('#app')));
  await portal.fill('#stName', 'Ada Obi'); await portal.fill('#stPhone', '08031234567'); await portal.click('button[type=submit]');
  await portal.getByRole('heading', { name: 'Student profile' }).waitFor();
  ok('student signs in with name and registered parent phone', (await portal.locator('.sp h1').innerText()) === 'Ada Obi' && (await portal.locator('.sp-tabs [role=tab]').count()) === 6);
  for (const [tab, marker] of [['Results', 'View report'], ['Subjects', 'Mathematics'], ['Timetable', 'Open timetable PDF'], ['Notices', 'School opens at 8:00 AM.'], ['Fees', 'No fee statement yet']]) {
    await portal.locator(`.sp-tabs [data-tab="${tab}"]`).click();
    await portal.locator(`#spv-${tab}`).waitFor({ state: 'visible' });
    if (tab === 'Fees') await portal.getByText(marker, { exact: false }).waitFor();
    ok(`student ${tab.toLowerCase()} tab opens and renders its content`, await portal.locator(`#spv-${tab}`).isVisible() && (await portal.locator(`#spv-${tab}`).innerText()).includes(marker));
  }
  await portal.locator('.sp-tabs [data-tab="Home"]').click();
  await portal.setViewportSize({ width: 1280, height: 900 });
  ok('student dashboard fits desktop without horizontal overflow', await portal.locator('.sp').isVisible() && await portal.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await portal.setViewportSize({ width: 390, height: 844 });
  const studentMobile = await portal.evaluate(() => {
    const box = document.querySelector('.sp').getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && box.left <= 10 && box.right >= innerWidth - 10;
  });
  ok('student dashboard uses the available mobile width without overflow', await portal.locator('.sp').isVisible() && studentMobile);
  await portal.setViewportSize({ width: 320, height: 700 });
  const studentNarrow = await portal.evaluate(() => {
    const box = document.querySelector('.sp').getBoundingClientRect();
    const tabs = document.querySelector('.sp-tabs').getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && box.left <= 10 && box.right >= innerWidth - 10 && tabs.width >= innerWidth - 20;
  });
  ok('student portal and tab navigation fit narrow phones', studentNarrow);
  await portal.context().close();
  const delayedSite = await page(null, '?school=ui-school#site', { publicDelay: 700, wait: 100 });
  ok('school preview shows a loading state during the fetch', /Loading school website/.test(await delayedSite.innerText('#app')) && !/isn’t available yet/.test(await delayedSite.innerText('#app')));
  await delayedSite.waitForFunction(() => document.querySelector('#app')?.innerText.includes('UI School'));
  await delayedSite.context().close();
  const missingSite = await page(null, '?school=missing-school#site');
  ok('missing or unpublished school is unavailable after the fetch completes', /isn’t available yet/.test(await missingSite.innerText('#app')));
  await missingSite.context().close();
  const marketing = await page(null, '#landing', { wait: 2000 });
  ok('signed-out app entry opens the marketing site', marketing.url().startsWith(B + 'landing/') && /School records your parents can verify/.test(await marketing.locator('h1').innerText()));
  const joinFree = marketing.getByRole('link', { name: 'Join free' }).first();
  ok('Join free opens sign-in instead of the invite-only route', await joinFree.getAttribute('href') === '/#login');
  await joinFree.click(); await marketing.waitForURL('**/#login');
  ok('marketing signup link opens the app sign-in page', /Sign in to GOV/.test(await marketing.innerText('#app')));
  await marketing.getByRole('link', { name: 'Back' }).click(); await marketing.waitForURL('**/landing/');
  ok('app sign-in returns to the marketing site', marketing.url().startsWith(B + 'landing/'));
  await marketing.context().close();
  for (const where of ['?school=ui-school#site', '?school=ui-school#sch-about', '?school=ui-school#sch-academics', '?school=ui-school#sch-admissions', '?school=ui-school#sch-life', '?school=ui-school#sch-news', '?school=ui-school#sch-contact', '?school=ui-school#portal', '#map']) {
    const before = problems.length, q = await page(null, where);
    ok('public ' + where, problems.length === before && (await q.innerText('#app')).length > 50, problems.slice(before).join(' | ')); await q.context().close();
  }
  const mobileSite = await page(null, '?school=ui-school#site');
  await mobileSite.setViewportSize({ width: 320, height: 700 });
  const siteMobile = await mobileSite.evaluate(() => {
    const site = document.querySelector('.ws').getBoundingClientRect();
    const nav = document.querySelector('.wnav').getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && site.left <= 10 && site.right >= innerWidth - 10 && nav.left >= 0 && nav.right <= innerWidth;
  });
  ok('public school website header and content use the narrow mobile viewport', siteMobile);
  await mobileSite.context().close();
  const ownerFees = await page('owner', '#fees');
  await ownerFees.getByText('Bursars', { exact: true }).waitFor();
  ok('owner fee page includes bursar management', (await ownerFees.innerText('#app')).includes('Create invite link'));
  await ownerFees.context().close();
  const tracking = await page('owner', '#feetrack');
  const trackingText = await tracking.innerText('#app');
  ok('owner fee tracking page loads', trackingText.includes('Fee tracking') && !trackingText.includes('Cannot read'), trackingText.slice(0, 400));
  await tracking.context().close();
  const ownerAdmin = await page('owner', '#admin');
  ok('owner dashboard exposes bursar, fee tracking and CBT entry points', await ownerAdmin.locator('#app a[href="#fees"]').count() > 0 && await ownerAdmin.locator('#app a[href="#feetrack"]').count() > 0 && await ownerAdmin.locator('#app a[href="#cbt"]').count() > 0);
  await ownerAdmin.locator('#app a[href="#cbt"]').first().click();
  await ownerAdmin.getByRole('heading', { name: 'CBT workspace' }).waitFor();
  ok('owner can open CBT from the dashboard', ownerAdmin.url().endsWith('#cbt'));
  await ownerAdmin.context().close();
  const bursarInvite = await api('POST', 'bursars/invite', { name: 'UI Bursar', email: 'bursar@ui.example' }, 'owner');
  ok('owner can create a bursar invite', /^[a-f0-9]{48}$/.test(bursarInvite.token));
  await api('POST', 'bursars/accept', { schoolId: 'ui-school', token: bursarInvite.token }, 'bursar-user');
  const bursarPage = await page('bursar-user', '#bursar');
  await bursarPage.getByText('Bursar: UI Bursar', { exact: false }).waitFor();
  ok('bursar account loads the restricted payment dashboard', (await bursarPage.innerText('#app')).includes('Invoices'));
  await bursarPage.locator('a[href="#feetrack"]').click();
  await bursarPage.locator('#feeList').waitFor();
  ok('bursar can open their fee tracking view', await bursarPage.locator('#feeList').isVisible());
  await bursarPage.context().close();
  // A school address without the trailing slash is served by the 404 document: the app must still load.
  const before = problems.length, q = await page(null); q.expectErrors = true; // the address itself answers 404
  const bad = []; q.on('response', (x) => { if (x.status() >= 400 && x.url().includes('.js')) bad.push(x.url()); });
  await q.goto(B + 'school/ui-school'); await q.waitForTimeout(2000);
  ok('/school/<id> loads the school website', !bad.length && (await q.locator('#app').innerText()).includes('UI School'), bad.join(' '));

  ok('no unexpected errors', !problems.length, problems.join('\n'));
  console.log(`\n${passed} passed, ${failed} failed`); await browser.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); console.log(problems.join('\n')); process.exit(1); });
