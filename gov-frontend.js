/* GOV production integration layer. Authentication is Microsoft Entra External ID via MSAL. */
(() => {
  const config = window.GOV_CONFIG || {};
  const apiBase = String(config.apiBase || '/api').replace(/\/$/, '');
  let client;
  function getClient() {
    if (client) return client;
    if (!window.msal?.PublicClientApplication || !config.entraClientId || !config.entraAuthority) return null;
    client = new window.msal.PublicClientApplication({
      auth: {
        clientId: config.entraClientId,
        authority: config.entraAuthority,
        knownAuthorities: config.entraKnownAuthority ? [config.entraKnownAuthority] : undefined,
        redirectUri: config.entraRedirectUri || window.location.origin + '/',
        postLogoutRedirectUri: config.entraPostLogoutRedirectUri || window.location.origin + '/'
      },
      cache: { cacheLocation: 'sessionStorage', storeAuthStateInCookie: false }
    });
    return client;
  }
  async function account() {
    const c = getClient();
    if (!c) return null;
    await c.initialize();
    return c.getActiveAccount() || c.getAllAccounts()[0] || null;
  }
  window.GOVAuth = {
    async start() { const c = getClient(); const a = await account(); if (c && a) c.setActiveAccount(a); return a; },
    async signIn() {
      const c = getClient();
      if (!c) throw new Error('Microsoft Entra login is not configured');
      await c.initialize();
      const result = await c.loginPopup({ scopes: ['openid', 'profile', 'email'] });
      c.setActiveAccount(result.account);
      return result.account;
    },
    async token() {
      const c = getClient(), a = await account();
      if (!c || !a) return null;
      try { return (await c.acquireTokenSilent({ account: a, scopes: ['openid', 'profile', 'email'] })).accessToken; }
      catch (error) { if (error instanceof window.msal.InteractionRequiredAuthError) { return (await c.acquireTokenPopup({ account: a, scopes: ['openid', 'profile', 'email'] })).accessToken; } throw error; }
    },
    async signOut() { const c = getClient(); if (c) { await c.initialize(); await c.logoutPopup({ account: await account() }); } },
    async signInPhone() { return this.signIn(); },
    async signUpPhone() { return this.signIn(); },
    async verifyPhone() { return this.start(); }
  };
  window.GOVApi = async (path, options = {}) => {
    const token = await window.GOVAuth.token();
    const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) };
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${apiBase}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
    return body;
  };
  window.GOVBackend = {
    async load(schoolId) { return (await window.GOVApi(`/state?schoolId=${encodeURIComponent(schoolId)}`)).state; },
    async loadPublic(schoolId) { return (await window.GOVApi(`/public/school?schoolId=${encodeURIComponent(schoolId)}`)).state; },
    async getPublicResult(schoolId, student, pin) { return window.GOVApi(`/public/result?schoolId=${encodeURIComponent(schoolId)}&student=${encodeURIComponent(student)}&pin=${encodeURIComponent(pin)}`); },
    async save(state) { const schoolId = String(state?.u?.schoolId || state?.u?.biz || '').trim(); if (!schoolId) return; await window.GOVApi('/state', { method: 'PUT', body: JSON.stringify(state) }); },
    async startPayment(payload) { return window.GOVApi('/payments/initialize', { method: 'POST', body: JSON.stringify(payload) }); },
    async verifyPayment(reference) { return window.GOVApi(`/payments/verify?reference=${encodeURIComponent(reference)}`); },
    async upload(file, metadata = {}) {
      if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Only PNG, JPG, WEBP, and GIF images are supported');
      if (file.size > 10 * 1024 * 1024) throw new Error('Files must be 10 MB or smaller');
      const signed = await window.GOVApi('/assets/upload-url', { method: 'POST', body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size, schoolId: metadata.schoolId }) });
      const upload = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': file.type }, body: file });
      if (!upload.ok) throw new Error('The image upload failed');
      return signed.publicUrl;
    }
  };
})();
