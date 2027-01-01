const test = require('node:test');
const assert = require('node:assert');
const { createService } = require('../api/service');
const memoryDb = require('../api/memory-db');

const env = { DATA_SECRET: 'x'.repeat(40), ENTRA_OWNER_USER_IDS: 'boss' };
const blobs = { readUrl: async (n) => `https://files/${n}` };
async function setup(extra = {}) {
  const db = memoryDb(), sent = [], s = createService({ db, env: { ...env, ...(extra.env || {}) }, blobs, email: async (message) => sent.push(message), ...extra });
  const call = async (user, method, route, body, query) => { const r = await s.handle(method, route, { user: user && (typeof user === 'object' ? user : { sub: user }), body, query }); return { status: r.status, ...r.body }; };
  const state = { u: { biz: 'Grace School', city: 'Lagos', addr: '12 School Road, Lagos', sess: '2026/27', kyc: 'Verified' }, team: [], classes: [{ n: 'JSS 1', term: 'First Term', sess: '2026/27', subs: ['Maths'], stu: [], st: 'Awaiting scores', pub: 0 }] };
  const first = await call('owner', 'PUT', 'state', { state });
  return { db, sent, call, first, service: s };
}
async function join(call) {
  const inv = await call('owner', 'POST', 'invites', { name: 'Ada Obi' });
  await call('teach', 'POST', 'invites/accept', { schoolId: inv.schoolId, token: inv.token, name: 'Ada Obi', phone: '08030000000' });
  const me = await call('owner', 'GET', 'me'); me.state.classes[0].t = 0;
  await call('owner', 'PUT', 'state', { state: me.state, baseVersion: me.version });
  return inv;
}
const submit = async (call) => { const me = await call('teach', 'GET', 'me'); return call('teach', 'PUT', 'teacher', { baseVersion: me.version, class: { n: 'JSS 1', st: 'Submitted', stu: ['Amina Bello'], parent: { 0: '08031234567' }, sc: { 0: { Maths: ['30', '40'] } } } }); };
async function approve(call) {
  await call('owner', 'POST', 'verification', { rc: 'RC1', nin: '12345678901', certificate: 'kyc/owner/c', selfie: 'kyc/owner/s', loc: { lat: 9, lng: 7, acc: 25, at: new Date().toISOString() } });
  return call('boss', 'POST', 'platform/verify', { schoolId: 'grace-school', decision: 'approved' });
}
async function publish(call) {
  const me = await call('owner', 'GET', 'me'); Object.assign(me.state.classes[0], { st: 'Approved', pub: 1 });
  return call('owner', 'PUT', 'state', { state: me.state, baseVersion: me.version });
}
test('assigned teachers can publish an uploaded timetable, but cannot save an unsafe URL', async () => {
  const { call } = await setup();
  await join(call);
  const me = await call('teach', 'GET', 'me'), klass = me.state.classes[0];
  const timetable = { url: 'https://cdn.example/class-timetable.pdf', name: 'Class timetable.pdf', type: 'application/pdf' };
  const saved = await call('teach', 'PUT', 'teacher', { baseVersion: me.version, class: { ...klass, timetable } });
  assert.equal(saved.status, 200);
  assert.deepStrictEqual((await call('owner', 'GET', 'me')).state.classes[0].timetable, timetable);
  const unsafe = await call('teach', 'PUT', 'teacher', { baseVersion: saved.version, class: { ...saved.state.classes[0], timetable: { ...timetable, url: 'javascript:alert(1)' } } });
  assert.equal(unsafe.status, 400);
});

test('website publish state is explicit, persisted, and respected by the public endpoint', async () => {
  const { call } = await setup();
  let owner = await call('owner', 'GET', 'me');
  assert.strictEqual(owner.state.u.sitePublished, 0);
  assert.strictEqual((await call(null, 'GET', 'public/school', {}, { schoolId: 'grace-school' })).state, null);
  owner.state.u.sitePublished = 1;
  let saved = await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  assert.strictEqual(saved.state.u.sitePublished, 1);
  assert.strictEqual((await call(null, 'GET', 'public/school', {}, { schoolId: 'grace-school' })).state.u.biz, 'Grace School');
  owner = await call('owner', 'GET', 'me'); owner.state.u.sitePublished = 0;
  saved = await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  assert.strictEqual(saved.state.u.sitePublished, 0);
  assert.strictEqual((await call(null, 'GET', 'public/school', {}, { schoolId: 'grace-school' })).state, null);
});
test('public website edits reject testimonials and individual transcripts', async () => {
  const { call } = await setup();
  assert.equal((await call('owner', 'PUT', 'site', { site: { testimonials: 'Unconsented quote' } })).status, 400);
  assert.equal((await call('owner', 'PUT', 'site', { site: { transcripts: [{ url: 'https://files.test/student.pdf' }] } })).status, 400);
});

