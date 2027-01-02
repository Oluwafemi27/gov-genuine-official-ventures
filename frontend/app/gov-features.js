/* Server-backed features. Loaded after the main app script and replaces its local-only versions. */
(() => {
const api = window.GOVApi, post = window.GOVPost;
const put = (path, body) => api(path, { method: 'PUT', body: JSON.stringify(body) });
let role = null, ver = 0, userId = null, timer = null, saving = false, dirty = false, booted = false, booting = false, bootFailed = false;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let verification = { status: 'unverified', reason: '' }, otpOn = false, otpChallenge = '';
const msg = (e) => esc(e.message || 'Something went wrong');
const classKey = (c) => c ? [c.n, c.term || '', c.sess || ''].join('|') : '';
PUB.push('verify', 'privacy', 'terms');

/* ---------- website fields ----------
   These are saved through PUT /site, which never needs the whole-record version, so editing the website cannot be
   rejected because a teacher or an invite changed the school at the same moment. Keep in step with SITE_TEXT in api/service.js. */
const SITE_KEYS = ['city', 'addr', 'mail', 'wa', 'tag', 'about', 'est', 'mission', 'vals', 'pmsg', 'prin', 'fac', 'adm', 'ann', 'hours', 'ig', 'fb', 'staff', 'req', 'fees', 'ev', 'news', 'logo', 'cover', 'tpl', 'rt', 'gal', 'spic', 'sitePublished', 'indexable'];
const LOCAL_ONLY = ['kc', 'sess', 'as', 'isOwner', 'credentials', 'cur', 'fil', 'log', 'notifs'];
let snap = null;
function split() {
  const rest = { ...S }; LOCAL_ONLY.forEach(k => delete rest[k]);
  const site = {}, other = {};
  for (const k of Object.keys(S.u || {})) (SITE_KEYS.includes(k) ? site : other)[k] = S.u[k];
  return { site, rest: JSON.stringify({ ...rest, u: other }) };
}
function takeSnap() { const { site, rest } = split(); snap = { rest, site: Object.fromEntries(SITE_KEYS.map(k => [k, JSON.stringify(site[k])])) }; }
function sitePatch() {
  if (role !== 'owner' || !ver || !snap || !S.u) return null;
  const { site, rest } = split();
  if (rest !== snap.rest) return null;
  const patch = {}; for (const k of SITE_KEYS) if (site[k] !== undefined && JSON.stringify(site[k]) !== snap.site[k]) patch[k] = site[k];
  return patch;
}
// Typing in the website form is copied into the school record as you go, so Publish, Upload and redraws never lose it.
const WEB_IDS = new Set(['wt', 'wb', 'wd', 'wp', 'we', 'we_', 'wm', 'wv', 'wpm', 'wf', 'wad', 'wan', 'wh_', 'wi', 'wfb', 'windex', 'wsf', 'wrq', 'wfe', 'wev', 'wnw']);
let webTouched = false, webTimer = null;
function captureWeb(schedule = true) {
  if (!webTouched || !$('wt') || role !== 'owner') return;
  webTouched = false; clearTimeout(webTimer);
  if (readWeb()) { dirty = true; if (schedule) save(); }
}
const baseDraw = draw;
draw = function () { captureWeb(); return baseDraw.apply(this, arguments); };
document.addEventListener('input', (e) => { if (WEB_IDS.has(e.target && e.target.id)) { webTouched = true; clearTimeout(webTimer); webTimer = setTimeout(() => captureWeb(), 1200); } });
document.addEventListener('change', (e) => { if (WEB_IDS.has(e.target && e.target.id)) { webTouched = true; captureWeb(); } });

/* ---------- loading and saving ---------- */
function apply(me) {
  const selectedKey = classKey((S.classes || [])[S.kc]);
  role = me.role; ver = me.version || 0; verification = me.verification || verification;
  const owner = !!me.isOwner;
  if (role === 'owner') {
    S = { ...fresh(), ...me.state, classes: me.state.classes || [], archives: me.state.archives || [], team: me.state.team || [], sess: 'owner', as: null, kc: S.kc };
    S.u.sitePublished = me.state.u?.sitePublished === 1 ? 1 : 0;
    S.u.in = 1;
  } else if (role === 'teacher') {
    S = { ...fresh(), ...me.state, sess: 'teacher', as: me.teacherIndex };
    const selected = S.classes.findIndex(c => classKey(c) === selectedKey);
    S.kc = selected >= 0 ? selected : 0;
  }
  S.isOwner = owner; __govHydrated = true; booted = true;
  takeSnap();
}
async function loadMe() { const me = await api('/me'); if (me.role) apply(me); else { S.isOwner = me.isOwner; } return me; }
window.flushGovChanges = () => flush();
window.markNotificationsRead = async function () {
  if ((dirty || saving) && !await flush()) throw new Error('Your pending school changes could not be saved.');
  const result = await post('/notifications/read', {});
  ver = result.version;
};
let publishingSite = false, credentialsLoaded = false, credentialsLoading = false;
window.toggleSitePublish = async function () {
  if (publishingSite) return;
  publishingSite = true;
  const before = S.u.sitePublished === 1;
  S.u.sitePublished = before ? 0 : 1;
  try {
    clearTimeout(timer); dirty = true;
    const ok = await flush();
    if (!ok) { S.u.sitePublished = before ? 1 : 0; draw(); return; }
    note(before ? 'Public school website unpublished' : 'Public school website published');
    draw();
    alertT(before ? 'Website unpublished and saved to Azure.' : 'Website published and saved to Azure.');
  } finally { publishingSite = false; }
};
window.credentialLink = (d) => `${location.origin}/?school=${encodeURIComponent(activeSchoolId())}&document=${encodeURIComponent(d.code)}&documentType=${encodeURIComponent(d.kind)}#portal`;
window.uploadVerifiedDocument = async function (kind, input) {
  const file = input.files?.[0]; if (!file) return;
  const title = $(`doc-title-${kind}`).value.trim(), student = $(`doc-student-${kind}`).value.trim(), reference = $(`doc-ref-${kind}`).value.trim(), issuedAt = $(`doc-date-${kind}`).value;
  if (title.length < 2) return alertT('Enter a title before uploading the document.');
  try {
    const uploaded = await window.GOVBackend.upload(file, { purpose: 'credential', schoolId: activeSchoolId(), returnMeta: true });
    const doc = await post('/credentials', { kind, title, student, reference, issuedAt, name: uploaded.name });
    credentialsLoaded = true; S.credentials = [doc, ...(S.credentials || [])];
    input.value = ''; draw(); alertT('Uploaded and registered. Share the GOV verification link or code with the recipient.');
  } catch (e) { alertT(msg(e)); }
};
window.removeVerifiedDocument = async function (code) {
  if (!confirm('Remove this GOV-verified document? Its private file will also be deleted.')) return;
  try { await api('/credentials', { method: 'DELETE', body: JSON.stringify({ code }) }); S.credentials = (S.credentials || []).filter(d => d.code !== code); draw(); }
  catch (e) { alertT(msg(e)); }
};
const baseWebed = R.webed;
R.webed = () => {
  if (role === 'owner' && !credentialsLoaded && !credentialsLoading) {
    credentialsLoading = true;
    setTimeout(async () => { try { S.credentials = (await api('/credentials')).documents || []; credentialsLoaded = true; } catch (e) { if (e.status !== 404) console.warn(e); } finally { credentialsLoading = false; if (location.hash === '#webed') draw(); } }, 0);
  }
  const page = document.createElement('template');
  page.innerHTML = baseWebed();
  const testimonialLabel = page.content.querySelector('label[for="wtest"]');
  testimonialLabel?.remove();
  page.content.querySelector('#wtest')?.remove();
  const media = page.content.querySelector('#we-media');
  const documents = [...(media?.querySelectorAll('h3') || [])].find((item) => item.textContent.trim() === 'School documents');
  if (documents) {
    const note = documents.nextElementSibling, list = note?.nextElementSibling;
    documents.remove(); note?.remove(); list?.remove();
  }
  return page.innerHTML;
};
window.switchLookupType = function () {
  const kind = $('lookupType')?.value || 'result';
  if ($('studentLookup')) $('studentLookup').hidden = kind !== 'result';
  if ($('documentLookup')) $('documentLookup').hidden = kind === 'result';
  const help = $('lookupHelp'); if (help) help.innerHTML = kind === 'result' ? '<b>Privacy:</b> the phone number must match the school register.' : 'A document is genuine only when its code matches a current school record.';
  if ($('pr')) $('pr').innerHTML = '';
};
window.checkCredential = async function () {
  const code = $('documentCode').value.trim().toLowerCase(), kind = $('lookupType').value;
  if (!/^[a-f0-9]{24}$/.test(code)) return pr('Enter the 24-character GOV verification code printed on the document.');
  try {
    pe('<p class="mut">Checking document…</p>');
    const x = await api('/public/credential?code=' + encodeURIComponent(code));
    if (!x.valid || x.kind !== kind) return pr('No matching ' + (kind === 'testimonial' ? 'testimonial' : 'transcript') + ' was found. Check the document type and code.');
    pe(`<div class="box"><h2>Genuine GOV ${x.kind}</h2><p class="pill">${x.schoolVerified?'Verified school':'School not GOV verified'}</p>${[['School',x.school],['Document',x.title],['Student / recipient',x.student||'—'],['Reference',x.reference||'—'],['Issue date',x.issuedAt||'—']].map(r=>`<div class="row"><span>${r[0]}</span><b>${esc(r[1])}</b></div>`).join('')}${x.documentUrl?`<a class="btn f" target="_blank" rel="noopener" href="${esc(x.documentUrl)}">View uploaded document (link expires in 10 minutes)</a>`:''}</div>`);
  } catch (e) { pr(msg(e)); }
};

save = function () {
  if (!role && !userId) return;
  dirty = true; clearTimeout(timer); timer = setTimeout(flush, 500);
};
async function flush() {
  clearTimeout(timer);
  captureWeb(false);
  if (saving) { while (saving) await new Promise(r => setTimeout(r, 50)); }
  if (!dirty) return true;
  const requestedSitePublished = S.u?.sitePublished;
  saving = true; dirty = false;
  try {
    // A browser reload can restore the school state before the version token.
    // Rehydrate an existing owner record before writing so the owner does not
    // collide with its own previous save and discard the current action.
    if ((!role || role === 'owner') && !ver && S.u && S.u.schoolId) {
      await loadMe();
      if (!role) throw Object.assign(new Error('Your school session expired. Please sign in again.'), { status: 401 });
      // Keep an explicit publish/unpublish action made before this refresh;
      // apply() rehydrates the server record and otherwise replaces that toggle.
      if (requestedSitePublished !== undefined && S.u) S.u.sitePublished = requestedSitePublished === 1 ? 1 : 0;
    }
    if (role === 'teacher') {
      const m = S.team[S.as], c = S.classes[S.kc];
      const r = await put('/teacher', { baseVersion: ver, class: c || null, profile: { n: m.n, mail: m.mail, sub: m.sub, bio: m.bio, pic: m.pic } });
      ver = r.version;
      if (c && c.st === 'Submitted') { const saved = (r.state.classes || []).find(x => x.n === c.n && (x.term || '') === (c.term || '') && (x.sess || '') === (c.sess || '')); if (saved) c.returnNote = saved.returnNote || ''; }
    } else if (S.u && S.u.biz) {
      const patch = sitePatch();
      if (patch && !Object.keys(patch).length) return true;
      let r;
      if (patch) {
        r = await put('/site', { site: patch });
        // If someone else changed the school meanwhile, keep our older version so the next full save reloads first.
        if (r.previousVersion === ver) ver = r.version;
        for (const k of Object.keys(patch)) snap.site[k] = JSON.stringify(patch[k]);
      } else {
        r = await put('/state', { state: S, baseVersion: ver });
        ver = r.version;
      }
      role = 'owner'; verification = r.verification;
      S.u.schoolId = r.state.u.schoolId; S.u.kyc = r.state.u.kyc;
      if (requestedSitePublished !== undefined) {
        S.u.sitePublished = r.state.u.sitePublished === 1 ? 1 : 0;
        if (S.u.sitePublished !== (requestedSitePublished === 1 ? 1 : 0)) {
          draw(); alertT('Website publication could not be saved. The server state has been restored.'); return false;
        }
      }
      // The server may refuse a publish or signature; show what was really saved.
      let changed = false;
      if (patch) snap.rest = split().rest;
      if (!patch) r.state.classes.forEach((c, i) => { if (S.classes[i] && (S.classes[i].pub !== c.pub || S.classes[i].st !== c.st)) { S.classes[i].pub = c.pub; S.classes[i].st = c.st; changed = true; } });
      if (!patch) {
        S.notifs = r.state.notifs || [];
        S.log = r.state.log || [];
        takeSnap();
        window.dispatchEvent(new Event('gov:notifications'));
      }
      if (changed) { draw(); alertT('Publishing and signing need GOV approval first. Open Owner admin to check your verification.'); }
    }
    return true;
  } catch (e) {
    console.error(e.stack || e);
    if (e.code === 'stale' || e.code === 'locked') { await loadMe(); draw(); alertT(msg(e)); }
    else { if (!e.status || e.status >= 500) { dirty = true; timer = setTimeout(flush, 8000); } alertT('Not saved. ' + msg(e)); }
    return false;
  } finally { saving = false; }
}
addEventListener('beforeunload', e => { if (dirty || saving) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', async () => { if (!document.hidden && role && !dirty && !saving && !/^#(klass|webed|business|kyc|profile|cbt)/.test(location.hash)) { try { await loadMe(); draw(); } catch {} } });

// Pick up teacher submissions when the owner returns to an overview screen.
addEventListener('hashchange', async () => {
  const ownerView = role === 'owner' && /^#(dashboard|classes|team|admin)$/.test(location.hash);
  const teacherView = role === 'teacher' && /^#(tdash|klass|tnotifs|profile)$/.test(location.hash);
  if ((ownerView || teacherView) && !dirty && !saving) { const v = ver; try { await loadMe(); if (ver !== v || teacherView) draw(); } catch {} }
});
setInterval(async () => {
  const editing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  if (!role || dirty || saving || document.hidden || editing) return;
  const ownerOverview = role === 'owner' && /^#(dashboard|classes|klass|team|alerts|admin)$/.test(location.hash);
  const teacherOverview = role === 'teacher' && /^#(tdash|tnotifs)$/.test(location.hash);
  if (!ownerOverview && !teacherOverview) return;
  const before = ver;
  try { await loadMe(); if (ver !== before) draw(); } catch {}
}, 15000);

window.selectTeacherClass = async (value) => {
  const index = Number(value);
  if (!Number.isInteger(index) || !S.classes[index]) return;
  if (dirty || saving) { await flush(); if (dirty || saving) return; }
  S.kc = index;
  draw();
};

/* ---------- session ---------- */
const pending = () => { try { return JSON.parse(sessionStorage.getItem('govInvite') || 'null'); } catch { return null; } };
// A full-screen status while GOV is signing someone in, with real buttons if it cannot.
let statusEl = null;
function hideStatus() { if (statusEl) { statusEl.remove(); statusEl = null; } }
function showStatus(text, buttons = []) {
  hideStatus();
  const el = statusEl = document.createElement('div');
  el.id = 'govAuthStatus'; el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(11,21,16,.94);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;color:#e6efe9;font-family:inherit';
  const box = document.createElement('div'); box.style.cssText = 'max-width:340px;width:100%;text-align:center';
  const p = document.createElement('p'); p.style.cssText = 'font-size:18px;line-height:1.4;margin:0 0 18px'; p.textContent = text; box.appendChild(p);
  for (const [label, fn, primary] of buttons) {
    const b = document.createElement('button'); b.textContent = label;
    b.style.cssText = 'display:block;width:100%;box-sizing:border-box;padding:13px;margin-top:10px;border-radius:10px;font-size:16px;font-weight:600;cursor:pointer;' + (primary ? 'background:#52c28d;color:#0b1510;border:0' : 'background:transparent;color:#52c28d;border:1px solid #52c28d');
    b.onclick = fn; box.appendChild(b);
  }
  el.appendChild(box); document.body.appendChild(el);
}
const transient = (e) => !e.status || e.status >= 500 || e.status === 429 || e.code === 'auth_unavailable';
// GOVApi already retries quickly; this adds patience for a server that is still starting up.
async function loadMeRetry() {
  let last;
  for (const wait of [0, 1500, 3500]) {
    if (wait) { showStatus('Still connecting. GOV is waking up…'); await sleep(wait); }
    try { return await loadMe(); } catch (e) { last = e; if (!transient(e) && e.status !== 401) throw e; }
  }
  throw last;
}
async function signOutLocal() {
  try { await window.GOVAuth.signOut(); } catch { /* already signed out */ }
  role = null; userId = null; S = fresh(); S.sess = null; __govHydrated = false; booted = false; bootFailed = false; snap = null;
  hideStatus(); go('landing'); draw();
}
// Returns true when the person is signed in and their school is loaded. On failure it leaves a screen with Try again.
async function afterSignIn(navigate) {
  showStatus('Signing you in…');
  try {
    const invite = pending();
    if (invite && invite.name) {
      sessionStorage.removeItem('govInvite');
      try { await post('/invites/accept', invite); }
      catch (e) {
        if (transient(e)) { try { sessionStorage.setItem('govInvite', JSON.stringify(invite)); } catch { /* private mode */ } throw e; }
        hideStatus(); S.sess = null; go('join-' + invite.schoolId + '.' + invite.token); draw(); alertT(msg(e)); return false;
      }
      navigate = true;
    }
    const me = await loadMeRetry();
    if (me.bursar) { role = null; S.sess = null; __govHydrated = true; booted = true; hideStatus(); go('bursar'); draw(); return true; }
    if (!me.role) { role = null; S = { ...fresh(), u: { kyc: 'Unverified', tpl: 'Classic', occ: 'School', in: 1 }, sess: 'owner', isOwner: me.isOwner }; __govHydrated = true; booted = true; snap = null; }
    if (navigate) go(role === 'teacher' ? 'tdash' : S.u.done ? 'dashboard' : 'business');
    if (role === 'teacher') setTimeout(async () => { if (role === 'teacher' && !dirty && !saving) { try { await loadMe(); draw(); } catch {} } }, 1200);
    hideStatus(); draw();
    return true;
  } catch (e) {
    console.warn(e);
    const text = e.status === 401 ? 'GOV could not confirm your sign-in. Please try again.' : transient(e) ? 'We could not reach GOV just now. Check your connection and try again.' : (e.message || 'We could not sign you in.');
    showStatus(text, [['Try again', async () => { if (await afterSignIn(navigate)) bootFailed = false; }, true], ['Sign out', signOutLocal]]);
    return false;
  }
}
// The one start-up path. It runs once per page load and never reloads the page.
hydrateFromBackend = async function () {
  if (booted || booting || bootFailed) return; booting = true;
  // A school website is served from its own subdomain, so only those hosts are
  // public school sites. The app's own host and the storage host are not.
const _hp=location.hostname.split('.');const _SCHOOL_DOMAINS=['privateschools.tech'];const publicSlug=_hp.length>2&&_SCHOOL_DOMAINS.includes(_hp.slice(-2).join('.'))&&!['www','api','admin','app'].includes(_hp[0])?_hp[0]:null;const _q=new URLSearchParams(location.search).get('school');const _pp=location.pathname.match(/\/school\/([a-z0-9-]+)/i)?.[1];const publicId=_q||_pp||publicSlug;const publicParam=_q||_pp?'schoolId':'slug';
  let session = null;
  try {
    try { session = await window.GOVAuth.start(); } catch (e) { console.warn('Sign-in is unavailable', e); }
    if (session) userId = session.localAccountId;
    if (session && !publicId) { if (!(await afterSignIn(/^#?(landing|login)?$/.test(location.hash)))) bootFailed = true; }
    else if (publicId) {
      window.GOV_PUBLIC_SITE_STATUS = 'loading';
      const r = await api('/public/school?'+publicParam+'=' + encodeURIComponent(publicId)); otpOn = r.otp;
      if (r.state) { S = { ...fresh(), ...r.state, sess: null, as: null }; if (!location.hash) location.hash = 'site'; else draw(); updatePublicMeta(); }
      window.GOV_PUBLIC_SITE_STATUS = r.state ? 'loaded' : 'unavailable';
      draw();
    }
    if (!bootFailed) booted = true;
  } catch (e) {
    bootFailed = true; console.warn(e);
    if (publicId) { window.GOV_PUBLIC_SITE_STATUS = 'error'; draw(); }
    alertT(msg(e));
  }
  finally {
    booting = false;
    window.__govBooted = true;
    if (!session && !publicId) draw();
  }
};
signInUser = async function () {
  let account;
  try { account = (await window.GOVAuth.signIn()) || (await window.GOVAuth.start()); }
  catch (e) { if ($('er')) er(e.message); else alertT(msg(e)); return; }
  userId = account?.localAccountId;
  await afterSignIn(true);
};
out = async function () { if (role) await flush(); role = null; userId = null; S = fresh(); S.sess = null; __govHydrated = false; await window.GOVAuth.signOut(); go('landing'); draw(); };
wipe = async function () { try { clearTimeout(timer); dirty = false; if (role === 'owner') await api('/school', { method: 'DELETE' }); await out(); } catch (e) { alertT(msg(e)); } };

/* ---------- teachers ---------- */
async function makeInvite(body) {
  dirty = true; await flush();
  const r = await post('/invites', body); ver = r.version; S.team = r.state.team;
  draw();
  const m = S.team.find(x => x.id === r.memberId), link = location.origin + location.pathname + '#join-' + r.schoolId + '.' + r.token;
  shL('Invite ' + esc(m.n), 'Send this to the teacher’s own phone. It works once and expires in 7 days.', link, 'You are invited to teach at ' + S.u.biz + ' on GOV. Join here:');
}
invite = async function () { const name = $('mn').value.trim(); if (name.length < 2) return er('Enter the teacher’s name.'); try { await makeInvite({ name }); } catch (e) { alertT(msg(e)); } };
shT = async function (i) { try { await makeInvite({ memberId: S.team[i].id, name: S.team[i].n }); } catch (e) { alertT(msg(e)); } };
const inviteFromHash = () => { const [schoolId, token] = location.hash.slice(6).split('.'); return { schoolId, token }; };
R.join = () => {
  const q = inviteFromHash();
  setTimeout(async () => {
    const el = $('joinBox'); if (!el) return;
    try {
      const x = await post('/invites/info', q);
      el.innerHTML = `<h1>Join ${esc(x.school)} as a teacher</h1><p class="mut">Use your own email to sign in after this step.</p><label for="tn">Full name</label><input id="tn" autocomplete="name" value="${esc(x.name)}"><label for="tp">Phone number</label><input id="tp" inputmode="tel" placeholder="11-digit phone number"><p class="mut" id="er"></p><button class="btn f" onclick="joinT()">Continue to sign in</button><p class="mut">If sign-in does not open, copy this link into Chrome or Safari.</p>`;
    } catch (e) { el.innerHTML = `<h1>Invite not available</h1><p class="mut">${msg(e)}</p>`; }
  }, 0);
  return '<div id="joinBox"><p class="mut">Checking your invite…</p></div>';
};
joinT = async function () {
  const name = $('tn').value.trim(), phone = $('tp').value.replace(/\D/g, '');
  if (name.length < 3) return er('Enter your full name.');
  if (!/^0\d{10}$/.test(phone)) return er('Enter an 11-digit number starting with 0.');
  sessionStorage.setItem('govInvite', JSON.stringify({ ...inviteFromHash(), name, phone }));
  await signInUser();
};
doRmT = function (i) { S.classes.forEach(c => { if (c.t == i) c.t = null; else if (c.t > i) c.t--; }); const n = S.team[i].n; S.team.splice(i, 1); note(n + ' removed'); draw(); };

/* ---------- school location evidence ---------- */
window.captureLocation = async function () {
  const status = $('locStatus'), button = document.querySelector('button[onclick="captureLocation()"]');
  const say = (text) => { if (status) status.textContent = text; };
  const stop = () => { if (button) button.disabled = false; };
  if (!S.u) return say('Sign in as the school owner before capturing its location.');
  if (!window.isSecureContext) return say('Location requires a secure HTTPS page. Open GOV using its HTTPS address.');
  if (!navigator.geolocation) return say('This browser cannot provide location. Open GOV in Chrome or another up-to-date browser and allow location access.');

  if (button) button.disabled = true;
  S.u.loc = null;
  say('Requesting precise device location. Allow the browser prompt and wait for an accurate fix…');
  try {
    if (navigator.permissions?.query) {
      try {
        const permission = await navigator.permissions.query({ name: 'geolocation' });
        if (permission.state === 'denied') {
          say('Location is blocked for this site. Enable location permission in browser settings, then try again. If GOV is open inside another app, open it in Chrome.');
          stop(); return;
        }
      } catch { /* Permissions API is optional; request location directly. */ }
    }
    say('Turn on Location (GPS) on your phone, then tap Allow when the browser asks.');
    navigator.geolocation.getCurrentPosition((position) => {
      const { latitude: lat, longitude: lng, accuracy: acc } = position.coords;
      if (![lat, lng, acc].every(Number.isFinite) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        say('The device returned an invalid location. Check location services and try again.'); stop(); return;
      }
      if (acc < 0 || acc > 300) {
        say(`The location is not accurate enough (±${Math.round(acc)} m). Move outdoors near the school and try again; required accuracy is 300 m or better.`);
        stop(); return;
      }
      const fixTime = Number(position.timestamp);
      if (!Number.isFinite(fixTime) || fixTime > Date.now() + 120000 || Date.now() - fixTime > 10 * 60000) {
        say('The device returned an old location. Turn on location services and capture a fresh position.'); stop(); return;
      }
      S.u.loc = { lat, lng, acc, at: new Date(fixTime).toISOString() };
      save();
      say(`Location captured: ${lat.toFixed(6)}, ${lng.toFixed(6)} · ±${Math.round(acc)} m · ${new Date(fixTime).toLocaleString()}. Check that your school address or city is saved.`);
      stop();
    }, (error) => {
      const messages = {
        1: 'Location permission was denied. Enable it for this site in browser settings and try again.',
        2: 'The device could not determine your location. Turn on device location services, move near an open area, and try again.',
        3: 'Location timed out. Keep location services on, move near an open area, and try again.'
      };
      say(messages[error.code] || 'Location could not be captured. Check browser and device location settings, then try again.');
      stop();
    }, { enableHighAccuracy: true, timeout: 45000, maximumAge: 0 });
  } catch (error) {
    say('Location could not be requested. Check browser location permission and try again.');
    stop();
  }
};

/* ---------- verification ---------- */
R.kyc = () => {
  if (verification.status === 'approved') return `<h1>GOV Verified</h1><p>Your school has been approved.</p><a class="btn f" href="#dashboard">Back to dashboard</a>`;
  if (verification.status === 'pending') return `<h1>Waiting for review</h1><p>GOV is checking your verification. You can add classes and teachers meanwhile. Publishing opens after approval.</p><a class="btn f" href="#dashboard">Continue</a>`;
  if (window.GOV_CONFIG?.diditEnabled) return `${stp(3)}<h1>Verify with Didit</h1>${verification.status === 'rejected' ? `<div class="banner"><span>Rejected: ${esc(verification.reason)}</span></div>` : ''}<p class="mut">Use your Nigerian NIN in Didit’s secure verification flow and complete its live face check. GOV does not ask you to upload a selfie or identity photo.</p><p class="mut" id="er"></p><button class="btn f" id="kycBtn" onclick="submitKyc()">Continue to Didit verification</button><button class="btn o f" onclick="skipKyc()">Skip for now</button>`;
  return `${stp(3)}<h1>Apply for GOV Verified</h1><p class="mut">A person at GOV reviews every application. Your documents are private.</p>${verification.status === 'rejected' ? `<div class="banner"><span>Rejected: ${esc(verification.reason)}</span></div>` : ''}
  <label for="rc">CAC RC or Business Name number</label><input id="rc" placeholder="Registration number"><label for="cf">CAC certificate</label><input id="cf" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"><label for="nin">Owner NIN or BVN</label><input id="nin" inputmode="numeric" maxlength="11" placeholder="11 digits">
  <div class="box" style="margin-top:14px"><b>School location</b><p class="mut">Stand inside the school. Open GOV over HTTPS in your browser, allow precise device location, and capture an accurate pin (300 m or better). Add the school address or city in School details so the reviewer can compare it with the map.</p><button type="button" class="btn" onclick="captureLocation()">Capture device location</button><p id="locStatus" class="mut" role="status" aria-live="polite">${S.u.loc ? `Captured: ${S.u.loc.lat}, ${S.u.loc.lng} · ±${S.u.loc.acc || '?'} m · ${esc(S.u.addr || S.u.city || 'Add a school address or city before submitting')}` : 'Not captured. Location is requested only when you tap the button.'}</p><a href="#business">Check school address</a></div><p class="mut" id="er"></p>
  <button class="btn f" id="kycBtn" onclick="submitKyc()">Submit for review</button><button class="btn o f" onclick="skipKyc()">Skip for now</button>`;
};
window.skipKyc = () => { const first = !S.u.done; if (first) { S.u.done = 1; save(); } go(first ? 'signature' : 'dashboard'); };
submitKyc = async function () {
  if (window.GOV_CONFIG?.diditEnabled) {
    $('kycBtn').disabled = true;
    try { S.u.done = 1; dirty = true; await flush(); const session = await post('/didit/session', {}); location.href = session.url; return; }
    catch (e) { er(e.message || 'Didit verification could not be started.'); if ($('kycBtn')) $('kycBtn').disabled = false; return; }
  }
  const rc = $('rc').value.trim(), nin = $('nin').value.trim(), cf = $('cf').files[0];
  if (!S.u.loc) return er('Record your school location first.');
  if (!rc || !cf || !/^\d{11}$/.test(nin)) return er('Add your CAC number and certificate, an 11-digit NIN/BVN .');
  $('kycBtn').disabled = true;
  try {
    S.u.done = 1; dirty = true; await flush();
    const certificate = await window.GOVBackend.upload(cf, { purpose: 'kyc' });
    const r = await post('/verification', { rc, nin, certificate, loc: S.u.loc });
    ver = r.version; verification = r.verification; S.u.kyc = 'Pending'; draw(); alertT('Submitted. GOV will review your application.');
  } catch (e) { er(e.message); if ($('kycBtn')) $('kycBtn').disabled = false; }
};
saveSig = async function () {
  if (drawn < 15) return er('Draw your signature in the box first.');
  try {
    const blob = await new Promise(r => $('pad').toBlob(r, 'image/png'));
    const was = S.u.sig; S.u.sig = await window.GOVBackend.upload(new File([blob], 'signature.png', { type: 'image/png' })); S.u.done = 1; dirty = true; await flush();
    if (was && verification.status === 'pending') alertT('Your new signature will be reviewed before you can publish again.');
    go(was ? 'brand' : 'welcome'); draw();
  } catch (e) { er(e.message || 'Signature upload failed.'); }
};
bio = function (title, then) {
  if (verification.status !== 'approved') return sheet(`<h2>GOV approval needed</h2><p>Signing and publishing open after GOV verifies your school.</p><a class="btn f" href="#kyc" onclick="closeS()">Check verification</a>`);
  window.__confirm = () => { closeS(); then(); };
  sheet(`<h2>${esc(title)}</h2><p class="mut">Your saved signature will be placed on these results.</p><button class="btn f" onclick="__confirm()">Confirm and sign</button><button class="btn o f" onclick="closeS()">Cancel</button>`);
};

/* ---------- owner admin, platform review, enquiries ---------- */
R.admin = () => {
  setTimeout(loadAdmin, 0);
  const badge = verification.status === 'approved' ? 'GOV Verified' : verification.status === 'pending' ? 'Waiting for GOV review' : verification.status === 'rejected' ? 'Rejected: ' + verification.reason : 'Not verified';
  return (S.u && S.u.biz ? `<div class="banner"><span>${esc(badge)}</span>${verification.status === 'approved' ? '' : '<a class="btn s" href="#kyc">View</a>'}</div>` + ownerAdmin().replace('<div id="adminOverview"></div>', '<h2>Enquiries</h2><div class="box" id="enquiries"><p class="mut">Loading…</p></div><div id="adminOverview"></div>') : '<h1>GOV platform admin</h1><div id="adminOverview"></div>');
};
async function loadAdmin() {
  const q = $('enquiries');
  if (q) try { const x = await api('/enquiries'); q.innerHTML = x.enquiries.map(e => `<div class="row"><div><b>${esc(e.name)}</b> · <a href="tel:${esc(e.phone)}">${esc(e.phone)}</a><div class="mut">${esc(e.level)} ${esc(e.message)}</div></div><span class="mut">${esc(e.createdAt.slice(0, 10))}</span></div>`).join('') || "<p class='mut'>No enquiries yet.</p>"; } catch (e) { q.innerHTML = `<p class="mut">${msg(e)}</p>`; }
  const el = $('adminOverview'); if (!el || !S.isOwner) return;
  el.innerHTML = '<p><a class="btn o" href="#platform">Open platform admin</a></p>'; return;
  try {
    const [v, all] = [await api('/platform/verifications'), await api('/platform/overview')];
    const link = (u, t) => u ? `<a class="btn o s" target="_blank" rel="noopener" href="${esc(u)}">${t}</a>` : '';
    el.innerHTML = `<h2>Badge applications (${v.schools.length})</h2>${v.schools.map(s => `<div class="box" style="padding:12px 16px;margin-bottom:12px"><b>${esc(s.name)}</b><p class="mut">${esc(s.address)}<br>Owner: ${esc(s.owner)} · CAC: ${esc(s.rc)} · NIN/BVN: ${esc(s.nin)}${s.reason ? '<br>' + esc(s.reason) : ''}</p><div class="hc">${link(s.certificate, 'Certificate')}${link(s.selfie, 'Selfie')}${link(s.signature, 'Signature')}${s.loc ? link('https://www.google.com/maps?q=' + encodeURIComponent(s.loc.lat + ',' + s.loc.lng), 'Map') : ''}</div><label>Reason (needed to reject)<input id="why-${s.id}"></label><button class="btn f" onclick="decide('${s.id}','approved')">Approve badge</button><button class="btn o f" onclick="decide('${s.id}','rejected')">Reject</button></div>`).join('') || "<p class='mut'>No applications waiting.</p>"}
    <h2>All schools (${all.schools.length})</h2><div class="box">${all.schools.map(s => `<div class="row"><div><b>${esc(s.school)}</b><div class="mut">${s.classes} classes</div></div>${pill(s.status === 'approved' ? 'Verified' : s.status)}</div>`).join('')}</div>`;
  } catch (e) { el.innerHTML = `<p style="color:var(--red)">${msg(e)}</p><button class="btn o s" onclick="draw()">Try again</button>`; }
}
window.decide = async (schoolId, decision) => { try { await post('/platform/verify', { schoolId, decision, reason: $('why-' + schoolId).value }); draw(); } catch (e) { alertT(msg(e)); } };
sendEnq = async function () {
  const v = i => $(i).value.trim();
  try { await post('/public/enquiry', { schoolId: new URLSearchParams(location.search).get('school') || activeSchoolId(), n: v('eq_n'), p: v('eq_p'), c: v('eq_c'), m: v('eq_m') }); $('eqf').innerHTML = '<div class="banner"><span>Thank you. The school will contact you soon.</span></div>'; }
  catch (e) { eqm(e.message); }
};

/* ---------- parent lookup with SMS code ---------- */
const lookupQuery = () => { const v = i => $(i).value.trim(); return { schoolId: v('schoolSelect'), phone: v('pp'), student: v('pn'), className: v('pc'), term: v('pt'), session: v('ps') }; };
pCheck = async function () {
  const q = lookupQuery();
  if (!q.schoolId) return pr('Choose a school before checking a result.');
  if (Object.values(q).some(x => !x)) return pr('Enter the parent phone, student name, class, term and session.');
  try {
    if (!otpOn) otpOn = !!(await api('/public/school?schoolId=' + encodeURIComponent(q.schoolId))).otp;
    if (otpOn) {
      otpChallenge = (await post('/public/otp', q)).challenge;
      return pe(`<div class="box" style="padding:12px 18px 18px"><p>If those details match, we sent a 6-digit code to that phone.</p><label for="oc">SMS code</label><input id="oc" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><button class="btn f" onclick="pCode()">View report</button><p class="mut" id="er"></p></div>`);
    }
    pe('<p class="mut">Checking…</p>'); showReport(await post('/public/lookup', q));
  } catch (e) { pr(msg(e)); }
};
window.pCode = async () => { try { showReport(await post('/public/lookup', { ...lookupQuery(), challenge: otpChallenge, code: $('oc').value.trim() })); } catch (e) { er(e.message); } };
/* ---------- real QR codes ---------- */
const baseSheet = resultSheet;
resultSheet = function (c, k) {
  return baseSheet(c, k).replace('<footer class="paper-footer">', '<div class="paper-qr">' + govQrSlot(c, k) + '</div><footer class="paper-footer">');
};
const baseKlass = R.klass;
// Shared by the class page and the student page: refresh teacher data and load the QR codes of published results.
const classSync = () => {
  setTimeout(async () => {
    if (!dirty && !saving) { try { const hadClasses = S.classes.length; const before = ver; const me = await loadMe(); if (me.role === 'teacher' && ((!hadClasses && S.classes.length) || ver !== before)) draw(); } catch {} }
  }, 0);
};
window.govClassSync = classSync;
R.klass = () => { classSync(); return baseKlass(); };
R.verify = () => {
  const code = location.hash.slice(8);
  setTimeout(async () => {
    const el = $('verifyBox'); if (!el) return;
    try {
      const x = await api('/verify?code=' + encodeURIComponent(code));
      if (x.valid && x.kind === 'cbt') { el.innerHTML = `<h1>✓ Genuine GOV CBT result</h1><p>${pill(x.verified ? 'Verified school' : 'School not verified')}</p><p class="mut">This confirms that the result record is current. Compare the printed score with the copy issued by the school; GOV does not expose marks on a public QR page.</p><div class="box">${[['School', x.school], ['Test', x.title], ['Class', x.className], ['Subject', x.subject], ['Student', x.student || 'Class result sheet'], ['Submitted', x.submittedAt || '—'], ['Submitted records', x.student ? '1' : x.resultCount]].map(r => `<div class="row"><span>${r[0]}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`; return; }
      if (x.unpublished) { el.innerHTML = '<h1 style="color:var(--red)">Result not published</h1><p>GOV knows this code, but the school has not published the result or has withdrawn it. Do not treat it as confirmed. Ask the school.</p>'; return; }
      el.innerHTML = !x.valid ? `<h1 style="color:var(--red)">Not a valid GOV result</h1><p>This code does not match any published result. It may be forged, or the school withdrew it.</p>` :
        `<h1>✓ Genuine GOV record</h1><p>${pill(x.verified ? 'Verified school' : 'School not verified')}</p><p class="mut">This confirms that the result is currently published by the school. Compare the printed marks with the copy issued to the family; the public QR page does not expose scores.</p><div class="box">${[['School', x.school], ['Student', x.student], ['Class', x.className], ['Term', x.term + ' ' + x.session], ['Signed', x.signedOn || '—']].map(r => `<div class="row"><span>${r[0]}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`;
    } catch (e) { el.innerHTML = `<p style="color:var(--red)">${msg(e)}</p><button class="btn" onclick="draw()">Try again</button>`; }
  }, 0);
  return '<div id="verifyBox"><p class="mut">Checking this result…</p></div>';
};

/* ---------- student profile portal ----------
   Student full name + the parent phone on the school register (+ SMS code when SMS is on). The server returns an encrypted,
   30-minute token; it lives in sessionStorage only, so closing the tab signs the student out. */
PUB.push('student');
const ST_KEY = 'govStudentSession';
let stProfile = null, stForm = null;
const stSaved = () => { try { return sessionStorage.getItem(ST_KEY) || ''; } catch { return ''; } };
const stStore = (t) => { try { t ? sessionStorage.setItem(ST_KEY, t) : sessionStorage.removeItem(ST_KEY); } catch { /* private mode: the session simply will not survive a reload */ } };
const stSchoolFromUrl = () => (typeof urlSchool === 'function' ? urlSchool() : '');
const stBusy = (id, on, label) => { const b = $(id); if (b) { b.disabled = on; if (label) b.textContent = label; } };
const stSay = (t) => { if ($('er')) { $('er').textContent = t; $('er').style.color = 'var(--red)'; } };
/* The decorative portrait that stands for the student role on the sign-in
   screen. It never names a pupil: inside the portal a pupil shows their own
   uploaded picture, or their initials. */
const stFace = () => { const m = window.GOVDesign && window.GOVDesign.media ? window.GOVDesign.media('student-320.jpg') : '/media/student-320.jpg'; return `<img class="st-face" src="${m}" alt="" aria-hidden="true" decoding="async">`; };
R.student = () => {
  const here = stSchoolFromUrl();
  if (!here) return `<main class="st-shell"><header class="st-header"><a href="#landing" class="st-back">‹ GOV home</a><span class="st-kicker">STUDENT PORTAL</span><h1>Your school portal</h1><p>Open the student portal link shared by your school to sign in to its secure portal.</p></header><section class="st-login"><div class="st-login-art">${stFace()}<span class="st-icon" aria-hidden="true">↗</span><h2>Your school, your records.</h2><p>Each school has a private portal for its students. Your link looks like <b>privateschools.tech/?school=school-id#student</b>.</p></div><div class="st-login-form"><h2>School link required</h2><p class="mut">Ask your school office for the student portal link. This page does not search or switch between schools.</p></div></section></main>`;
  setTimeout(stStart, 0);
  const u = S.u && S.u.biz ? S.u : null;
  return `<main class="st-shell"><header class="st-header">${u ? `<a href="#site" class="st-back">‹ ${esc(u.biz)} website</a>` : '<a href="#landing" class="st-back">‹ GOV home</a>'}<span class="st-kicker">STUDENT PORTAL</span><h1>${u ? esc(u.biz) : 'Your school portal'}</h1><p>Sign in with your full name and the parent phone number registered with your school.</p></header><div id="stBox"><div class="st-loading"><span class="st-spinner" aria-hidden="true"></span><span>Opening your secure portal…</span></div></div></main>`;
};
async function stStart() {
  if (!$('stBox')) return;
  const token = stSaved();
  if (token) {
    try {
      const { profile } = await post('/public/student/profile', { token });
      const here = stSchoolFromUrl().toLowerCase();
      if (!here || String(profile.school.schoolId || '').toLowerCase() === here) { stProfile = profile; return stShow(); }
      stStore(null);
    } catch (e) { stStore(null); if (e.code !== 'expired') console.warn(e); }
  }
  stProfile = null; stLogin();
}
function stLogin(notice) {
  const box = $('stBox'); if (!box) return;
  const schoolName = S.u?.biz || 'your school';
  box.innerHTML = `<section class="st-login">${notice ? `<div class="banner st-notice"><span>${esc(notice)}</span></div>` : ''}<div class="st-login-art">${stFace()}<span class="st-icon" aria-hidden="true">✓</span><h2>Welcome back</h2><p>View your profile, published results and school fee statements in one place.</p><div class="st-school-tag">${esc(schoolName)} · Private student access</div></div><form class="st-login-form" onsubmit="stSubmit();return false"><span class="st-kicker">SECURE SIGN IN</span><h2>Access your portal</h2><p class="mut">Enter the details the school has on file. Both fields are required.</p><label for="stName">Student’s full name</label><input id="stName" name="student" autocomplete="name" placeholder="First and last name" required value="${esc((stForm && stForm.student) || '')}"><label for="stPhone">Registered parent / guardian phone</label><input id="stPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="e.g. 0803 123 4567" required value="${esc((stForm && stForm.phone) || '')}"><p class="mut st-error" id="er" role="alert" aria-live="polite"></p><button class="btn f st-submit" id="stGo" type="submit">Sign in securely <span aria-hidden="true">→</span></button><div class="st-privacy"><span aria-hidden="true">▣</span><span>Your details are matched only against this school’s register. The phone number is never displayed in full.</span></div></form></section>`;
  box.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') stSubmit(); }));
}
window.stLogin = stLogin;
window.stSubmit = async () => {
  if (!$('stName')) return;
  const schoolId = stSchoolFromUrl(), student = $('stName').value.trim().replace(/\s+/g, ' '), phone = $('stPhone').value.trim();
  if (!schoolId) return stSay('Choose your school first.');
  if (student.length < 3 || !/\s/.test(student)) return stSay('Enter the student’s full name, first and last.');
  if (phone.replace(/\D/g, '').length < 10) return stSay('Enter the parent or guardian phone number.');
  stForm = { schoolId, student, phone }; stSay('');
  stBusy('stGo', true, 'Checking…');
  try {
    stFinish(await post('/public/student/login', stForm));
  } catch (e) { stBusy('stGo', false, 'Sign in'); stSay(e.message || 'Something went wrong. Please try again.'); }
};
function stFinish(r) { stStore(r.token); stProfile = r.profile; stForm = null; stShow(); window.scrollTo(0, 0); }
window.stSignOut = () => { stStore(null); stProfile = null; stForm = null; draw(); };
const stExpired = () => { stStore(null); stProfile = null; stLogin('Your session ended for your privacy. Please sign in again.'); };
function stShow() {
  const box = $('stBox'); if (!box || !stProfile) return;
  setTimeout(stFees, 0); setTimeout(stAfterPayment, 0);
  if (window.GOVPortalShow) return window.GOVPortalShow(box, stProfile, stSaved());
  const p = stProfile, s = p.student, sch = p.school, res = p.results || [], last = res[0];
  const courses = (p.courses && p.courses.subjects) || [];
  const pos = (n) => { const m = n % 100, t = n % 10; return n + (m >= 11 && m <= 13 ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th'); };
  const stat = (v, l, cls = '') => `<div class="st-stat ${cls}"><span>${esc(l)}</span><b>${esc(v)}</b></div>`;
  const logo = sch.logo ? `<img class="st-school-logo" src="${esc(sch.logo)}" alt="">` : `<span class="st-school-logo st-school-monogram" aria-hidden="true">${esc((sch.biz || 'S')[0].toUpperCase())}</span>`;
  const detailRows = [['Current class', s.className], ['Class teacher', s.classTeacher], ['Current term', `${s.term} · ${s.session}`], ['Admission number', s.admissionNo], ['Registered parent phone', s.guardianPhone]].filter((r) => r[1]);
  box.innerHTML = `<section class="st-dashboard-head"><div class="st-brand">${logo}<div><span class="st-kicker">STUDENT PORTAL</span><h2>${esc(sch.biz)}</h2></div>${sch.kyc === 'Verified' ? '<span class="st-verified">✓ Verified school</span>' : ''}</div><div class="st-welcome"><div><span class="st-kicker">YOUR PERSONAL SPACE</span><h1>Hello, ${esc((s.name || '').split(' ')[0])}</h1><p>Here’s your school profile, results and account activity.</p></div><button class="btn o st-signout" onclick="stSignOut()">Sign out</button></div></section>
<section class="st-student-card"><span class="st-avatar" aria-hidden="true">${esc((s.name || '?')[0].toUpperCase())}</span><div class="st-student-name"><span class="st-kicker">STUDENT PROFILE</span><h2>${esc(s.name)}</h2><p>${esc(s.className)}${s.classTeacher ? ` · Class teacher ${esc(s.classTeacher)}` : ''}</p></div><span class="st-enrolment ${s.enrolled ? 'is-current' : ''}">${s.enrolled ? 'Current student' : 'Former student'}</span></section>
<section class="st-stats">${last && last.average !== null ? stat(last.average + '%', 'Latest average', 'st-stat-primary') : stat(String(res.length), 'Published reports', 'st-stat-primary')}${last ? stat(pos(last.position) + ' / ' + last.size, 'Class position') : stat('—', 'Class position')}${last?.attendance && last?.daysOpen ? stat(last.attendance + ' / ' + last.daysOpen, 'Days present') : stat(String(res.length), 'Published reports')}</section>
<div class="st-grid"><div class="st-main-column">
<section class="st-card" aria-labelledby="stResultsTitle"><div class="st-card-head"><div><span class="st-kicker">ACADEMIC RECORD</span><h2 id="stResultsTitle">Published results</h2></div><span class="st-card-icon" aria-hidden="true">▤</span></div>${res.length ? `<div class="st-result-list">${res.map((x, i) => `<article class="st-result"><span class="st-result-mark" aria-hidden="true">✓</span><div class="st-result-info"><b>${esc(x.term)} · ${esc(x.session)}</b><span>${esc(x.className)}${x.average !== null ? ` · ${x.average}% average` : ''}</span><small>${pos(x.position)} of ${x.size}${x.promoted ? ` · Promoted to ${esc(x.promoted)}` : ''}</small></div><button class="btn o s" onclick="stReport(${i})">View report <span aria-hidden="true">→</span></button></article>`).join('')}</div>` : `<div class="st-empty"><span aria-hidden="true">▤</span><b>No published results yet</b><p>When your school publishes a report, it will appear here.</p></div>`}<div id="stReport"></div></section>
<section class="st-card" aria-labelledby="stFeesTitle"><div class="st-card-head"><div><span class="st-kicker">SCHOOL ACCOUNT</span><h2 id="stFeesTitle">Fees & payments</h2></div><button class="btn o s" onclick="stFees()">Refresh</button></div><div id="stFees"><div class="st-loading"><span class="st-spinner" aria-hidden="true"></span><span>Loading fee statement…</span></div></div></section>
</div><div class="st-side-column">
<section class="st-card"><div class="st-card-head"><div><span class="st-kicker">AT A GLANCE</span><h2>My details</h2></div><span class="st-card-icon" aria-hidden="true">◎</span></div><dl class="st-details">${detailRows.map((r) => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl></section>
<section class="st-card"><div class="st-card-head"><div><span class="st-kicker">LEARNING</span><h2>My courses</h2></div><span class="st-card-icon" aria-hidden="true">⌂</span></div><p class="st-term">${esc(p.courses?.className || s.className)} · ${esc(p.courses?.term || s.term)} · ${esc(p.courses?.session || s.session)}</p>${courses.length ? `<div class="st-course-list">${courses.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : '<p class="st-muted">Your school has not listed courses for this class yet.</p>'}</section>
<section class="st-security"><span aria-hidden="true">◈</span><div><b>Your information is private</b><p>Only you can access this portal with the registered parent phone. Sign out on shared devices.</p><span>Session expires after 30 minutes</span></div></section>
</div></div>`;
}

const stMoney = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');
async function stFees() {
  const el = $('stFees'); if (!el) return;
  try {
    const d = await post('/public/student/fees', { token: stSaved() });
    if (!d.invoices.length) { el.innerHTML = '<div class="st-empty"><span aria-hidden="true">₦</span><b>No fee statement yet</b><p>Your school invoices will appear here when they are issued.</p></div>'; return; }
    const sum = (k) => '₦' + d.invoices.reduce((n, i) => n + i[k], 0).toLocaleString('en-NG');
    el.innerHTML = `<p><b>Total billed: ${sum('total')} · Paid: ${sum('paid')} · Balance: ${sum('remaining')}</b></p>` + d.invoices.map((i) => {
      const paidPct = i.total > 0 ? Math.min(100, Math.round(i.paid / i.total * 100)) : 0;
      return `<article class="st-invoice"><div class="st-invoice-head"><div><b>${esc(i.term)} · ${esc(i.session)}</b><span>${esc(i.className)}</span></div><span class="st-fee-status ${i.remaining ? 'has-balance' : 'is-paid'}">${i.remaining ? 'Balance due' : 'Paid'}</span></div><div class="st-fee-items">${i.items.map((x) => `<div><span>${esc(x.name)}</span><b>${stMoney(x.amount)}</b></div>`).join('')}</div><div class="st-fee-total"><span>Total invoice</span><b>${stMoney(i.total)}</b></div><div class="st-fee-progress"><div><span>Paid ${stMoney(i.paid)}</span><b>${i.remaining ? `Balance ${stMoney(i.remaining)}` : 'Fully paid'}</b></div><span class="st-progress-track"><i style="width:${paidPct}%"></i></span></div>${i.payments.length ? `<details class="st-payment-history"><summary>Payment history · ${i.payments.length}</summary>${i.payments.map((x) => `<div class="st-payment-row"><div><b>${stMoney(x.amount)}</b><span>${esc(x.method)}${x.receipt ? ` · ${esc(x.receipt)}` : ''}</span></div><time>${esc(String(x.date || '').slice(0, 10))}</time></div>`).join('')}</details>` : ''}${i.remaining && d.canPay ? `<div class="st-pay-action"><label for="stAmt-${esc(i.id)}">Amount to pay (₦)</label><div><input id="stAmt-${esc(i.id)}" type="number" min="100" max="${i.remaining}" value="${i.remaining}" inputmode="numeric"><button class="btn f" onclick="stPay('${esc(i.id)}')">Pay securely</button></div></div>` : i.remaining ? '<p class="st-muted">Online payment is not enabled for this school. Please pay at the school office.</p>' : ''}</article>`;
    }).join('') + '<div class="st-fee-footer"><span>Receipts update after the school confirms payment.</span><button class="btn o s" onclick="stPrint()">Print statement</button></div>';
  } catch (e) { if (e.code === 'expired') return stExpired(); el.innerHTML = `<div class="st-empty"><b>Fee statement unavailable</b><p>${esc(msg(e))}</p><button class="btn o s" onclick="stFees()">Try again</button></div>`; }
}
window.stFees = stFees;
// Paystack sends the parent back here. The payment is recorded when Paystack confirms it, usually within seconds.
function stAfterPayment() {
  const q = new URLSearchParams(location.search);
  if (!q.get('reference') && !q.get('trxref')) return;
  const keep = new URLSearchParams(); keep.set('school', stSchoolFromUrl());
  history.replaceState(null, '', location.pathname + '?' + keep.toString() + location.hash);
  const el = $('stFees'); if (!el) return;
  el.insertAdjacentHTML('beforebegin', '<div class="banner" id="stPayNote"><span>Thank you. We are confirming your payment with Paystack. Your receipt will appear below in a moment.</span></div>');
  let tries = 0; const tick = async () => { if (!$('stPayNote') || ++tries > 6) return; await stFees(); setTimeout(tick, 5000); }; setTimeout(tick, 4000);
}
window.stPrint = () => {
  const src = $('stFees'); if (!src || !stProfile) return;
  const el = document.createElement('div'); el.className = 'print-target st-print';
  el.innerHTML = `<h2>${esc(stProfile.school.biz || '')}</h2><p><b>${esc(stProfile.student.name)}</b> · ${esc(stProfile.student.className || '')}</p><p>Fee statement · ${new Date().toISOString().slice(0, 10)}</p>${src.innerHTML.replace(/<button[\s\S]*?<\/button>/g, '').replace(/<input[^>]*>/g, '').replace(/<label[\s\S]*?<\/label>/g, '')}`;
  document.body.appendChild(el); document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); el.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done, { once: true }); window.print(); setTimeout(done, 2500);
};

window.stPay = async (id) => {
  const amount = Number(($('stAmt-' + id) || {}).value);
  try { const r = await post('/public/student/pay', { token: stSaved(), invoiceId: id, amount }); location.href = r.authorizationUrl; }
  catch (e) { if (e.code === 'expired') return stExpired(); alertT(msg(e)); }
};
R.pins = () => `<h1>Student results</h1><p>Results are free. Open your school’s student portal to see your child’s profile, results and fees.</p>${typeof portalLink === 'function' ? portalLink('student', 'Open the student portal', 'class="btn f"', urlSchool() || (S.u && S.u.schoolId)) : '<a class="btn f" href="#student">Open the student portal</a>'}<p class="mut" style="margin-top:12px">Or <a href="#portal">check one result</a> with the parent phone number the school has on file.</p>`;
window.stReport = async (i) => {
  const x = (stProfile.results || [])[i], el = $('stReport'); if (!x || !el) return;
  el.innerHTML = '<p class="mut">Opening report…</p>';
  try {
    const d = await post('/public/student/report', { token: stSaved(), className: x.className, term: x.term, session: x.session });
    const prev = S; S = { ...prev, u: d.school, team: [] }; let html; try { html = resultSheet(d.class, 0); } finally { S = prev; }
    el.innerHTML = `<h2>${esc(x.term)} report</h2><div id="transcriptResult">${html}</div>`; el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { if (e.code === 'expired') return stExpired(); el.innerHTML = `<p style="color:var(--red)">${msg(e)}</p>`; }
};

/* ---------- legal and help ---------- */
const legalDate = '23 December 2026';
R.privacy = () => `<h1>Privacy notice</h1><p>How GOV handles personal information, who can see it, and the rights you have under the Nigeria Data Protection Act 2023 (NDPA).</p><p class="mut">Last updated ${legalDate}.</p>
<h2>Who is responsible</h2><p>GOV plays two roles. For pupil records (names, classes, scores, attendance, comments and guardian phone numbers) the school decides what is collected and why, so the school is the data controller and GOV processes the records on the school’s behalf. For school owner and teacher accounts, school verification, and the security of the platform, GOV is the data controller. If you are a parent or student, contact the school first about your child’s record.</p>
<h2>What GOV holds</h2><ul><li><b>School owners:</b> name, phone number, sign-in details, school name, address and contact details, a location pin if you capture one, and for verification a CAC registration number and certificate, an owner NIN or BVN, a selfie, a signature and a school stamp.</li><li><b>Teachers:</b> name, phone number, email, subject, short bio, photo and the class assigned to them.</li><li><b>Pupils (supplied by the school):</b> full name, class, admission number, age, sex, attendance, scores, teacher comments, skill and behaviour ratings, height and weight if the school records them, promotion status, and the parent or guardian phone number.</li><li><b>Parents and students who use the result checker or student portal:</b> the name and phone number you type in to look something up, one-time SMS codes, and payment references. Card details go to Paystack and are never stored by GOV.</li><li><b>Visitors:</b> the name, phone number and message you send in a school enquiry.</li><li><b>Website visit counts:</b> which public page was opened, on what day and on what kind of device. A one-way code made from the IP address, which changes every day, is used to estimate the number of visitors. No tracking cookie is set, and the counts are kept for about 13 months.</li><li><b>School follow-up notes:</b> stages, notes, reminder dates and payment promises that a school records about enquiries and parents.</li><li><b>Technical data:</b> IP address and error logs, used to limit abuse and fix faults.</li></ul>
<h2>Why GOV uses it</h2><p>To run school accounts, let teachers submit results, let owners review and publish them, let parents and students see published results, verify schools and documents, record school fee payments, send SMS codes, keep the platform secure and prevent fraud, and meet legal obligations. Our lawful bases are performing the service the school has asked for, our legitimate interest in security and fraud prevention, legal obligation, and consent where it is needed, for example when you tap the button to capture a location. GOV does not sell personal information, show advertising, or use pupil records for profiling or any unrelated purpose.</p>
<h2>Who can see it</h2><ul><li>A school sees its own records, and a teacher sees only the class assigned to them.</li><li>A parent sees one child’s published report. A student who signs in to the student portal sees only their own profile and published results.</li><li>GOV reviewers see verification documents, and each access is logged.</li><li>Public school pages show only what the school has chosen to publish.</li><li>Anyone who holds a result’s verification code or QR code can see that result’s details: school, student name, class, term, scores and average. Share the code only with people who should see it.</li></ul>
<h2>Service providers</h2><p>GOV uses providers to run the service and gives each only what it needs: Microsoft Azure for hosting, database and file storage; Google Firebase for sign-in; Termii for SMS codes; Paystack for payments; Sentry for error monitoring; and an identity-verification partner when school verification uses one. The school map loads map tiles from OpenStreetMap, which sees your browser’s IP address when you open it. Some providers process data outside Nigeria. Where that happens, GOV relies on the safeguards the NDPA allows.</p>
<h2>Student portal and result checker</h2><p>To sign in to a school’s student portal, you enter the student’s full name and the parent or guardian phone number registered with that school. This opens only that student’s own profile, not other students registered to the same phone. Wrong details and repeated attempts are limited. Your signed-in session is kept only in your browser, ends when you sign out or close the tab, and expires after 30 minutes. The portal shows the guardian phone number only in part. The separate result checker may request a one-time SMS code when the school’s SMS service is on.</p>
<h2>Children’s information</h2><p>Pupil records concern children. Schools must have a lawful basis, and where needed the consent of a parent or guardian, before they add a child’s details to GOV. GOV does not contact children, advertise to them or build profiles of them.</p>
<h2>How long it is kept</h2><ul><li>Pupil reports stay while the school keeps them. Owners can archive or delete old terms and remove a guardian phone number when a student leaves.</li><li>SMS codes expire within minutes and are then deleted.</li><li>Enquiries stay until the school removes them or the school account is deleted.</li><li>Verification documents are kept only as long as review, appeals or the law require.</li><li>When a school owner deletes the school in Settings, its records, public files and private files are removed. Backup copies may take a limited time to expire.</li></ul>
<h2>Security</h2><p>GOV uses encrypted connections, role-based access, private file storage with short-lived links, encrypted storage of NIN and BVN numbers, rate limits on lookups and sign-in attempts, and logs of reviewer access. No online service is perfectly secure. If a breach puts your rights at risk we will act quickly and notify the people and the Nigeria Data Protection Commission as the NDPA requires.</p>
<h2>Your rights</h2><p>Under the NDPA you can ask to see the personal information held about you, correct it, have it deleted, restrict or object to its use, withdraw consent, and receive a copy in a usable format, subject to the limits in the Act. For a pupil record, ask the school first, since it controls that record; GOV will help the school act on your request. You also have the right to complain to the Nigeria Data Protection Commission. To make a request to GOV, use <a href="#help">Need help?</a> and we will confirm your identity before we act.</p>
<h2>Browser storage</h2><p>GOV uses your browser’s storage only to keep you signed in, to carry an invitation through sign-up and to hold a student portal session. It uses no advertising or cross-site tracking.</p>
<h2>Changes</h2><p>When this notice changes, the date at the top changes too. For significant changes, signed-in school users will be told in the app.</p>`;
R.terms = () => `<h1>Terms of use</h1><p>The rules for using GOV as a school owner, teacher, parent or student.</p><p class="mut">Last updated ${legalDate}.</p>
<h2>About these terms</h2><p>GOV (Genuine Official Ventures) provides a platform for Nigerian schools to manage classes, record and publish results, run a public school website and let parents and students view published reports. By using GOV you agree to these terms and to the <a href="#privacy">Privacy notice</a>. If you do not agree, please do not use GOV.</p>
<h2>Accounts and roles</h2><ul><li>A school owner registers the school and is responsible for everything done under that school’s account.</li><li>A teacher can join only through an invitation link from a school, and everything a teacher does sits under that school.</li><li>You must be at least 18 to create an owner or teacher account. Keep your sign-in secure and do not share it.</li><li>Parents and students do not create accounts. They use the result checker or student portal with details the school has registered.</li></ul>
<h2>What schools are responsible for</h2><ul><li>The accuracy and completeness of the records they enter, sign and publish.</li><li>Having a lawful basis, and where needed parental consent, to hold pupil and parent information on GOV, and correct parent phone numbers.</li><li>Keeping their signature and stamp for authorised use only.</li><li>Fees they set for results, and answering questions from parents and students about their records.</li></ul>
<h2>Verification, results and codes</h2><p>The GOV Verified badge means GOV reviewed the school’s documents. It does not certify any individual score. GOV may reject or withdraw verification. A verification code or QR code shows that a result matches a published school record at the time of the check, and stops matching if the school withdraws it. GOV is not responsible for the academic content of results.</p>
<h2>Parents and students</h2><ul><li>Use the portal only for your own child or ward, or for yourself as a student with the details the school registered.</li><li>Do not try to open someone else’s record or guess names, phone numbers, codes or PINs. GOV may block access after repeated failed attempts.</li><li>You decide whom to share a result code or QR with.</li></ul>
<h2>Payments</h2><p>Results are free for parents and students. Schools may connect their own Paystack account so parents can pay school fees online. Those payments go directly to the school’s Paystack account, and the school sets and is responsible for its fees. GOV records each confirmed payment against the invoice and does not store card details. If a payment succeeded but does not show, contact the school and keep your Paystack receipt.</p>\n<h2>Acceptable use</h2><p>Do not enter false records or forged documents, impersonate anyone, upload unlawful content or private records that have no school purpose, copy the service’s data in bulk, probe or disrupt its security, or use GOV to harass or defraud anyone.</p>
<h2>Content</h2><p>Schools keep ownership of what they upload and publish. They give GOV permission to store, process and display it as needed to run the service. You must have the right to upload it. GOV owns the platform, its design and its software.</p>
<h2>Availability</h2><p>GOV aims to be reliable but does not promise uninterrupted service, and features may change. Schools should keep their own copies of records they cannot afford to lose.</p>
<h2>Suspension and closing an account</h2><p>GOV may suspend or remove an account for breach of these terms, fraud, a security risk or a legal requirement. A school owner can delete the school in Settings. Deleted data is handled as the Privacy notice describes.</p>
<h2>Liability</h2><p>As far as Nigerian law allows, GOV is not liable for indirect or consequential loss, or for mistakes in records entered by a school. Nothing in these terms limits liability that the law does not allow to be limited.</p>
<h2>Changes, law and contact</h2><p>We may update these terms, and the date at the top will change. Continuing to use GOV after an update means you accept it. These terms are governed by the laws of the Federal Republic of Nigeria. Please raise a problem through <a href="#help">Need help?</a> first, and if it cannot be resolved there, the Nigerian courts have jurisdiction.</p>`;
const baseHelp = R.help;
R.help = () => { const n = (window.GOV_CONFIG || {}).supportWhatsApp; return baseHelp().replace(/<a class="btn f" href="[^"]*"[^>]*>Chat with GOV support<\/a>/, n ? `<a class="btn f" href="https://wa.me/${esc(n)}" target="_blank" rel="noopener">Chat with GOV support</a>` : ''); };

/* ---------- schools map (OpenStreetMap via Leaflet; verified, published schools that have not opted out) ---------- */
R.map = () => { setTimeout(() => window.govMapInit && window.govMapInit(), 60); return `<h1>Find a GOV school</h1><p class="mut">Verified schools on GOV. Tap a pin to open the school website or get directions.</p><button class="btn" onclick="govNear()">Find schools near me</button><div id="govmap" style="height:60vh;min-height:320px;margin:12px 0;border-radius:12px"></div><div id="govlist"></div>`; };
const loadTag = (tag, attrs) => new Promise((ok, no) => { const e = document.createElement(tag); Object.assign(e, attrs); e.onload = ok; e.onerror = no; document.head.appendChild(e); });
let govSchools = [], govMap = null;
window.govMapInit = async () => {
  const el = document.getElementById('govmap'); if (!el || el.dataset.ready) return; el.dataset.ready = '1';
  try {
    if (!window.L) { await loadTag('link', { rel: 'stylesheet', href: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css' }); await loadTag('script', { src: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js' }); }
    govSchools = (await window.GOVApi('/public/map')).schools || [];
    govMap = L.map(el).setView([9.08, 8.68], 6);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(govMap);
    govSchools.forEach((s) => L.marker([s.lat, s.lng]).addTo(govMap).bindPopup(`<b>${esc(s.name)}</b><br>${esc(s.addr || s.city)}<br><a href="${esc(s.url)}">Open website</a> &middot; <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}">Directions</a>`));
    if (govSchools.length) govMap.fitBounds(govSchools.map((s) => [s.lat, s.lng]), { padding: [30, 30], maxZoom: 14 });
    document.getElementById('govlist').innerHTML = govSchools.length ? '' : '<p class="mut">No verified schools are on the map yet.</p>';
  } catch { el.textContent = 'The map could not load. Check your connection and try again.'; }
};
window.govNear = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => {
  const { latitude: a, longitude: b } = p.coords, d = (s) => Math.hypot(s.lat - a, (s.lng - b) * Math.cos(a * Math.PI / 180)) * 111;
  if (govMap) govMap.setView([a, b], 13);
  document.getElementById('govlist').innerHTML = '<h2>Nearest schools</h2>' + [...govSchools].sort((x, y) => d(x) - d(y)).slice(0, 8).map((s) => `<p><a href="${esc(s.url)}"><b>${esc(s.name)}</b></a> &middot; about ${d(s).toFixed(1)} km<br><span class="mut">${esc(s.addr || s.city)}</span></p>`).join('');
}, () => alertT('Allow location access to find schools near you.')) : alertT('This device cannot share location.');

function updatePublicMeta(){
  const isPublic=/^#(site|sch-)/.test(location.hash)&&S.u&&S.u.biz;
  if(!isPublic)return;
  document.title=`${S.u.biz} | Official School Website`;
  let meta=document.querySelector('meta[name=description]'); if(!meta){meta=document.createElement('meta');meta.name='description';document.head.appendChild(meta)} meta.content=(S.u.about||S.u.tag||`Official website for ${S.u.biz}`).slice(0,160); let robots=document.querySelector('meta[name=robots]'); if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.appendChild(robots)} robots.content=S.u.indexable===false?'noindex,nofollow':'index,follow';
  let link=document.querySelector('link[rel=canonical]');if(!link){link=document.createElement('link');link.rel='canonical';document.head.appendChild(link)} const canonicalId=encodeURIComponent(S.u.schoolId||new URLSearchParams(location.search).get('school')||''); link.href=canonicalId ? (location.hostname.endsWith('privateschools.tech') ? `https://${canonicalId}.privateschools.tech/` : `${location.origin}/school/${canonicalId}/`) : location.href.split('#')[0];
  let ld=document.getElementById('gov-school-schema');if(!ld){ld=document.createElement('script');ld.type='application/ld+json';ld.id='gov-school-schema';document.head.appendChild(ld)} ld.textContent=JSON.stringify({"@context":"https://schema.org","@type":"School",name:S.u.biz,url:location.href.split('#')[0],logo:S.u.logo||undefined,address:S.u.addr||S.u.city||undefined,telephone:S.u.wa||undefined,description:S.u.about||S.u.tag||undefined});
}
addEventListener('hashchange',updatePublicMeta);
updatePublicMeta();
draw();
})();
