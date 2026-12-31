// Minimal stand-in for the Firebase compat SDK. Users live in localStorage so reloads keep them signed in.
(() => {
  const listeners = []; let user = null;
  const mk = (email) => ({ uid: 'uid-' + email.replace(/\W/g, ''), email, displayName: '', getIdToken: async (force) => { (window.__tokCalls = window.__tokCalls || []).push(!!force); return 'uid-' + email.replace(/\W/g, ''); } });
  try { const e = localStorage.fbuser; if (e) user = mk(e); } catch {}
  const auth = {
    get currentUser() { return user; },
    onAuthStateChanged(cb) { listeners.push(cb); setTimeout(() => cb(user), 30); return () => {}; },
    async signInWithEmailAndPassword(e) { user = mk(e); localStorage.fbuser = e; return { user }; },
    async createUserWithEmailAndPassword(e) { user = mk(e); localStorage.fbuser = e; return { user }; },
    async signInWithPopup() { user = mk('google@x.com'); localStorage.fbuser = 'google@x.com'; return { user }; },
    async sendPasswordResetEmail(e) { window.__resetEmail = e; },
    async signOut() { user = null; delete localStorage.fbuser; }
  };
  const fb = { apps: [], initializeApp() { this.apps.push(1); }, auth: Object.assign(() => auth, { GoogleAuthProvider: function () {} }) };
  window.firebase = fb;
})();