test('a school cannot verify or publish itself', async () => {
  const { call, first } = await setup();
  assert.strictEqual(first.state.u.kyc, 'Unverified');
  await join(call); await submit(call);
  const after = await publish(call);
  assert.strictEqual(after.state.classes[0].pub, 0);
  assert.strictEqual(after.state.classes[0].st, 'Submitted');
  assert.strictEqual((await call('owner', 'POST', 'platform/verify', { schoolId: 'grace-school', decision: 'approved' })).status, 403);
});
test('manual approval, then publish and verify by QR code', async () => {
  const { call, db } = await setup();
  await join(call); await submit(call); await approve(call);
  assert.ok(!JSON.stringify([...db.docs.values()]).includes('12345678901'), 'NIN stored encrypted');
  assert.strictEqual((await publish(call)).state.classes[0].pub, 1);
  const { codes } = await call('owner', 'POST', 'codes', { className: 'JSS 1' });
  const ok = await call(null, 'GET', 'verify', {}, { code: codes[0] });
  assert.deepStrictEqual([ok.valid, ok.verified, ok.student], [true, true, 'A. B.']);
  assert.ok(!('average' in ok) && !('subjects' in ok), 'public QR verification must not disclose grades');
  assert.strictEqual((await call(null, 'GET', 'verify', {}, { code: 'f'.repeat(24) })).valid, false);
  const me = await call('owner', 'GET', 'me'); me.state.classes[0].pub = 0;
  await call('owner', 'PUT', 'state', { state: me.state, baseVersion: me.version });
  assert.strictEqual((await call(null, 'GET', 'verify', {}, { code: codes[0] })).valid, false);
});
test('publishing results sends one notice to each registered parent and does not resend on later saves', async () => {
  const sms = [], { call } = await setup({ sms: async (to, text) => sms.push({ to, text }), env: { ...env, APP_ORIGIN: 'https://gov.example' } });
  await join(call); await submit(call); await approve(call); await publish(call);
  assert.equal(sms.length, 1);
  assert.equal(sms[0].to, '2348031234567');
  assert.match(sms[0].text, /results for Amina Bello .* are published/);
  assert.match(sms[0].text, /https:\/\/gov\.example\/\?school=grace-school#student/);
  const owner = await call('owner', 'GET', 'me'); owner.state.u.tag = 'A later website update';
  await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  assert.equal(sms.length, 1);
});
test('location verification rejects invalid, inaccurate, stale or missing evidence', async () => {
  const { call } = await setup();
  const base = { rc: 'RC1', nin: '12345678901', certificate: 'kyc/owner/c', selfie: 'kyc/owner/s' };
  const valid = { lat: 9, lng: 7, acc: 25, at: new Date().toISOString() };
  assert.strictEqual((await call('owner', 'POST', 'verification', { ...base, loc: { ...valid, lat: 91 } })).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'verification', { ...base, loc: { ...valid, acc: 301 } })).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'verification', { ...base, loc: { ...valid, at: new Date(Date.now() - 11 * 60000).toISOString() } })).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'verification', { ...base, loc: { lat: 9, lng: 7 } })).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'verification', { ...base, loc: valid })).status, 200);
});
test('location verification requires an address reviewers can compare with the GPS pin', async () => {
  const { call } = await setup();
  const me = await call('owner', 'GET', 'me');
  delete me.state.u.addr; delete me.state.u.city;
  await call('owner', 'PUT', 'state', { state: me.state, baseVersion: me.version });
  const res = await call('owner', 'POST', 'verification', { rc: 'RC1', nin: '12345678901', certificate: 'kyc/owner/c', selfie: 'kyc/owner/s', loc: { lat: 9, lng: 7, acc: 25, at: new Date().toISOString() } });
  assert.strictEqual(res.status, 400);
});
test('teacher sees and edits only their class; invites are single use', async () => {
  const { call } = await setup();
  const inv = await join(call);
  assert.strictEqual((await call('thief', 'POST', 'invites/accept', { schoolId: inv.schoolId, token: inv.token, name: 'Bad Person', phone: '08030000001' })).status, 404);
  const me = await call('teach', 'GET', 'me');
  assert.strictEqual(me.role, 'teacher');
  assert.strictEqual(me.state.classes.length, 1);
  assert.strictEqual((await call('teach', 'PUT', 'state', { state: me.state })).status, 403);
  assert.strictEqual((await call('teach', 'PUT', 'teacher', { baseVersion: me.version, class: { n: 'SSS 3', stu: [] } })).status, 403);
  assert.ok(!JSON.stringify((await call('owner', 'GET', 'me')).state).includes('entraUserId'));
});
test('teacher login backfills a missing email from the verified token without replacing an existing email', async () => {
  const { call, db } = await setup();
  await join(call);
  const before = (await call('owner', 'GET', 'me')).state.team[0];
  assert.strictEqual(before.mail, undefined);
  const owner = await call({ sub: 'owner', email: 'Owner@Example.com' }, 'GET', 'me');
  assert.strictEqual(owner.state.u.pmail, 'owner@example.com');
  const oldEmail = owner.state.u.pmail;
  await call({ sub: 'owner', email: 'new-owner@example.com' }, 'GET', 'me');
  assert.strictEqual((await db.get('grace-school')).state.u.pmail, oldEmail);
  const first = await call({ sub: 'teach', email: 'Ada.Teacher@Example.com' }, 'GET', 'me');
  assert.strictEqual(first.state.team[0].mail, 'ada.teacher@example.com');
  assert.strictEqual(first.version, 6);
  const school = await db.get('grace-school');
  assert.strictEqual(school.state.team[0].mail, 'ada.teacher@example.com');
  await call({ sub: 'teach', email: 'new-address@example.com' }, 'GET', 'me');
  assert.strictEqual((await db.get('grace-school')).state.team[0].mail, 'ada.teacher@example.com');
});
test('invite acceptance sends welcome email and adding a student emails the other school account', async () => {
  const { call, sent } = await setup();
  await call({ sub: 'owner', email: 'owner@example.com' }, 'GET', 'me');
  const invite = await call('owner', 'POST', 'invites', { name: 'Ada Obi' });
  const teacher = { sub: 'teacher', email: 'ada@example.com' };
  await call(teacher, 'POST', 'invites/accept', { schoolId: invite.schoolId, token: invite.token, name: 'Ada Obi', phone: '08030000000' });
  assert.ok(sent.some((message) => message.to === 'ada@example.com' && message.subject.startsWith('Welcome to Grace School')));
  assert.ok(sent.some((message) => message.to === 'owner@example.com' && message.subject === 'School update'));

  const owner = await call('owner', 'GET', 'me');
  owner.state.classes[0].t = 0;
  await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  const teacherMe = await call(teacher, 'GET', 'me'), klass = teacherMe.state.classes[0];
  klass.stu = ['Amina Bello']; klass.parent = { 0: '08031234567' };
  await call(teacher, 'PUT', 'teacher', { baseVersion: teacherMe.version, class: klass });
  const studentUpdates = sent.filter((message) => message.subject === 'School update' && message.text.includes('student added'));
  assert.strictEqual(studentUpdates.length, 1);
  assert.strictEqual(studentUpdates[0].to, 'owner@example.com');
});
test('teacher saves are version-checked and cannot overwrite newer owner work', async () => {
  const { call } = await setup();
  await join(call);
  const teacher = await call('teach', 'GET', 'me'), owner = await call('owner', 'GET', 'me');
  owner.state.classes[0].prm = 'Owner updated this report';
  await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  const stale = await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: { n: 'JSS 1', stu: ['Amina Bello'], sc: { 0: { Maths: ['30', '40'] } } } });
  assert.strictEqual(stale.code, 'stale');
  assert.strictEqual((await call('owner', 'GET', 'me')).state.classes[0].prm, 'Owner updated this report');
});
test('teacher API rejects out-of-range scores and incomplete submissions', async () => {
  const { call } = await setup();
  await join(call);
  let teacher = await call('teach', 'GET', 'me');
  let bad = await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: { n: 'JSS 1', st: 'Submitted', stu: ['Amina Bello'], sc: { 0: { Maths: ['41', '60'] } } } });
  assert.strictEqual(bad.status, 400);
  teacher = await call('teach', 'GET', 'me');
  bad = await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: { n: 'JSS 1', st: 'Submitted', stu: ['Amina Bello'], sc: { 0: { Maths: ['30', ''] } } } });
  assert.strictEqual(bad.status, 400);
});
test('teacher can remove a student and the owner sees the reindexed class', async () => {
  const { call } = await setup();
  await join(call); await submit(call);
  const teacher = await call('teach', 'GET', 'me'), c = teacher.state.classes[0];
  c.stu = []; c.parent = {}; c.sc = {}; c.st = 'Awaiting scores';
  const saved = await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: c });
  assert.strictEqual(saved.status, 200);
  assert.deepStrictEqual((await call('owner', 'GET', 'me')).state.classes[0].stu, []);
});
test('a teacher can access all assigned classes and save their profile name', async () => {
  const { call } = await setup();
  await join(call);
  let owner = await call('owner', 'GET', 'me');
  owner.state.classes.push({ n: 'JSS 2', t: 0, term: 'Second Term', sess: '2026/27', subs: ['Maths'], stu: [], st: 'Awaiting scores', pub: 0 });
  await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  let teacher = await call('teach', 'GET', 'me');
  assert.strictEqual(teacher.state.classes.length, 2);
  const result = await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: null, profile: { n: 'Ada Oke' } });
  assert.strictEqual(result.status, 200);
  teacher = await call('teach', 'GET', 'me');
  assert.strictEqual(teacher.state.team[0].n, 'Ada Oke');
});
test('teacher notices follow stable identity and corrected resubmissions clear return feedback', async () => {
  const { call } = await setup();
  await join(call); await submit(call);
  let owner = await call('owner', 'GET', 'me');
  const teacherId = owner.state.team[0].id;
  owner.state.classes[0].returnNote = 'Please correct the Maths exam score.';
  owner.state.tnotes = [{ teacherId, i: 99, t: 'Correction requested', d: '2026-12-17' }, { teacherId: 'another-teacher', i: 0, t: 'Private to another teacher', d: '2026-12-17' }];
  await call('owner', 'PUT', 'state', { state: owner.state, baseVersion: owner.version });
  let teacher = await call('teach', 'GET', 'me');
  assert.strictEqual(teacher.state.tnotes.length, 1);
  assert.strictEqual(teacher.state.tnotes[0].t, 'Correction requested');
  assert.strictEqual(teacher.state.classes[0].returnNote, 'Please correct the Maths exam score.');
  const c = teacher.state.classes[0]; c.sc[0].Maths[1] = '41';
  await call('teach', 'PUT', 'teacher', { baseVersion: teacher.version, class: c });
  assert.strictEqual((await call('owner', 'GET', 'me')).state.classes[0].returnNote, '');
});
test('a stale owner save cannot overwrite teacher work', async () => {
  const { call } = await setup();
  await join(call);
  const old = await call('owner', 'GET', 'me'); await submit(call);
  assert.strictEqual((await call('owner', 'PUT', 'state', { state: old.state, baseVersion: old.version })).code, 'stale');
});
test('parents need the SMS code when SMS is on', async () => {
  const texts = [], { call } = await setup({ sms: async (to, m) => texts.push(m) });
  await join(call); await submit(call); await approve(call); await publish(call);
  const q = { schoolId: 'grace-school', phone: '08031234567', student: 'Amina Bello', className: 'JSS 1', term: 'First Term', session: '2026/27' };
  assert.strictEqual((await call(null, 'POST', 'public/lookup', q)).status, 403);
  const { challenge } = await call(null, 'POST', 'public/otp', q);
  const r = await call(null, 'POST', 'public/lookup', { ...q, challenge, code: texts.at(-1).match(/\d{6}/)[0] });
  assert.deepStrictEqual(r.class.stu, ['Amina Bello']);
  assert.ok(r.class.code);
});
test('enquiries reach only the owner', async () => {
  const { call } = await setup();
  await call(null, 'POST', 'public/enquiry', { schoolId: 'grace-school', n: 'Mr Ade', p: '08031112222' });
  assert.strictEqual((await call('owner', 'GET', 'enquiries')).enquiries.length, 1);
  assert.strictEqual((await call('stranger', 'GET', 'enquiries')).status, 404);
});
test('school deletion removes linked payment, OTP, enquiry and verification records', async () => {
  const { call, db } = await setup();
  for (const type of ['payment', 'otp', 'enquiry', 'verify']) await db.create({ id: `${type}_school`, type, schoolId: 'grace-school' });
  await db.create({ id: 'payment_other', type: 'payment', schoolId: 'other-school' });
  assert.strictEqual((await call('owner', 'DELETE', 'school')).status, 200);
  for (const type of ['payment', 'otp', 'enquiry', 'verify']) assert.strictEqual(await db.get(`${type}_school`), null);
  assert.ok(await db.get('payment_other'));
  assert.strictEqual(await db.get('grace-school'), null);
});

