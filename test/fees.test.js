const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { createService } = require('../api/service');
const memoryDb = require('../api/memory-db');
const env = { DATA_SECRET: 'x'.repeat(40), ENTRA_OWNER_USER_IDS: 'boss', APP_ORIGIN: 'https://site.example' };
const call = async (service, user, method, route, body = {}, query = {}) => {
  const r = await service.handle(method, route, { user: user ? { sub: user } : null, body, query, ip: 'test' });
  return { httpStatus: r.status, ...(r.body || {}) };
};
const KEY = 'sk_test_' + 'a'.repeat(30);
async function setup(psOk = true, extra = {}) {
  const calls = [];
  const psFetch = async (url, opts) => {
    calls.push({ url, opts });
    if (url.endsWith('/balance')) return { ok: psOk, json: async () => ({}) };
    return { ok: true, json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.com/abc' } }) };
  };
  const service = createService({ db: memoryDb(), env, blobs: {}, psFetch, ...extra });
  const state = { u: { biz: 'Fee School', sess: '2026/27', term: 'First Term' }, team: [], classes: [{ n: 'JSS 1', term: 'First Term', sess: '2026/27', subs: ['Mathematics', 'English'], stu: ['Ada Obi', 'Bola Ade'], parent: { 0: '08031234567', 1: '08039999999' } }],
    fees: { structures: {}, bursars: [], invoices: [{ id: 'INV-1', student: 'Ada Obi', className: 'JSS 1', term: 'First Term', session: '2026/27', items: [{ name: 'Tuition', amount: 50000 }, { name: 'PTA', amount: 5000 }] }],
      payments: [{ id: 'PAY-1', invoiceId: 'INV-1', amount: 15000, method: 'Cash', date: '2026-09-10', receipt: 'GOV/2026/0001' }] } };
  const put = await call(service, 'owner', 'PUT', 'state', { state }); assert.equal(put.httpStatus, 200);
  const login = await call(service, null, 'POST', 'public/student/login', { schoolId: 'fee-school', student: 'Ada Obi', phone: '08031234567' });
  return { service, calls, token: login.token, login, state, version: put.version };
}

test('result PIN selling is gone: no school fee, no PIN purchase or PIN lookup routes', async () => {
  const { service } = await setup();
  for (const [m, r] of [['POST', 'payments/initialize'], ['GET', 'payments/verify'], ['POST', 'public/pin-result']]) assert.equal((await call(service, null, m, r, {})).httpStatus, 404);
});

test('owner connects their own Paystack key; it is validated, never returned, and can be removed', async () => {
  const { service } = await setup();
  assert.equal((await call(service, 'owner', 'PUT', 'payments/paystack', { secretKey: 'nope' })).httpStatus, 400);
  const bad = await setup(false); assert.equal((await call(bad.service, 'owner', 'PUT', 'payments/paystack', { secretKey: KEY })).httpStatus, 400);
  const ok = await call(service, 'owner', 'PUT', 'payments/paystack', { secretKey: KEY });
  assert.deepEqual([ok.httpStatus, ok.connected, ok.mode, ok.last4, ok.webhookPath], [200, true, 'test', 'aaaa', 'paystack/webhook/fee-school']);
  assert.ok(!JSON.stringify(ok).includes(KEY)); assert.ok(!JSON.stringify(await call(service, 'owner', 'GET', 'me')).includes(KEY));
  assert.equal((await call(service, 'someone-else', 'PUT', 'payments/paystack', { secretKey: KEY })).httpStatus, 403);
  assert.equal((await call(service, 'owner', 'DELETE', 'payments/paystack')).connected, false);
});

test('parent pays from the student portal and the payment is recorded automatically', async () => {
  const sms = [], { service, calls, token } = await setup(true, { sms: async (to, text) => sms.push({ to, text }) });
  const before = await call(service, null, 'POST', 'public/student/fees', { token });
  assert.deepEqual([before.invoices[0].total, before.invoices[0].paid, before.invoices[0].remaining, before.canPay], [55000, 15000, 40000, false]);
  assert.equal((await call(service, null, 'POST', 'public/student/pay', { token, invoiceId: 'INV-1' })).httpStatus, 503);
  await call(service, 'owner', 'PUT', 'payments/paystack', { secretKey: KEY });
  assert.equal((await call(service, null, 'POST', 'public/student/pay', { token, invoiceId: 'INV-1', amount: 50 })).httpStatus, 400);
  assert.equal((await call(service, null, 'POST', 'public/student/pay', { token, invoiceId: 'INV-1', amount: 99999 })).httpStatus, 400);
  const pay = await call(service, null, 'POST', 'public/student/pay', { token, invoiceId: 'INV-1', amount: 20000 });
  assert.equal(pay.httpStatus, 200); assert.match(pay.authorizationUrl, /paystack/);
  const init = JSON.parse(calls.at(-1).opts.body); assert.equal(init.amount, 2000000); assert.equal(calls.at(-1).opts.headers.authorization, `Bearer ${KEY}`);
  // Not recorded until Paystack confirms with a correctly signed webhook.
  assert.equal((await call(service, null, 'POST', 'public/student/fees', { token })).invoices[0].paid, 15000);
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: pay.reference, amount: 2000000, currency: 'NGN' } });
  assert.equal(await service.schoolWebhook('fee-school', raw, 'bad'), 401);
  assert.equal(await service.schoolWebhook('fee-school', JSON.stringify({ event: 'charge.success', data: { reference: pay.reference, amount: 100, currency: 'NGN' } }), crypto.createHmac('sha512', KEY).update(JSON.stringify({ event: 'charge.success', data: { reference: pay.reference, amount: 100, currency: 'NGN' } })).digest('hex')), 200);
  assert.equal((await call(service, null, 'POST', 'public/student/fees', { token })).invoices[0].paid, 15000); // wrong amount ignored
  const sig = crypto.createHmac('sha512', KEY).update(raw).digest('hex');
  assert.equal(await service.schoolWebhook('fee-school', raw, sig), 200); assert.equal(await service.schoolWebhook('fee-school', raw, sig), 200); // idempotent
  assert.equal(sms.length, 1);
  assert.equal(sms[0].to, '2348031234567');
  assert.match(sms[0].text, /payment of ₦20,000 .* was recorded/);
  const after = await call(service, null, 'POST', 'public/student/fees', { token });
  assert.deepEqual([after.invoices[0].paid, after.invoices[0].remaining, after.invoices[0].payments.length], [35000, 20000, 2]);
  assert.equal(after.invoices[0].payments.find((p) => p.method === 'Paystack').receipt, `GOV/${new Date().getFullYear()}/ON-0001`);
  const online = await call(service, 'owner', 'GET', 'fees/online'); assert.deepEqual([online.payments.length, online.payments[0].amount], [1, 20000]);
  assert.equal(await service.schoolWebhook('other-school', raw, sig), 404);
});

