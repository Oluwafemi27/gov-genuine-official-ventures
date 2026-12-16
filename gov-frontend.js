/* GOV production integration layer. The UI remains in index.html; this file replaces browser-local persistence. */
(() => {
  const config = window.GOV_CONFIG || {};
  const apiBase = config.apiBase || '/api';
  let clerk;
  window.GOVAuth = {
    async start() {
      if (!config.clerkPublishableKey || !window.Clerk) return null;
      if (!clerk) { clerk = window.Clerk; await clerk.load({ publishableKey: config.clerkPublishableKey }); }
      return clerk.session;
    },
    async token() { const session = await this.start(); return session ? session.getToken() : null; }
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
    async save(state) { const schoolId = String(state?.u?.schoolId || state?.u?.biz || '').trim(); if (!schoolId) return; await window.GOVApi('/state', { method: 'PUT', body: JSON.stringify(state) }); },
    async startPayment(payload) { return window.GOVApi('/payments/initialize', { method: 'POST', body: JSON.stringify(payload) }); },
    async upload(file) {
      const signed = await window.GOVApi('/assets/upload-url', { method: 'POST', body: JSON.stringify({ filename: file.name, contentType: file.type }) });
      await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': file.type }, body: file });
      return signed.publicUrl;
    }
  };
})();