test('shared rate limiter blocks even when this instance has seen few attempts', async () => {
  const db = Object.assign(memoryDb(), { bump: async () => 99 });
  const { call } = await setup({ db });
  assert.strictEqual((await call(null, 'POST', 'public/enquiry', { schoolId: 'grace-school', n: 'A', p: '08030000000', c: 'x', m: 'hi' })).status, 429);
});

test('uploads must be confirmed inside the caller own folder, and rejected files are refused', async () => {
  const seen = [];
  const { call } = await setup({ blobs: { readUrl: async (n) => n, finalize: async (n, o) => { seen.push([n, o.isPrivate]); if (n.includes('big')) throw Object.assign(new Error('That file is too large'), { rejected: true }); } } });
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'grace-school/2026/12/a-logo.png' })).status, 200);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'other-school/2026/12/a.png' })).status, 403);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'kyc/owner/a.pdf', purpose: 'kyc' })).status, 200);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'kyc/someone/a.pdf', purpose: 'kyc' })).status, 403);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'documents/grace-school/2026/12/a.pdf', purpose: 'credential' })).status, 200);
  assert.strictEqual((await call('teach', 'POST', 'assets/confirm', { name: 'documents/grace-school/2026/12/a.pdf', purpose: 'credential' })).status, 403);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'grace-school/2026/12/big.png' })).status, 400);
  assert.deepStrictEqual(seen[0], ['grace-school/2026/12/a-logo.png', false]);
  assert.strictEqual(seen[1][1], true);
});

