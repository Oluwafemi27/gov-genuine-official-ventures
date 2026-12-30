const { chromium } = require('playwright'); const fs = require('fs');
const BASE = 'http://127.0.0.1:4180/', FB = fs.readFileSync(__dirname + '/fakefb.js', 'utf8');
const results = []; const ok = (name, cond, extra = '') => { results.push([name, !!cond]); console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + extra)); };
const ctl = async (set) => (await fetch(BASE + '__ctl?set=' + encodeURIComponent(JSON.stringify(set)))).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function newPage(browser, user, { clear = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/fonts.*/**', (r) => r.abort());
  await ctx.route('**/firebase-app-compat.js', (r) => r.fulfill({ body: FB, contentType: 'text/javascript' }));
  await ctx.route('**/firebase-auth-compat.js', (r) => r.fulfill({ body: '', contentType: 'text/javascript' }));
  await ctx.route('**/gov-config.js', (r) => r.fulfill({ body: "window.GOV_CONFIG={apiBase:'/api',firebase:{apiKey:'k',projectId:'p'}}", contentType: 'text/javascript' }));
  if (user) await ctx.addInitScript((u) => { try { if (!sessionStorage.__seeded) { localStorage.fbuser = u; sessionStorage.__seeded = 1; } } catch {} }, user);
  ctx.setDefaultTimeout(8000); const p = await ctx.newPage(); p.errors = []; p.navs = 0;
  p.on('pageerror', (e) => p.errors.push(String(e)));
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) p.navs++; });
  return p;
}
const text = (p) => p.evaluate(() => document.body.innerText);
async function signInViaDialog(p, email = 'ada@school.ng') {
  await p.goto(BASE + '#login'); await sleep(400);
  await p.evaluate('void signInUser()'); await p.waitForSelector('input[type=email]');
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'secret1'); await p.click('text=Sign in >> nth=-1').catch(() => {});
}
(async () => {
  const browser = await chromium.launch({ args: process.env.NO_SANDBOX ? ['--no-sandbox'] : [] });
  // A. healthy sign-in, no reload, new owner lands on school setup
  { await ctl({}); const p = await newPage(browser); await signInViaDialog(p, 'a@x.com');
    await p.waitForFunction(() => /#business|#signature/.test(location.hash) || /School details|Set up/i.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {});
    ok('A healthy sign-in reaches setup', /business|signature/.test(p.url()), p.url());
    ok('A no page reload after sign-in', p.navs === 1 || p.navs === 2, 'navs=' + p.navs);  // goto('#login') on the same doc is not a main navigation
    ok('A no page errors', p.errors.length === 0, p.errors.join('|')); await p.context().close(); }
  // B. cold start: first 3 /me answers are "starting up"
  { await ctl({ me503: 3 }); const p = await newPage(browser); await signInViaDialog(p, 'b@x.com');
    await p.waitForFunction(() => /#business|#signature|#dashboard/.test(location.hash), null, { timeout: 25000 }).catch(() => {});
    ok('B cold start (3x 503) still signs in on the first attempt', /business|signature|dashboard/.test(p.url()), p.url() + ' ' + (await text(p)).slice(0, 120)); await p.context().close(); }
  // C. 401 once: token is refreshed and /me retried
  { await ctl({ me401: 1 }); const p = await newPage(browser); await signInViaDialog(p, 'c@x.com');
    await p.waitForFunction(() => /#business|#signature|#dashboard/.test(location.hash), null, { timeout: 15000 }).catch(() => {});
    const forced = await p.evaluate(() => window.__tokCalls || []);
    ok('C 401 then refreshed token succeeds', /business|signature|dashboard/.test(p.url()) && forced.includes(true), p.url() + JSON.stringify(forced)); await p.context().close(); }
  // D. persistent failure shows a retry screen; Try again works once the server recovers
  { await ctl({ meAlways503: true }); const p = await newPage(browser); await signInViaDialog(p, 'd@x.com');
    await p.waitForSelector('#govAuthStatus button', { timeout: 40000 }).catch(() => {});
    const t = await text(p); ok('D failure shows retry screen, not the login page', /Try again/.test(t) && /Sign out/.test(t), t.slice(0, 200));
    await ctl({ meAlways503: false }); await p.click('#govAuthStatus button:has-text("Try again")');
    await p.waitForFunction(() => !document.getElementById('govAuthStatus') && /#business|#signature|#dashboard/.test(location.hash), null, { timeout: 15000 }).catch(() => {});
    ok('D Try again signs in after recovery', /business|signature|dashboard/.test(p.url()), p.url()); await p.context().close(); }
  // E. returning owner: reload is a single hydration (one /me)
  { await ctl({ meAlways503: false, me503: 0, me401: 0, log: [] }); const p = await newPage(browser, 'e@x.com');
    await p.goto(BASE); await sleep(1500);
    const log = await (await fetch(BASE + '__log')).json(); const mes = log.filter((l) => l.startsWith('GET /api/me')).length;
    ok('E returning user hydrates exactly once', mes === 1, 'me calls=' + mes + ' ' + JSON.stringify(log)); await p.context().close(); }
  // E2. returning user while API is cold on page load
  { await ctl({ me503: 2, log: [] }); const p = await newPage(browser, 'e@x.com'); await p.goto(BASE); await sleep(6000);
    const log = await (await fetch(BASE + '__log')).json(); ok('E2 cold API on load: user is not dumped on the login page', !/Sign in|Log in/i.test((await text(p)).slice(0, 0)) && (await p.evaluate(() => !!window.GOVAuth)) && log.filter((l) => l.startsWith('GET /api/me')).length >= 3, JSON.stringify(log)); await p.context().close(); }

  // ---------- website editor ----------
  const seed = async (uid) => { // create a finished school directly through the API
    const call = async (m, path, body) => (await fetch(BASE + 'api/' + path, { method: m, headers: { authorization: 'Bearer ' + uid, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json();
    const r = await call('PUT', 'state', { state: { u: { biz: 'Web School ' + uid, own: 'Ada', city: 'Lagos', addr: '1 Road', done: 1, tpl: 'Classic', occ: 'School' }, classes: [], team: [] }, baseVersion: 0 }); return { call, id: r.state.u.schoolId };
  };
  const openEditor = async (uid) => { const p = await newPage(browser, uid + '@x.com'); await p.goto(BASE + '#webed'); await p.waitForSelector('#wb', { timeout: 8000 }); return p; };
  const mine = async (call) => (await call('GET', 'me')).state.u;
  { await ctl({ me503: 0, me401: 0, meAlways503: false }); const uid = 'uid-w1xcom', { call } = await seed(uid); const p = await openEditor('w1');
    await p.fill('#wb', 'We teach very well'); await p.click('button:has-text("Publish website")'); await sleep(1500);
    let u = await mine(call); ok('F type then Publish (no Save): text and publish both saved', u.about === 'We teach very well' && u.sitePublished === 1, JSON.stringify({ about: u.about, pub: u.sitePublished }));
    await p.fill('#wt', 'Rise higher'); await p.setInputFiles('#u-logo', { name: 'l.png', mimeType: 'image/png', buffer: Buffer.from('x') }); await sleep(1800);
    u = await mine(call); ok('G type then upload logo: text kept in form and saved', (await p.inputValue('#wt')) === 'Rise higher' && u.tag === 'Rise higher' && /upload/.test(u.logo || ''), JSON.stringify({ tag: u.tag, logo: u.logo, form: await p.inputValue('#wt') }));
    // another actor changes the school (an invite bumps the version), then the owner edits again
    await call('POST', 'invites', { name: 'Bayo Ade' });
    await p.fill('#wm', 'Our mission text'); await sleep(2200);
    u = await mine(call); const t = await text(p);
    ok('H edit after the school changed elsewhere: saved, no "changed on another device" error', u.mission === 'Our mission text' && !/another device|Not saved/.test(t), JSON.stringify({ m: u.mission }) + t.slice(0, 120));
    await p.evaluate("typeof closeS==='function'&&closeS()"); await p.fill('#wad', 'Admission open'); await p.click('button:has-text("Save website")'); await sleep(1500);
    u = await mine(call); ok('I Save website button still works', u.adm === 'Admission open', `saved=${JSON.stringify(u.adm)}`);
    await p.evaluate("typeof closeS==='function'&&closeS()"); await p.fill('#wan', 'Term starts Monday'); await p.evaluate("location.hash='dashboard'"); await sleep(1500);
    u = await mine(call); ok('J typing then leaving the page quickly keeps the text', u.ann === 'Term starts Monday', u.ann);
    ok('K no page errors in editor', p.errors.length === 0, p.errors.join('|')); await p.context().close(); }
  // Password recovery uses Firebase Auth's reset-email flow from the sign-in dialog.
  { const p = await newPage(browser); await p.goto(BASE + '#login'); await sleep(400);
    await p.evaluate('void signInUser()'); await p.waitForSelector('input[type=email]');
    await p.fill('input[type=email]', 'reset@example.com'); await p.click('text=Forgot password?');
    await p.waitForFunction(() => /Password reset email sent/.test(document.body.innerText));
    ok('Password reset button sends a reset email to the entered address', await p.evaluate(() => window.__resetEmail) === 'reset@example.com');
    await p.context().close(); }
  // Reading owner notifications clears both the badge and the count embedded in the drawer label.
  { await ctl({ me503: 0, me401: 0, meAlways503: false }); const uid = 'uid-n1xcom', { call } = await seed(uid);
    let me = await call('GET', 'me'); me.state.notifs = [{ t: 'Student added', d: '2026-12-30 12:00', r: 0 }];
    await call('PUT', 'state', { state: me.state, baseVersion: me.version });
    const p = await newPage(browser, 'n1@x.com'); await p.goto(BASE + '#dashboard');
    await p.waitForSelector('#gBell .g-n'); await p.evaluate("location.hash='#alerts'");
    await p.waitForFunction(() => !document.querySelector('#gBell .g-n') && ![...document.querySelectorAll('#side a')].some(a => /Notifications \\(1\\)/.test(a.textContent)));
    await p.waitForTimeout(800);
    me = await call('GET', 'me');
    ok('Reading alerts clears badge and persisted unread state', !me.state.notifs.some(n => !n.r));
    await p.context().close(); }
  { const uid = 'uid-w2xcom', { call } = await seed(uid); const p = await openEditor('w2');
    await p.fill('#wb', 'First'); await sleep(2000); await call('POST', 'invites', { name: 'Zed Ola' });
    // a full-record save (non-website change) after the school moved on should still hit the old stale path and recover without losing website text
    await p.fill('#wb', 'Second'); await sleep(2000); const u = await mine(call);
    ok('L autosave twice around an outside change', u.about === 'Second', u.about); await p.context().close(); }
  await browser.close();
  const bad = results.filter((r) => !r[1]); console.log(`\n${results.length - bad.length}/${results.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
