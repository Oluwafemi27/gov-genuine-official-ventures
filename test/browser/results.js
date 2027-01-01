// Every result design carries a scannable GOV QR and the signature/stamp lines.
//   node test/dev-server.js &   then   NO_SANDBOX=1 node test/browser/results.js   (needs python3 with opencv for decoding)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), B = 'http://localhost:4173/', OUT = process.env.OUT || '/tmp/gov-results';
fs.mkdirSync(OUT, { recursive: true });
const AUTH = `;window.GOVAuth={async start(){const u=localStorage.u;return u?{localAccountId:u}:null},async signIn(){},async token(){return localStorage.u||null},async signOut(){delete localStorage.u}};`;
const api = async (m, p, b, u) => (await fetch(B + 'api/' + p, { method: m, body: b && JSON.stringify(b), headers: { 'content-type': 'application/json', ...(u ? { authorization: 'Bearer ' + u } : {}) } })).json();
let passed = 0, failed = 0; const ok = (n, c, x = '') => { c ? passed++ : failed++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); };
const scan = (file) => execFileSync('python3', ['-c', `
import cv2,sys
im=cv2.imread(sys.argv[1]); d=cv2.QRCodeDetector()
for f in (1,.75,.5,1.5):
    t=d.detectAndDecode(cv2.resize(im,None,fx=f,fy=f))[0]
    if t: break
print(t)`, file]).toString().trim();
const img = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const SIG = img('<svg xmlns="http://www.w3.org/2000/svg" width="220" height="70"><path d="M8 52C38 4 55 66 90 36s30-30 45 6 40-22 75-20" stroke="#0E2A6B" stroke-width="3.5" fill="none"/></svg>');
const STAMP = img('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" fill="none" stroke="#6a2c91"><circle cx="75" cy="75" r="68" stroke-width="5"/><circle cx="75" cy="75" r="50" stroke-width="2"/><text x="75" y="82" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#6a2c91" stroke="none">UI SCHOOL</text></svg>');
const SUBS = ['English Language', 'Mathematics', 'Basic Science', 'Basic Technology', 'Social Studies', 'Civic Education', 'Religious Studies', 'Business Studies', 'Agricultural Science', 'Cultural & Creative Arts', 'French', 'Computer Studies', 'Physical & Health Education', 'Home Economics', 'Yoruba'];
(async () => {
  const cls = (n, subs, extra = {}) => ({ n, term: 'First Term', sess: '2026/27', subs, stu: ['Ada Obi'], parent: { 0: '08031234567' }, sc: { 0: Object.fromEntries(subs.map((s) => [s, ['30', '40']])) }, st: 'Approved', pub: 1, ad: '18 Dec 2026', prm: 'A very good term.', ...extra });
  const state = { u: { biz: 'UI School', own: 'Daniel Oke', sess: '2026/27', term: 'First Term', done: 1, sitePublished: 1, addr: '1 Ring Road, Ibadan', sig: SIG, stampImg: STAMP }, team: [], notifs: [], log: [],
    classes: [cls('JSS 1', SUBS), cls('Primary 4', SUBS), cls('SS 1', SUBS.slice(0, 9)), cls('JSS 2', SUBS.slice(0, 6), { pub: 0 }), cls('JSS 3', SUBS.slice(0, 6), { st: 'Scoring', pub: 0 })] };
  await api('PUT', 'state', { state }, 'owner'); await api('POST', 'platform/verify', { schoolId: 'ui-school', decision: 'approved' }, 'boss');
  let me = await api('GET', 'me', null, 'owner'); Object.assign(me.state.u, { sig: SIG, stampImg: STAMP, sitePublished: 1 }); me.state.classes.forEach((c, i) => Object.assign(c, { st: state.classes[i].st, pub: state.classes[i].pub }));
  await api('PUT', 'state', { state: me.state, baseVersion: me.version }, 'owner'); me = await api('GET', 'me', null, 'owner');
  ok('school seeded with signed classes', me.state.classes[0].pub === 1 && me.state.u.stampImg, JSON.stringify(me.state.classes.map((c) => [c.st, c.pub])));
  const browser = await chromium.launch({ args: process.env.NO_SANDBOX ? ['--no-sandbox'] : [] }); const errors = [];
  async function page(user, hash) {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    await c.route('**/fonts.*/**', (r) => r.abort());
    await c.route('**/gov-config.js', (r) => r.fulfill({ body: "window.GOV_CONFIG={apiBase:'/api'}", contentType: 'text/javascript' }));
    await c.route('**/gov-frontend.js', (r) => r.fulfill({ body: fs.readFileSync(ROOT + '/frontend/app/gov-frontend.js', 'utf8') + AUTH, contentType: 'text/javascript' }));
    if (user) await c.addInitScript((u) => { localStorage.u = u; }, user);
    const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(B + hash); await p.waitForTimeout(1500); return p;
  }
  const save = async (p, button, name) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.locator('button:visible', { hasText: button }).first().click()]); await d.saveAs(OUT + '/' + name); return OUT + '/' + name; };
  const scans = async (label, file) => { const url = scan(file); ok(label + ': QR in the downloaded file scans', /#verify-[a-f0-9]{24}$/.test(url), url || 'nothing decoded'); return url; };
  const o = await page('owner', '#classes');
  const open = async (i, design) => { await o.evaluate(([i, d]) => { S.u.rt = d; S.kc = i; go('dashboard'); go('pupil'); draw(); }, [i, design]); await o.waitForTimeout(1200); };
  let first = '';
  for (const [i, design, label] of [[0, 'Auto', 'senior-15-subjects'], [1, 'Auto', 'junior-15-subjects'], [2, 'Auto', 'senior-9-subjects'], [0, 'Classic', 'classic'], [0, 'Modern', 'modern']]) {
    await open(i, design);
    ok(label + ': two signature lines and a stamp line', (await o.locator('#app .gsign .gs-line').count()) === 3 && (await o.locator('#app .gsign img').count()) === 2);
    const url = await scans(label, await save(o, 'Download image', label + '.png')); first = first || url;
    const pdf = await save(o, 'Download PDF', label + '.pdf'); ok(label + ': PDF is one page', /\/Type\/Pages\/Count 1\b/.test(fs.readFileSync(pdf, 'latin1')));
  }
  // Print: capture what the Print button sends to the printer.
  for (const [i, design, label] of [[0, 'Auto', 'print-senior15'], [1, 'Auto', 'print-junior15'], [2, 'Auto', 'print-senior9'], [0, 'Classic', 'print-classic']]) {
    await open(i, design);
    await o.evaluate(() => { window.print = () => {}; });
    await o.locator('button:visible', { hasText: 'Print' }).first().click(); await o.waitForSelector('body.img-print #gov-print img', { state: 'attached' });
    await o.pdf({ path: OUT + '/' + label + '.pdf', preferCSSPageSize: true, printBackground: true });
    ok(label + ': prints on one page', /\/Count 1[\n\/>]/.test(fs.readFileSync(OUT + '/' + label + '.pdf', 'latin1')));
    await o.evaluate(() => dispatchEvent(new Event('afterprint')));
  }
  await open(3, 'Auto'); await scans('signed but unpublished', await save(o, 'Download image', 'unpublished.png'));
  const unpub = scan(OUT + '/unpublished.png');
  await open(4, 'Auto'); ok('unsigned draft has no signature, stamp or QR', (await o.locator('#app .gsign img').count()) === 0 && (await o.innerText('#app .gqr')).includes('when the head signs'));
  const v = await page(null, first.slice(B.length)); ok('scanned link shows a genuine result', (await v.innerText('#app')).includes('Genuine GOV record'), await v.innerText('#app'));
  const w = await page(null, unpub.slice(B.length)); ok('unpublished result says so', (await w.innerText('#app')).includes('Result not published'), await w.innerText('#app'));
  const r = await page(null, '?school=ui-school#school-result');
  await r.fill('#pp', '08031234567'); await r.fill('#pn', 'Ada Obi'); await r.selectOption('#pc', 'JSS 1'); await r.selectOption('#pt', 'First Term'); await r.click('text=Find and view report'); await r.waitForSelector('.gsign');
  ok('parent copy shows signature and stamp', (await r.locator('.gsign img').count()) === 2);
  await scans('parent copy', await save(r, 'Download image', 'parent.png')); await save(r, 'Download PDF', 'parent.pdf');
  const e = await api('POST', 'cbt/questions', { classId: 'JSS 1', subject: 'Mathematics', questions: [{ text: '2 + 2?', options: ['3', '4'], answer: 1 }] }, 'owner');
  const x = (await api('POST', 'cbt/exams', { classId: 'JSS 1', subject: 'Mathematics', questionIds: [e.questions[0].id], durationMin: 10, resultVisibility: 'after-submit' }, 'owner')).exam;
  const pin = (await api('POST', 'cbt/exams/' + x.id + '/access', {}, 'owner')).access[0].pin;
  const st = await api('POST', 'public/cbt/start', { schoolId: 'ui-school', student: 'Ada Obi', examCode: x.code, pin });
  const sub = await api('POST', 'public/cbt/attempt/' + st.attempt.attemptId + '/submit', { token: st.token });
  ok('CBT student score has its own code', /^[a-f0-9]{24}$/.test(sub.code));
  const t = await page('owner', '#cbt'); await t.click(`button[onclick="cbtResults('${x.id}')"]`); await t.waitForSelector('text=Download image');
  const cbtUrl = await scans('CBT result sheet', await save(t, 'Download image', 'cbt.png'));
  const y = await page(null, cbtUrl.slice(B.length)); ok('CBT link shows the scores', (await y.innerText('#app')).includes('Genuine GOV CBT result'), await y.innerText('#app'));
  ok('no script errors', !errors.length, errors.join('|'));
  console.log(`\n${passed} passed, ${failed} failed`); await browser.close(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