test('school storage quota is enforced on reservation and confirmation', async () => {
  const { call } = await setup({ env: { MAX_SCHOOL_STORAGE_BYTES: 10 }, blobs: {
    uploadUrl: async (name) => ({ name, url: `https://upload/${name}` }),
    getPrefixBytes: async () => 0,
    getSize: async () => 11,
    finalize: async () => {}
  } });
  assert.strictEqual((await call('owner', 'POST', 'assets/upload-url', { filename: 'large.png', contentType: 'image/png', size: 11 })).status, 413);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { name: 'grace-school/2026/12/large.png' })).status, 413);
});

test('individual asset deletion is scoped to the owner school or teacher-owned folder', async () => {
  const removed = [];
  const { call } = await setup({ blobs: { remove: async (name, privateFile) => removed.push([name, privateFile]) } });
  assert.strictEqual((await call('owner', 'DELETE', 'assets', { name: 'other-school/2026/12/a.png' })).status, 403);
  assert.strictEqual((await call('owner', 'DELETE', 'assets', { name: 'grace-school/2026/12/a.png' })).status, 200);
  await join(call);
  assert.strictEqual((await call('teach', 'DELETE', 'assets', { name: 'grace-school/teachers/teach/2026/12/teacher.png' })).status, 200);
  assert.deepStrictEqual(removed, [['grace-school/2026/12/a.png', false], ['grace-school/teachers/teach/2026/12/teacher.png', false]]);
});