test('owner-recorded office payments notify the registered parent once', async () => {
  const sms = [], { service, state, version } = await setup(true, { sms: async (to, text) => sms.push({ to, text }) });
  state.fees.payments.push({ id: 'PAY-2', invoiceId: 'INV-1', student: 'Ada Obi', className: 'JSS 1', amount: 5000, method: 'Cash', receipt: 'GOV/2027/0002', date: '2027-01-01' });
  const saved = await call(service, 'owner', 'PUT', 'state', { state, baseVersion: version });
  assert.equal(saved.httpStatus, 200);
  assert.equal(sms.length, 1);
  assert.equal(sms[0].to, '2348031234567');
  assert.match(sms[0].text, /₦5,000 .* recorded/);
  const latest = await call(service, 'owner', 'GET', 'me'); latest.state.u.tag = 'Website update';
  await call(service, 'owner', 'PUT', 'state', { state: latest.state, baseVersion: latest.version });
  assert.equal(sms.length, 1);
});

test('student portal is scoped to one school and shows a full profile with courses', async () => {
  const { service, token, login } = await setup();
  assert.equal((await call(service, null, 'POST', 'public/student/login', { schoolId: 'other-school', student: 'Ada Obi', phone: '08031234567' })).httpStatus, 404);
  assert.equal((await call(service, null, 'POST', 'public/student/login', { schoolId: 'fee-school', student: 'Ada Obi', phone: '08030000000' })).httpStatus, 404);
  const p = (await call(service, null, 'POST', 'public/student/profile', { token })).profile;
  assert.equal(p.student.name, 'Ada Obi'); assert.deepEqual(p.courses.subjects, ['Mathematics', 'English']); assert.equal(p.courses.className, 'JSS 1');
  assert.ok(login.profile.courses);
});

