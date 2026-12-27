/* API and Firebase sign-in (Google and email/password). Tokens are verified by the API through the ENTRA_* settings, which hold Firebase issuer/audience/keys here. */
(() => {
  const config = window.GOV_CONFIG || {};
  const apiBase = String(config.apiBase || '/api').replace(/\/$/, '');
  const fb = config.firebase || {};
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const loadScript = (src) => new Promise((resolve, reject) => {
    if (document.querySelector('script[src="' + src + '"]')) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load sign-in. Check your connection and try again.'));
    document.head.appendChild(s);
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let ready;
  function init() {
    if (ready) return ready;
    ready = (async () => {
      if (!fb.apiKey || !fb.projectId) throw new Error('Sign-in is not configured');
      for (const file of ['firebase-app-compat.js', 'firebase-auth-compat.js']) {
        try { await loadScript(SDK + file); }
        catch { await sleep(1200); const stale = document.querySelector('script[src="' + SDK + file + '"]'); if (stale && !window.firebase) stale.remove(); await loadScript(SDK + file); }
      }
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp({ apiKey: fb.apiKey, authDomain: fb.authDomain || fb.projectId + '.firebaseapp.com', projectId: fb.projectId, appId: fb.appId });
      }
      const auth = window.firebase.auth();
      await new Promise((resolve) => { const off = auth.onAuthStateChanged(() => { off(); resolve(); }); });
      return auth;
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }
  // The page reads localAccountId / homeAccountId / username from the returned account.
  const toAccount = (u) => u ? { localAccountId: u.uid, homeAccountId: u.uid, username: u.email || u.phoneNumber || '', name: u.displayName || '' } : null;
  const friendly = (e) => ({
    'auth/invalid-email': 'That email address is not valid.',
    'auth/missing-password': 'Enter your password.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/email-already-in-use': 'An account with that email already exists. Try signing in.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-not-found': 'Email or password is incorrect.',
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/cancelled-popup-request': 'Sign-in was cancelled.',
    'auth/unauthorized-domain': 'This website address is not authorised for sign-in yet.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled yet.',
    'auth/network-request-failed': 'Network problem. Check your connection and try again.',
    'auth/web-storage-unsupported': 'Your browser is blocking the storage sign-in needs. Turn off private mode, or open this page in Chrome or Safari.',
    'auth/internal-error': 'Sign-in hit a problem. Please try again.'
  }[e && e.code] || (e && e.message) || 'We could not sign you in.');

  function showSignInDialog(auth) {
    return new Promise((resolve, reject) => {
      const css = (el, s) => { el.style.cssText = s; return el; };
      const mk = (tag, s, text) => { const el = css(document.createElement(tag), s); if (text) el.textContent = text; return el; };
      const overlay = mk('div', 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit');
      const card = mk('div', 'position:relative;width:100%;max-width:380px;background:#14211a;border:1px solid #27402f;border-radius:16px;padding:24px;color:#e6efe9;box-sizing:border-box');
      const field = 'width:100%;box-sizing:border-box;padding:13px 14px;margin:6px 0;border-radius:10px;border:1px solid #2f4a39;background:#0d1812;color:#e6efe9;font-size:16px';
      const btn = 'width:100%;box-sizing:border-box;padding:13px;margin-top:10px;border-radius:10px;border:0;font-size:16px;font-weight:600;cursor:pointer';
      const close = mk('button', 'position:absolute;top:8px;right:12px;background:none;border:0;color:#9db3a5;font-size:26px;cursor:pointer', '\u00d7');
      close.setAttribute('aria-label', 'Close');
      const title = mk('div', 'font-size:22px;font-weight:700;margin-bottom:4px', 'Sign in to GOV');
      const sub = mk('div', 'color:#9db3a5;font-size:14px;margin-bottom:14px', 'Use Google, or your email and password.');
      const google = mk('button', btn + ';background:#fff;color:#222', 'Continue with Google');
      const or = mk('div', 'text-align:center;color:#6f8a79;margin:14px 0 4px;font-size:13px', 'or');
      const email = mk('input', field); email.type = 'email'; email.placeholder = 'Email address'; email.autocomplete = 'email';
      const pass = mk('input', field); pass.type = 'password'; pass.placeholder = 'Password'; pass.autocomplete = 'current-password';
      const signIn = mk('button', btn + ';background:#52c28d;color:#0b1510', 'Sign in');
      const signUp = mk('button', btn + ';background:transparent;color:#52c28d;border:1px solid #52c28d', 'Create account');
      const forgot = mk('button', 'background:none;border:0;color:#9db3a5;margin-top:12px;text-decoration:underline;cursor:pointer;font-size:14px', 'Forgot password?');
      const msg = mk('div', 'min-height:20px;margin-top:12px;font-size:14px;color:#e8806e');
      // Google refuses to sign in from inside WhatsApp, Facebook, Instagram and similar built-in browsers.
      const ua = navigator.userAgent || '';
      const inApp = /FBAN|FBAV|Instagram|MicroMessenger|WhatsApp|Snapchat|TikTok|musical_ly|Line\/|; wv\)/i.test(ua) || (/iPhone|iPad/.test(ua) && !/Safari\//.test(ua));
      const warn = inApp ? mk('div', 'background:#2a2412;border:1px solid #6b5a1f;color:#f1d98a;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:13px;line-height:1.4', 'Google sign-in does not work inside this app’s built-in browser. Open this page in Chrome or Safari, or use your email and password below.') : null;
      [close, title, sub, warn, google, or, email, pass, signIn, signUp, forgot, msg].filter(Boolean).forEach((n) => card.appendChild(n));
      overlay.appendChild(card);
      document.body.appendChild(overlay);

      let done = false;
      const finish = (fn, v) => { if (done) return; done = true; overlay.remove(); fn(v); };
      const busy = (on) => [google, signIn, signUp, forgot].forEach((b) => { b.disabled = on; b.style.opacity = on ? '.6' : '1'; });
      const say = (t, ok) => { msg.textContent = t; msg.style.color = ok ? '#52c28d' : '#e8806e'; };
      const run = async (fn) => {
        say(''); busy(true);
        try { const cred = await fn(); finish(resolve, toAccount(cred.user)); }
        catch (e) { say(friendly(e)); busy(false); }
      };
      close.onclick = () => finish(reject, new Error('Sign-in was cancelled.'));
      google.onclick = () => run(() => auth.signInWithPopup(new window.firebase.auth.GoogleAuthProvider()));
      signIn.onclick = () => run(() => auth.signInWithEmailAndPassword(email.value.trim(), pass.value));
      signUp.onclick = () => run(() => auth.createUserWithEmailAndPassword(email.value.trim(), pass.value));
      forgot.onclick = async () => {
        if (!email.value.trim()) return say('Enter your email address above first.');
        busy(true);
        try { await auth.sendPasswordResetEmail(email.value.trim()); say('Password reset email sent. Check your inbox.', true); }
        catch (e) { say(friendly(e)); }
        busy(false);
      };
    });
  }

  window.GOVAuth = {
    // Returns the signed-in account, or null when nobody is signed in. Throws when sign-in could not start at all
    // (for example the Firebase scripts were blocked), so the page can offer a retry instead of looking signed out.
    async start() {
      if (!fb.apiKey) return null;
      const u = toAccount((await init()).currentUser);
      return u ? { ...u, redirected: false } : null;
    },
    // Resolves with the account once the person has signed in. The page keeps running: no reload.
    async signIn() {
      return showSignInDialog(await init());
    },
    async token(force) {
      if (!fb.apiKey) return null;
      const auth = await init();
      return auth.currentUser ? auth.currentUser.getIdToken(!!force) : null;
    },
    async signOut() { if (!fb.apiKey) return; const auth = await init(); await auth.signOut(); },
    async signInPhone() { return this.signIn(); },
    async signUpPhone() { return this.signIn(); },
    async verifyPhone() { return this.start(); }
  };
  // Wake the API while the person is still choosing how to sign in. Fire and forget.
  try { fetch(`${apiBase}/health`, { cache: 'no-store' }).catch(() => {}); } catch { /* ignore */ }
  // Retries only what is safe to repeat: a 401 (nothing ran, so refresh the token once), a "sign-in is starting up"
  // answer (nothing ran either), and read requests that hit a network error or a 502/503/504.
  const emit = (n) => { try { window.dispatchEvent(new Event(n)); } catch { /* ignore */ } };
  const rawApi = async (path, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase(), reading = method === 'GET';
    let forced = false;
    for (let attempt = 0; ; attempt++) {
      const token = await window.GOVAuth.token(forced).catch(() => null);
      const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) };
      let response;
      try { response = await fetch(`${apiBase}${path}`, { ...options, headers }); }
      catch {
        if (reading && attempt < 3) { await sleep(700 * (attempt + 1)); continue; }
        throw new Error('Cannot reach the GOV server. Check your connection and try again.');
      }
      const body = await response.json().catch(() => ({}));
      if (response.ok) return body;
      if (response.status === 401 && token && !forced) { forced = true; continue; }
      if (attempt < 3 && (body.code === 'auth_unavailable' || (reading && [502, 503, 504].includes(response.status)))) { await sleep(900 * (attempt + 1)); continue; }
      throw Object.assign(new Error(body.error || (response.status === 404 ? 'GOV server not found (404). The website is not connected to the API.' : `Request failed (${response.status})`)), { code: body.code, status: response.status });
    }
  };
  // Tells the interface when a signed-in sync starts, succeeds or cannot reach the server (drives the Live chip).
  window.GOVApi = async (path, options = {}) => {
    const track = path === '/me';
    if (track) emit('gov:syncing');
    try { const r = await rawApi(path, options); if (track) emit('gov:sync'); return r; }
    catch (e) { if (track) emit(e && e.status ? 'gov:sync' : 'gov:offline'); throw e; }
  };
  const post = (path, body) => window.GOVApi(path, { method: 'POST', body: JSON.stringify(body) });
  window.GOVPost = post;
  window.GOVBackend = {
    async upload(file, metadata = {}) {
      const kyc = metadata.purpose === 'kyc', transcript = metadata.purpose === 'transcript', credential = metadata.purpose === 'credential';
      if (!file || !(kyc ? /^(image\/(png|jpeg|webp)|application\/pdf)$/ : ((transcript || credential) ? /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/ : /^image\/(png|jpeg|webp|gif)$/)).test(file.type)) throw new Error(kyc ? 'Use a JPG, PNG, WEBP or PDF file' : (transcript || credential) ? 'Use a JPG, PNG, WEBP, GIF or PDF file' : 'Use a PNG, JPG, WEBP or GIF image');
      if (file.size > 10 * 1024 * 1024) throw new Error('Files must be 10 MB or smaller');
      const signed = await post('/assets/upload-url', { filename: file.name, contentType: file.type, size: file.size, purpose: metadata.purpose });
      const upload = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': file.type }, body: file });
      if (!upload.ok) throw new Error('The upload failed');
      await post('/assets/confirm', { name: signed.name, purpose: metadata.purpose });
      return metadata.returnMeta ? { name: signed.name, url: (kyc || credential) ? signed.name : signed.publicUrl } : ((kyc || credential) ? signed.name : signed.publicUrl);
    },
  };
})();