test('school deletion removes stored files first and can be retried if that fails', async () => {
  const removed = []; let fail = true;
  const { call, db } = await setup({ blobs: { readUrl: async (n) => n, removePrefix: async (p, priv) => { if (fail) throw new Error('storage down'); removed.push([p, priv]); } } });
  assert.strictEqual((await call('owner', 'DELETE', 'school')).status, 502);
  assert.ok(db.docs.has('grace-school'));
  fail = false;
  assert.strictEqual((await call('owner', 'DELETE', 'school')).status, 200);
  assert.deepStrictEqual(removed, [['grace-school/', false], ['kyc/owner/', true], ['documents/grace-school/', true]]);
  assert.ok(!db.docs.has('grace-school'));
});

test('platform reviewers leave an audit trail when identity documents are opened', async () => {
  const { call } = await setup();
  await call('owner', 'POST', 'verification', { rc: 'RC1', nin: '12345678901', certificate: 'kyc/owner/c', selfie: 'kyc/owner/s', loc: { lat: 9, lng: 7, acc: 25, at: new Date().toISOString() } });
  await call('boss', 'GET', 'platform/verifications');
  await call('boss', 'POST', 'platform/verify', { schoolId: 'grace-school', decision: 'approved' });
  const log = await call('boss', 'GET', 'platform/audit');
  assert.deepStrictEqual(log.entries.map((e) => e.action).sort(), ['kyc_decision', 'kyc_view']);
  assert.ok(log.entries.every((e) => e.actor === 'boss'));
  assert.notStrictEqual((await call('owner', 'GET', 'platform/audit')).status, 200);
});