test('bursar account: invite, join, restricted overview, record payments that students and the owner both see', async () => {
  const { service, token } = await setup();
  assert.equal((await call(service, 'bursar-1', 'GET', 'bursar/overview')).httpStatus, 403);
  assert.equal((await call(service, 'bursar-1', 'POST', 'bursars/invite', { name: 'Bad', email: 'x@y.zz' })).httpStatus, 403);
  assert.equal((await call(service, 'owner', 'POST', 'bursars/invite', { name: 'B', email: 'nope' })).httpStatus, 400);
  const inv = await call(service, 'owner', 'POST', 'bursars/invite', { name: 'Mr Bursar', email: 'bursar@school.ng' });
  assert.equal(inv.httpStatus, 200); assert.match(inv.token, /^[a-f0-9]{48}$/);
  assert.equal((await call(service, 'owner', 'GET', 'bursars')).bursars[0].status, 'invited');
  assert.equal((await call(service, 'bursar-1', 'POST', 'bursars/accept', { schoolId: 'fee-school', token: 'wrong' })).httpStatus, 404);
  assert.equal((await call(service, 'owner', 'POST', 'bursars/accept', { schoolId: 'fee-school', token: inv.token })).httpStatus, 400);
  assert.equal((await call(service, 'bursar-1', 'POST', 'bursars/accept', { schoolId: 'fee-school', token: inv.token })).httpStatus, 200);
  assert.equal((await call(service, 'bursar-2', 'POST', 'bursars/accept', { schoolId: 'fee-school', token: inv.token })).httpStatus, 404); // single use
  const list = (await call(service, 'owner', 'GET', 'bursars')).bursars; assert.deepEqual([list.length, list[0].status], [1, 'active']);
  const ov = await call(service, 'bursar-1', 'GET', 'bursar/overview');
  assert.deepEqual([ov.school.biz, ov.bursar.name, ov.invoices.length, ov.totals.collected, ov.totals.outstanding], ['Fee School', 'Mr Bursar', 1, 15000, 40000]);
  assert.equal(ov.invoices[0].status, 'Partly paid');
  assert.equal((await call(service, 'bursar-1', 'PUT', 'state', { state: {} })).httpStatus === 200, false); // no school-wide access
  assert.equal((await call(service, 'bursar-1', 'POST', 'bursar/payments', { invoiceId: 'INV-1', amount: 99999 })).httpStatus, 400);
  const pay = await call(service, 'bursar-1', 'POST', 'bursar/payments', { invoiceId: 'INV-1', amount: 10000, method: 'Cash', reference: 'Receipt book 12', date: '2026-10-05' });
  assert.deepEqual([pay.httpStatus, pay.remaining, pay.receipt], [200, 30000, `GOV/${new Date().getFullYear()}/B-0001`]);
  const ov2 = await call(service, 'bursar-1', 'GET', 'bursar/overview');
  assert.deepEqual([ov2.totals.collected, ov2.totals.outstanding, ov2.payments.length, ov2.payments[0].method, ov2.payments[0].by, ov2.payments[0].student], [25000, 30000, 2, 'Cash', 'Mr Bursar', 'Ada Obi']);
  const st = await call(service, null, 'POST', 'public/student/fees', { token });
  assert.deepEqual([st.invoices[0].paid, st.invoices[0].remaining, st.invoices[0].payments.some((p) => p.method === 'Cash' && p.amount === 10000)], [25000, 30000, true]);
  const own = await call(service, 'owner', 'GET', 'fees/online'); assert.deepEqual([own.payments.length, own.payments[0].method, own.payments[0].by], [1, 'Cash', 'Mr Bursar']);
  assert.equal((await call(service, 'bursar-1', 'POST', 'bursars/remove', { id: list[0].id })).httpStatus, 403);
  assert.equal((await call(service, 'owner', 'POST', 'bursars/remove', { id: list[0].id })).httpStatus, 200);
  assert.equal((await call(service, 'bursar-1', 'GET', 'bursar/overview')).httpStatus, 403);
});

test('student portal returns only the one student selected by full name and parent phone', async () => {
  const { service, login, state, version } = await setup();
  assert.equal('siblings' in login.profile, false);
  state.classes[0].stu.push('Chidi Obi'); state.classes[0].parent[2] = '08031234567';
  assert.equal((await call(service, 'owner', 'PUT', 'state', { state, baseVersion: version })).httpStatus, 200);
  const again = await call(service, null, 'POST', 'public/student/login', { schoolId: 'fee-school', student: 'Ada Obi', phone: '08031234567' });
  assert.equal('siblings' in again.profile, false);
  assert.equal((await call(service, null, 'POST', 'public/student/switch', { token: again.token, student: 'Chidi Obi' })).httpStatus, 404);
  const chidi = await call(service, null, 'POST', 'public/student/login', { schoolId: 'fee-school', student: 'Chidi Obi', phone: '08031234567' });
  assert.equal(chidi.httpStatus, 200); assert.equal(chidi.profile.student.name, 'Chidi Obi');
});
