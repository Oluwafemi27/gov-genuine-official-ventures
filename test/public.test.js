const test = require('node:test');
const assert = require('node:assert');
const pub = require('../api/public');
const state = { u: { biz: 'Grace School', nin: '1', sig: 's', sess: '2026/27', sitePublished: 1, testimonials: 'Legacy quote', transcripts: [{ url: 'https://files/private.pdf' }] }, enq: [{ p: '0801' }], archives: [{ n: 'JSS 1', stu: ['Old Pupil'], parent: { 0: '08099999999' }, pub: 1 }],
  classes: [{ n: 'JSS 1', pub: 1, term: 'First Term', subs: ['Maths'], stu: ['Amina Bello', 'Tobi A'], parent: { 0: '0803 123 4567', 1: '08055555555' }, sc: { 0: { Maths: ['30', '40'] }, 1: { Maths: ['40', '50'] } } }] };
const q = { phone: '+2348031234567', student: ' amina  bello ', className: 'JSS 1', term: 'First Term', session: '2026/27' };

test('public website leaks no names, phones or identity data', () => {
  const out = JSON.stringify(pub.publicSite(state));
  for (const secret of ['Amina', 'Old Pupil', '0803', '0809', '"nin"', '"sig"', 'enq', 'archives']) assert.ok(!out.includes(secret), secret);
});
test('public school pages do not expose legacy testimonial or transcript uploads', () => {
  const out = JSON.stringify(pub.publicSite(state));
  assert.ok(!out.includes('Legacy quote'));
  assert.ok(!out.includes('private.pdf'));
});
test('school list only includes schools with published results', () => {
  assert.strictEqual(pub.directoryEntry('grace', state).name, 'Grace School');
  assert.strictEqual(pub.directoryEntry('x', { u: { biz: 'X' }, classes: [] }), null);
});
test('public school data is opt-in and legacy missing publication flags stay private', () => {
  assert.strictEqual(pub.publicSite({ u: { biz: 'Draft school' }, classes: [] }), null);
  assert.strictEqual(pub.publicSite({ u: { biz: 'Draft school', sitePublished: 0 }, classes: [] }), null);
  assert.strictEqual(pub.publicSite({ u: { biz: 'Live school', sitePublished: 1 }, classes: [] }).u.biz, 'Live school');
});
test('lookup needs the registered phone', () => {
  assert.strictEqual(pub.lookupByPhone(state, q).length, 1);
  assert.strictEqual(pub.lookupByPhone(state, { ...q, phone: '08055555555' }).length, 0);
});
test('report has one student and the true position', () => {
  const [m] = pub.lookupByPhone(state, q), r = pub.report(state, m.c, m.k);
  assert.deepStrictEqual(r.class.stu, ['Amina Bello']);
  assert.strictEqual(r.class.position, 2);
  assert.ok(!JSON.stringify(r).includes('Tobi'));
});

test('visit counting: published schools only, repeat visitor counted once, owner reads only their own', async () => {
  const { createService } = require('../api/service');
  const db = require('../api/memory-db')(), service = createService({ db, env: { DATA_SECRET: 'd'.repeat(40) }, blobs: {} });
  const call = (method, route, sub, body, ip = '') => service.handle(method, route, { user: sub ? { sub } : null, body, ip });
  const made = await call('PUT', 'state', 'owner1', { state: { u: { biz: 'Count School', sitePublished: 1 } }, baseVersion: 0 });
  const schoolId = made.body.state.u.schoolId;
  await call('POST', 'public/visit', null, { schoolId, page: 'site', device: 'mobile' }, '10.0.0.1');
  await call('POST', 'public/visit', null, { schoolId, page: 'news', device: 'mobile' }, '10.0.0.1');
  await call('POST', 'public/visit', null, { page: 'landing' }, '10.0.0.2');
  assert.strictEqual((await call('POST', 'public/visit', null, { schoolId: 'no-such-school', page: 'site' })).body.counted, false);
  assert.strictEqual((await call('POST', 'public/visit', null, { schoolId, page: '__proto__' })).status, 400);
  const out = (await call('GET', 'analytics/visits', 'owner1')).body.days;
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].views, 2);
  assert.strictEqual(out[0].uniques, 1);
  assert.deepStrictEqual(out[0].pages, { site: 1, news: 1 });
  assert.ok(!('seen' in out[0]), 'visitor codes never leave the server');
  assert.strictEqual((await call('GET', 'analytics/visits', null)).status, 401);
  assert.strictEqual((await call('GET', 'platform/visits', 'owner1')).status, 403);
});