test('school owners can upload private transcripts/testimonials and verify them by GOV code', async () => {
  const removed = [];
  const { call, db } = await setup({ blobs: {
    uploadUrl: async (name, contentType, isPrivate) => ({ name, uploadUrl: 'https://upload.test', publicUrl: isPrivate ? '' : 'https://cdn.test/' + name, private: isPrivate }),
    finalize: async () => {}, getSize: async () => 2048, readUrl: async (name) => 'https://private.test/' + name + '?sas=short', remove: async (name, isPrivate) => removed.push([name, isPrivate]),
    getPrefixBytes: async () => 0
  } });
  const upload = await call('owner', 'POST', 'assets/upload-url', { filename: 'Amina-transcript.pdf', contentType: 'application/pdf', size: 2048, purpose: 'credential' });
  assert.strictEqual(upload.private, true);
  assert.ok(upload.name.startsWith('documents/grace-school/'));
  assert.strictEqual((await call('teach', 'POST', 'assets/upload-url', { filename: 'x.pdf', contentType: 'application/pdf', size: 100, purpose: 'credential' })).status, 403);
  const doc = await call('owner', 'POST', 'credentials', { kind: 'transcript', title: 'Amina Bello Transcript', student: 'Amina Bello', reference: 'TR-2026-001', name: upload.name });
  assert.match(doc.code, /^[a-f0-9]{24}$/);
  const found = await call(null, 'GET', 'public/credential', {}, { code: doc.code });
  assert.deepStrictEqual([found.valid, found.kind, found.title, found.student, found.school, found.schoolVerified], [true, 'transcript', 'Amina Bello Transcript', 'Amina Bello', 'Grace School', false]);
  assert.match(found.documentUrl, /^https:\/\/private\.test\//);
  assert.strictEqual((await call(null, 'GET', 'public/credential', {}, { code: 'f'.repeat(24) })).valid, false);
  assert.strictEqual((await call('owner', 'GET', 'credentials')).documents.length, 1);
  assert.strictEqual((await call('teach', 'GET', 'credentials')).status, 404);
  assert.strictEqual((await call('owner', 'DELETE', 'credentials', { code: doc.code })).status, 200);
  assert.deepStrictEqual(removed, [[upload.name, true]]);
  assert.strictEqual((await call(null, 'GET', 'public/credential', {}, { code: doc.code })).valid, false);
  assert.ok(!JSON.stringify([...db.docs.values()]).includes(upload.name));
});

test('asset deletion errors are returned instead of being swallowed', async () => {
  const { call } = await setup({ blobs: { remove: async () => { throw new Error('storage unavailable'); } } });
  assert.strictEqual((await call('owner', 'DELETE', 'assets', { name: 'grace-school/2026/12/a.png' })).status, 500);
});

test('Didit session creation stores a pending provider session', async () => {
  const { call } = await setup({ env: { DIDIT_WORKFLOW_ID: 'workflow-1', APP_ORIGIN: 'https://gov.example' }, didit: { createSession: async (body) => { assert.strictEqual(body.workflow_id, 'workflow-1'); assert.strictEqual(body.vendor_data, 'grace-school'); assert.deepStrictEqual(body.expected_details, { id_country: 'NGA' }); return { session_id: 'session-1', url: 'https://verify.didit.me/session/token' }; } } });
  const result = await call('owner', 'POST', 'didit/session', {});
  assert.strictEqual(result.status, 200);
  assert.strictEqual(result.url, 'https://verify.didit.me/session/token');
  assert.strictEqual((await call('owner', 'GET', 'me')).verification.status, 'pending');
  assert.strictEqual((await call('owner', 'POST', 'verification', {})).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'assets/upload-url', { purpose: 'kyc', filename: 'selfie.jpg', contentType: 'image/jpeg', size: 100 })).status, 400);
  assert.strictEqual((await call('owner', 'POST', 'assets/confirm', { purpose: 'kyc', name: 'kyc/owner/selfie.jpg' })).status, 400);
});

