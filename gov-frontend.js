/* GOV production integration layer. The existing visual UI stays in index.html. */
(() => {
  const config = window.GOV_CONFIG || {};
  const apiBase = String(config.apiBase || '/api').replace(/\/$/, '');
  let clerk, flow = "signIn";
  const getClerk = async () => {
    if (!config.clerkPublishableKey || !window.Clerk) return null;
    if (!clerk) { clerk = window.Clerk; await clerk.load({ publishableKey: config.clerkPublishableKey }); }
    return clerk;
  };
  window.GOVAuth = {
    async start() { const c = await getClerk(); return c?.session || null; },
    async token() { const session = await this.start(); return session ? session.getToken() : null; },
    async signInPhone(phone) {
      const c = await getClerk(); if (!c) throw new Error('Clerk is not configured');
      flow = "signIn";
      const signIn = await c.client.signIn.create({ identifier: `+${phone.replace(/^0/, '234')}` });
      const factor = signIn.supportedFirstFactors?.find(x => x.strategy === 'phone_code');
      if (!factor) throw new Error('This phone number is not enabled for SMS sign-in');
      await c.client.signIn.prepareFirstFactor({ strategy: 'phone_code', phoneNumberId: factor.phoneNumberId });
      return c.client.signIn;
    },
    async signUpPhone(phone) {
      const c = await getClerk(); if (!c) throw new Error('Clerk is not configured');
      flow = "signUp";
      const signUp = await c.client.signUp.create({ phoneNumber: `+${phone.replace(/^0/, '234')}` });
      await c.client.signUp.preparePhoneNumberVerification();
      return signUp;
    },
    async verifyPhone(code) {
      const c = await getClerk();
      if (flow === "signUp") {
        const result = await c.client.signUp.attemptPhoneNumberVerification({ code });
        if (result.status !== "complete") throw new Error("The code could not be verified");
        await c.setActive({ session: result.createdSessionId }); return c.session;
      }
      if (!c?.client.signIn) throw new Error("Sign-in has expired; request a new code");
      const result = await c.client.signIn.attemptFirstFactor({ strategy: "phone_code", code });
      if (result.status !== "complete") throw new Error("The code could not be verified");
      await c.setActive({ session: result.createdSessionId }); return c.session;
    }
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
    async upload(file) {
      if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Only PNG, JPG, WEBP, and GIF images are supported');
      const signed = await window.GOVApi('/assets/upload-url', { method: 'POST', body: JSON.stringify({ filename: file.name, contentType: file.type }) });
      const upload = await fetch(signed.uploadUrl, { method: 'PUT', headers: { 'x-ms-blob-type': 'BlockBlob', 'content-type': file.type }, body: file });
      if (!upload.ok) throw new Error('The image upload failed');
      return signed.publicUrl;
    }
  };
})();