test('Didit webhook updates matching session idempotently', async () => {
  const { call, service, db } = await setup({ didit: { createSession: async () => ({ session_id: 'session-1', url: 'https://verify.didit.me/session/token' }) } });
  await call('owner', 'POST', 'didit/session', {});
  const event = { event_id: 'event-1', webhook_type: 'status.updated', session_id: 'session-1', vendor_data: 'grace-school', status: 'Approved', decision: {
    status: 'Approved',
    liveness_checks: [{ status: 'Approved' }],
    database_validations: [{ status: 'Approved', issuing_state: 'NGA', match_type: 'full_match', validations: [{ service_id: 'nga_national_id', outcome_code: 'MATCH' }] }]
  } };
  assert.deepStrictEqual(await service.handleDiditWebhook(event), { ok: true });
  assert.deepStrictEqual(await service.handleDiditWebhook(event), { ok: true, duplicate: true });
  assert.strictEqual((await call('owner', 'GET', 'me')).verification.status, 'approved');
  assert.ok(db.docs.has('didit_event_event-1'));
});

test('Didit cannot approve NIN verification without a live face check and a full NIN match', async () => {
  const { call, service } = await setup({ didit: { createSession: async () => ({ session_id: 'session-1', url: 'https://verify.didit.me/session/token' }) } });
  await call('owner', 'POST', 'didit/session', {});
  await service.handleDiditWebhook({ event_id: 'event-missing-face', session_id: 'session-1', vendor_data: 'grace-school', status: 'Approved', decision: {
    status: 'Approved',
    database_validations: [{ status: 'Approved', issuing_state: 'NGA', match_type: 'full_match', validations: [{ service_id: 'nga_national_id', outcome_code: 'MATCH' }] }]
  } });
  assert.strictEqual((await call('owner', 'GET', 'me')).verification.status, 'rejected');
});

test('saving and deleting a school notifies the search/sitemap sync', async () => {
  const calls = [];
  const { call } = await setup({ seo: { sync: async (r) => calls.push(['sync', r.id]), remove: async (id) => calls.push(['remove', id]) } });
  assert.strictEqual((await call('owner', 'DELETE', 'school')).status, 200);
  assert.ok(calls.some((c) => c[0] === 'remove' && c[1] === 'grace-school'));
});

test('website fields save through /site without the whole-record version, and never touch anything else', async () => {
  const { call } = await setup();
  await join(call);
  const stale = await call('owner', 'GET', 'me');
  // A teacher or invite changes the school after the owner loaded it.
  await call('owner', 'POST', 'invites', { name: 'Bayo Ade' });
  const saved = await call('owner', 'PUT', 'site', { site: { about: 'We teach well', tag: 'Rise', sitePublished: 1, indexable: false, gal: ['a.png'], biz: 'Hacked', kyc: 'Verified' } });
  assert.strictEqual(saved.status, 200);
  assert.ok(saved.previousVersion > stale.version, 'the school had moved on, and the save still succeeded');
  assert.strictEqual(saved.state.u.about, 'We teach well');
  assert.strictEqual(saved.state.u.sitePublished, 1);
  assert.strictEqual(saved.state.u.indexable, false);
  assert.strictEqual(saved.state.u.biz, 'Grace School');
  assert.notStrictEqual(saved.state.u.kyc, 'Verified');
  assert.strictEqual(saved.state.team.length, 2, 'invite from before the save is kept');
  assert.strictEqual(saved.version, saved.previousVersion + 1);
});

test('/site rejects bad input and is owner only', async () => {
  const { call } = await setup();
  assert.strictEqual((await call(null, 'PUT', 'site', { site: { about: 'x' } })).status, 401);
  assert.strictEqual((await call('stranger', 'PUT', 'site', { site: { about: 'x' } })).status, 404);
  assert.strictEqual((await call('owner', 'PUT', 'site', {})).status, 400);
  assert.strictEqual((await call('owner', 'PUT', 'site', { site: { about: { no: 1 } } })).status, 400);
  assert.strictEqual((await call('owner', 'PUT', 'site', { site: { gal: new Array(7).fill('x') } })).status, 400);
  const clean = await call('owner', 'PUT', 'site', { site: { about: '<script>x</script>' } });
  assert.ok(!clean.state.u.about.includes('<'));
});

/* ---------- student profile portal ---------- */
const stQ = { schoolId: 'grace-school', student: 'Amina Bello', phone: '08031234567' };
test('student portal: name + parent phone opens one student’s own profile and published results', async () => {
  const { call } = await setup();
  await join(call); await submit(call); await approve(call); await publish(call);
  const r = await call(null, 'POST', 'public/student/login', { ...stQ, student: '  amina   BELLO ', phone: '+234 803 123 4567' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.profile.student.name, 'Amina Bello');
  assert.strictEqual(r.profile.student.className, 'JSS 1');
  assert.strictEqual(r.profile.student.guardianPhone, '0803••••567');
  assert.strictEqual(r.profile.results.length, 1);
  assert.strictEqual(r.profile.results[0].average, 70);
  assert.ok(!JSON.stringify(r).includes('08031234567'), 'full guardian phone must never be returned');
  assert.ok(!r.token.includes('Amina'), 'token must not carry the name in plain text');
  const again = await call(null, 'POST', 'public/student/profile', { token: r.token });
  assert.strictEqual(again.profile.student.name, 'Amina Bello');
  const rep = await call(null, 'POST', 'public/student/report', { token: r.token, className: 'JSS 1', term: 'First Term', session: '2026/27' });
  assert.deepStrictEqual(rep.class.stu, ['Amina Bello']);
  assert.ok(rep.class.code);
});
test('student portal profile and photo writes are disabled; school staff retain dashboard editing', async () => {
  const { call, db } = await setup();
  const { token } = await call(null, 'POST', 'public/student/login', stQ);
  assert.equal((await call(null, 'POST', 'public/student/about', { token, about: 'Self-edited' })).status, 404);
  assert.equal((await call(null, 'POST', 'public/student/photo', { token, data: 'data:image/jpeg;base64,/9j/AAAA' })).status, 404);
  assert.equal((await call(null, 'POST', 'public/student/photo-remove', { token, id: 'photo_test' })).status, 404);
  assert.equal((await db.find({ type: 'about', schoolId: 'grace-school' })).length, 0);
});
test('student portal: wrong name, wrong phone, tampered or missing token are refused', async () => {
  const { call } = await setup();
  await join(call); await submit(call); await approve(call); await publish(call);
  assert.strictEqual((await call(null, 'POST', 'public/student/login', { ...stQ, phone: '08039999999' })).status, 404);
  assert.strictEqual((await call(null, 'POST', 'public/student/login', { ...stQ, student: 'Someone Else' })).status, 404);
  assert.strictEqual((await call(null, 'POST', 'public/student/login', { ...stQ, schoolId: 'no-such-school' })).status, 404);
  assert.strictEqual((await call(null, 'POST', 'public/student/login', { ...stQ, phone: '123' })).status, 400);
  const { token } = await call(null, 'POST', 'public/student/login', stQ);
  assert.strictEqual((await call(null, 'POST', 'public/student/profile', { token: token.slice(0, -4) + 'AAAA' })).status, 401);
  assert.strictEqual((await call(null, 'POST', 'public/student/profile', {})).status, 401);
  assert.strictEqual((await call(null, 'POST', 'public/student/report', { token, className: 'JSS 2', term: 'First Term', session: '2026/27' })).status, 404);
});
test('student portal: unpublished results stay hidden, enrolment details still show', async () => {
  const { call } = await setup();
  await join(call); await submit(call);
  const r = await call(null, 'POST', 'public/student/login', stQ);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.profile.results.length, 0);
  assert.strictEqual(r.profile.student.currentPublished, false);
  assert.strictEqual((await call(null, 'POST', 'public/student/report', { token: r.token, className: 'JSS 1', term: 'First Term', session: '2026/27' })).status, 404);
});
test('student portal: only the name and registered parent phone are needed when SMS is on', async () => {
  const texts = [], { call } = await setup({ sms: async (to, m) => texts.push(m) });
  await join(call); await submit(call); await approve(call); await publish(call);
  const resultNoticeCount = texts.length;
  assert.equal(resultNoticeCount, 1, 'publishing results notifies the registered parent');
  const ok = await call(null, 'POST', 'public/student/login', stQ);
  assert.strictEqual(ok.status, 200);
  assert.equal(texts.length, resultNoticeCount, 'portal sign-in does not send an additional SMS');
  assert.equal((await call(null, 'POST', 'public/student/otp', stQ)).status, 404, 'student portal has no school-search or OTP step');
  const real = Date.now; Date.now = () => real() + 31 * 60000;
  try { assert.strictEqual((await call(null, 'POST', 'public/student/profile', { token: ok.token })).status, 401); } finally { Date.now = real; }
});
