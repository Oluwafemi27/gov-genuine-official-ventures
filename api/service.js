// All GOV business rules. Storage, SMS, blobs and payments are injected so this runs in tests without Azure.
const crypto = require('crypto');
const pub = require('./public');
const pdfq = require('./pdf-questions');

const now = () => new Date().toISOString();
const safeId = (v) => String(v || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
const fail = (status, error, code) => { throw Object.assign(new Error(error), { status, code, expose: true }); };
const KYC = { approved: 'Verified', pending: 'Pending', rejected: 'Unverified', unverified: 'Unverified' };
const TEACHER_FIELDS = ['parent', 'adm', 'age', 'sex', 'att', 'aff', 'skill', 'height', 'weight', 'sc', 'cm', 'bill', 'readiness', 'promoted', 'timetable'];
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

function validateTeacherClass(data, current, submitting) {
  if (!Array.isArray(data.stu) || data.stu.length > 200 || data.stu.some((s) => typeof s !== 'string' || !s.trim() || s.trim().length > 100)) fail(400, 'Use a valid class list with no more than 200 named students');
  const names = data.stu.map((s) => pub.norm(s));
  if (new Set(names).size !== names.length) fail(400, 'A student name appears more than once in this class');
  const subjects = new Set(current.subs || []), scores = data.sc || {};
  if (data.timetable && typeof data.timetable === 'object') {
    let url;
    try { url = new URL(data.timetable.url); } catch { fail(400, 'Upload a valid timetable file'); }
    if (!['http:', 'https:'].includes(url.protocol) || !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(data.timetable.type) || typeof data.timetable.name !== 'string' || data.timetable.name.length > 120) fail(400, 'Upload a valid timetable file');
  }
  if (!scores || typeof scores !== 'object' || Array.isArray(scores)) fail(400, 'Scores must be a student score map');
  for (const [studentKey, subjectScores] of Object.entries(scores)) {
    if (!/^\d+$/.test(studentKey) || +studentKey >= data.stu.length || !subjectScores || typeof subjectScores !== 'object' || Array.isArray(subjectScores)) fail(400, 'Scores do not match the current class list');
    for (const [subject, pair] of Object.entries(subjectScores)) {
      if (!subjects.has(subject) || !Array.isArray(pair) || pair.length !== 2) fail(400, 'Scores do not match the class curriculum');
      for (const [part, value] of pair.entries()) {
        if (value === '' || value === null || value === undefined) continue;
        const score = Number(value), max = part === 0 ? 40 : 60;
        if (!Number.isFinite(score) || score < 0 || score > max) fail(400, `Enter a valid ${part === 0 ? 'CA' : 'exam'} score from 0 to ${max}`);
      }
    }
  }
  if (submitting && data.stu.some((_, i) => (current.subs || []).some((subject) => {
    const pair = scores[i]?.[subject];
    return !Array.isArray(pair) || pair.length !== 2 || pair.some((v) => v === '' || v === null || v === undefined);
  }))) fail(400, 'Enter every CA and exam score before submitting results');
}

const seoLib = require('./seo');
function createService({ db, env, sms, blobs, didit, seo, pdfText, ocr, email, psFetch: psFetchImpl }) {
  const syncSeo = async (r) => { if (!seo) return; try { await seo.sync(r); } catch (e) { console.error('seo sync failed', e.message); } };
  const secret = () => { if (!env.DATA_SECRET || env.DATA_SECRET.length < 32) fail(503, 'DATA_SECRET is not configured'); return env.DATA_SECRET; };
  const mac = (v) => crypto.createHmac('sha256', secret()).update(v).digest('hex');
  const encrypt = (text) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret()).digest(), iv), body = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64'); };
  const decrypt = (data) => { const b = Buffer.from(data, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret()).digest(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
  const isPlatform = (user) => String(env.ENTRA_OWNER_USER_IDS || '').split(',').map((x) => x.trim()).filter(Boolean).includes(user.sub);
  const needPlatform = (user) => { if (!isPlatform(user)) fail(403, 'GOV platform owner access required'); };
  const statusOf = (r) => r.verification?.status || 'unverified';
  const diditStatus = (status) => ({ Approved: 'approved', Declined: 'rejected', Abandoned: 'rejected', Expired: 'rejected', 'Kyc Expired': 'rejected', 'In Review': 'pending', 'In Progress': 'pending', Resubmitted: 'pending', 'Awaiting User': 'pending', 'Not Started': 'pending' }[String(status || '')] || 'pending');
  const diditApprovalChecks = (decision) => {
    const liveness = Array.isArray(decision?.liveness_checks) && decision.liveness_checks.some((check) => String(check.status || '').toLowerCase() === 'approved');
    const nin = Array.isArray(decision?.database_validations) && decision.database_validations.some((check) => {
      const services = Array.isArray(check.validations) ? check.validations : [];
      const nationalId = check.service_id === 'nga_national_id' || services.some((service) => service.service_id === 'nga_national_id' && service.outcome_code === 'MATCH');
      return nationalId && String(check.status || '').toLowerCase() === 'approved' && check.issuing_state === 'NGA' && check.match_type === 'full_match';
    });
    return liveness && nin;
  };

  // Best-effort, per instance. Add Front Door WAF rate rules as well.
  const hits = new Map();
  const limit = async (key, max, minutes = 15) => { const t = Date.now(), a = (hits.get(key) || []).filter((x) => t - x < minutes * 60000); a.push(t); if (hits.size > 10000) hits.clear(); hits.set(key, a); if (a.length > max) fail(429, 'Too many attempts. Please try again later.');
    // Shared counter (Cosmos) so limits hold across scaled-out instances; the per-instance count above is the fallback.
    if (db.bump) { let n = 0; try { n = await db.bump(key, minutes * 60000); } catch { /* shared counter unavailable */ } if (n > max) fail(429, 'Too many attempts. Please try again later.'); }
  };
  const audit = (user, action, schoolId, extra = {}) => db.upsert({ id: `audit_${crypto.randomUUID()}`, type: 'audit', action, actor: user.sub, schoolId, at: now(), ...extra });

  const school = async (id) => { const r = id && await db.get(safeId(id)); return r && r.type === 'school' ? r : null; };
  const owned = async (user) => (await db.find({ type: 'school', ownerId: user.sub }))[0] || null;
  const needOwned = async (user) => (await owned(user)) || fail(404, 'Set up your school first');
  const teaching = async (user) => { for (const r of await db.findByTeacher(user.sub)) { const i = (r.state.team || []).findIndex((m) => m.entraUserId === user.sub); if (i >= 0) return { record: r, index: i }; } return null; };
  const validEmail = (value) => {
    const email = String(value || '').trim().toLowerCase().slice(0, 120);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
  };
  const accountEmail = (user) => {
    return validEmail(user.email);
  };
  // Re-read and retry when another device saved first.
  async function mutate(id, change) {
    for (let i = 0; i < 4; i++) {
      const record = await school(id) || fail(404, 'School not found');
      const before = seo ? seoLib.fingerprint(record) : '';
      const result = await change(record);
      record.version = (record.version || 0) + 1; record.updatedAt = now();
      try { await db.replace(record); if (seo && seoLib.fingerprint(record) !== before) await syncSeo(record); return { record, result }; } catch (e) { if (e.code !== 412) throw e; }
    }
    return fail(409, 'The school is busy. Please try again.', 'busy');
  }
  const notify = (state, text, by) => { const d = now().slice(0, 16).replace('T', ' '); state.notifs = [{ t: text, d, r: 0 }, ...(state.notifs || [])].slice(0, 100); state.log = [{ t: text, d, by }, ...(state.log || [])].slice(0, 200); };
  const sendEmail = async (message) => {
    if (!email || !message.to) return;
    try { await email(message); }
    catch (e) { console.error('transactional email failed', e.message); }
  };
  const sendOwnerEmail = async (record, subject, text) => {
    const to = validEmail(record.state.u?.pmail);
    if (to) await sendEmail({ to, subject, text: `${record.state.u?.biz || 'Your school'}\n\n${text}` });
  };
  const sendSchoolUpdate = async (record, text, actorId) => {
    const recipients = new Set();
    const ownerEmail = validEmail(record.state.u?.pmail);
    if (record.ownerId !== actorId && ownerEmail) recipients.add(ownerEmail);
    for (const member of record.state.team || []) {
      const address = validEmail(member.mail);
      if (member.joined && member.entraUserId !== actorId && address) recipients.add(address);
    }
    const origin = String(env.APP_ORIGIN || '').split(/[\s,]+/)[0].replace(/\/$/, '');
    const content = `${record.state.u?.biz || 'Your school'} update\n\n${text}\n\nSign in to GOV${origin ? `: ${origin}/#login` : '.'}`;
    await Promise.all([...recipients].map((to) => sendEmail({ to, subject: 'School update', text: content })));
  };
  const countAddedStudents = (before, after) => (after.classes || []).reduce((count, current) => {
    const key = (c) => `${c.n}|${c.term || ''}|${c.sess || ''}`;
    const previous = (before.classes || []).find((c) => key(c) === key(current));
    const existing = new Set((previous?.stu || []).map(pub.norm));
    return count + (current.stu || []).filter((name) => !existing.has(pub.norm(name))).length;
  }, 0);

  const publicMember = ({ tok, tokHash, entraUserId, ...m }) => m;
  function ownerState(record) {
    const s = record.state;
    return { ...s, u: { ...s.u, kyc: KYC[statusOf(record)] }, team: (s.team || []).map(publicMember) };
  }
  function teacherState(record, index) {
    const s = record.state, u = s.u || {}, fields = ['schoolId', 'biz', 'city', 'addr', 'wa', 'tag', 'logo', 'sig', 'stampImg', 'rt', 'term', 'sess', 'opened', 'nxt'];
    const member = (s.team || [])[index];
    return {
      u: { ...Object.fromEntries(fields.map((k) => [k, u[k]])), kyc: KYC[statusOf(record)], done: 1 },
      team: (s.team || []).map((m, i) => (i === index ? publicMember(m) : { n: m.n, r: m.r, joined: m.joined })),
      classes: (s.classes || []).filter((c) => c.t === index), archives: [], deals: [], docs: [], notifs: [], log: [],
      tnotes: (s.tnotes || []).filter((x) => x.teacherId ? x.teacherId === member?.id : x.i === index),
    };
  }
  const view = (record) => ({ state: ownerState(record), version: record.version, verification: { status: statusOf(record), reason: record.verification?.reason || '' } });

  // Publishing and signing need GOV approval. Anything already published stays as it was.
  function enforce(next, previous, status) {
    if (status === 'approved') return;
    const key = (c) => `${c.n}|${c.term || ''}|${c.sess || ''}`;
    const before = [...(previous?.classes || []), ...(previous?.archives || [])];
    const had = (c, test) => before.some((p) => key(p) === key(c) && test(p));
    for (const c of [...(next.classes || []), ...(next.archives || [])]) {
      if (c.pub && !had(c, (p) => p.pub)) c.pub = 0;
      if (c.st === 'Approved' && !had(c, (p) => p.st === 'Approved')) c.st = 'Submitted';
    }
  }

  const routes = {};
  const add = (method, route, access, fn) => { routes[`${method} ${route}`] = { method, route, access, fn }; };

  add('GET', 'me', 'user', async ({ user }) => {
    const base = { uid: user.sub, isOwner: isPlatform(user) };
    let mine = await owned(user);
    const email = accountEmail(user), validEmail = !!email;
    if (mine) {
      if (validEmail && !String(mine.state.u?.pmail || '').trim()) {
        const { record } = await mutate(mine.id, (r) => {
          const profile = r.state.u = r.state.u || {};
          if (!String(profile.pmail || '').trim()) profile.pmail = email;
        });
        mine = record;
      }
      return { ...base, role: 'owner', ...view(mine) };
    }
    let t = await teaching(user);
    if (t && validEmail && !String(t.record.state.team[t.index].mail || '').trim()) {
      const { record } = await mutate(t.record.id, (r) => {
        const member = (r.state.team || []).find((m) => m.entraUserId === user.sub);
        if (member && !String(member.mail || '').trim()) member.mail = email;
      });
      const index = (record.state.team || []).findIndex((m) => m.entraUserId === user.sub);
      if (index >= 0) t = { record, index };
    }
    if (t) return { ...base, role: 'teacher', teacherIndex: t.index, state: teacherState(t.record, t.index), version: t.record.version };
    if (await bursarDoc(user)) return { ...base, role: null, bursar: true, state: null, version: 0 };
    return { ...base, role: null, state: null, version: 0 };
  });

  add('POST', 'notifications/read', 'user', async ({ user }) => {
    const mine = await needOwned(user);
    const { record } = await mutate(mine.id, (r) => {
      r.state.notifs = (r.state.notifs || []).map((notification) => ({ ...notification, r: 1 }));
    });
    return { version: record.version };
  });

  add('PUT', 'state', 'user', async ({ user, body }) => {
    const incoming = pub.clean(body.state || {}), mine = await owned(user);
    const id = mine ? mine.id : safeId(incoming.u?.biz);
    if (!id || !incoming.u?.biz) fail(400, 'Enter the school name');
    if (!mine && await teaching(user)) fail(403, 'This account is a teacher account');
    if (!mine && await db.get(id)) fail(409, 'A school with this name is already registered. Add your area to the name.', 'taken');
    if (mine && body.baseVersion !== mine.version) fail(409, 'This school changed on another device. The latest copy has been loaded.', 'stale');
    const { isOwner, sess, as, jt, kc, ...rest } = incoming;
    const state = { ...rest, u: { ...rest.u, schoolId: id, sitePublished: rest.u?.sitePublished === 1 ? 1 : 0 }, classes: rest.classes || [], archives: rest.archives || [] };
    if (!String(state.u.pmail || '').trim() && accountEmail(user)) state.u.pmail = accountEmail(user);
    delete state.u.entraUserId; delete state.u.teamMemberIds;
    const old = mine?.state || {};
    // Teacher identity belongs to the server.
    state.team = (state.team || []).map((m) => { const p = (old.team || []).find((x) => x.id && x.id === m.id), { tok, tokHash, entraUserId, joined, ...safe } = m; return p ? { ...safe, tokHash: p.tokHash, entraUserId: p.entraUserId, joined: p.joined } : { ...safe, joined: 0 }; });
    let verification = mine?.verification;
    if (verification?.status === 'approved' && (old.u?.sig && state.u.sig !== old.u.sig || state.u.biz !== old.u?.biz)) verification = { ...verification, status: 'pending', reason: 'Name or signature changed', submittedAt: now() };
    enforce(state, old, verification?.status);
    const classKey = (c) => `${c.n}|${c.term || ''}|${c.sess || ''}`;
    const published = (state.classes || []).filter((c) => c.pub && !(old.classes || []).some((p) => classKey(p) === classKey(c) && p.pub));
    for (const c of published) notify(state, `${c.n} results for ${c.term || state.u.term || 'this term'} ${c.sess || state.u.sess || ''} were published`, state.u.own || state.u.biz);
    const knownPayments = new Set((old.fees?.payments || []).map((p) => p.id).filter(Boolean));
    const newManualPayments = mine ? (state.fees?.payments || []).filter((p) => p.id && !knownPayments.has(p.id) && !p.voided && Number(p.amount) > 0) : [];
    state.u.kyc = KYC[verification?.status || 'unverified'];
    const addedStudents = countAddedStudents(old, state);
    const studentUpdate = addedStudents ? `${addedStudents} student${addedStudents === 1 ? '' : 's'} added to the school register` : '';
    if (Buffer.byteLength(JSON.stringify(state)) > Number(env.MAX_STATE_BYTES || 1800000)) fail(413, 'This school record is too large. Remove older reports and try again.');
    let record;
    if (mine) {
      record = { ...mine, state, verification, version: mine.version + 1, updatedAt: now() };
      try { await db.replace(record); } catch (e) { if (e.code === 412) fail(409, 'This school changed on another device. The latest copy has been loaded.', 'stale'); throw e; }
    } else {
      record = { id, type: 'school', ownerId: user.sub, version: 1, updatedAt: now(), state };
      await db.create(record);
    }
    if (seo && seoLib.fingerprint(record) !== seoLib.fingerprint(mine)) await syncSeo(record);
    if (studentUpdate) await sendSchoolUpdate(record, studentUpdate, user.sub);
    for (const c of published) {
      const update = `${c.n} results were published`;
      await sendSchoolUpdate(record, update, user.sub);
      await sendPublishedResultsSms(record, c);
    }
    for (const payment of newManualPayments) await sendPaymentSms(record, payment.student, payment.className, payment.amount, payment.receipt || payment.id);
    return view(record);
  });

  // Website content has its own route so editing it never competes with teachers saving results.
  // It touches only these fields, never the version check, classes, team or verification.
  const SITE_TEXT = ['city', 'addr', 'mail', 'wa', 'tag', 'about', 'est', 'mission', 'vals', 'pmsg', 'prin', 'fac', 'adm', 'ann', 'hours', 'ig', 'fb', 'staff', 'req', 'fees', 'ev', 'news', 'logo', 'cover', 'tpl', 'rt', 'rfee'];
  add('PUT', 'site', 'user', async ({ user, body }) => {
    const mine = await needOwned(user), patch = pub.clean(body.site && typeof body.site === 'object' && !Array.isArray(body.site) ? body.site : fail(400, 'Send the website fields to save'));
    if ('testimonials' in patch || 'transcripts' in patch) fail(400, 'Testimonials and individual transcripts are private records. Use the GOV Verified records area instead of the public website.');
    for (const k of SITE_TEXT) if (patch[k] !== undefined && (typeof patch[k] !== 'string' || patch[k].length > 20000)) fail(400, `The ${k} field is not valid`);
    if (patch.gal !== undefined && (!Array.isArray(patch.gal) || patch.gal.length > 6 || patch.gal.some((g) => typeof g !== 'string'))) fail(400, 'The photo gallery is not valid');
    if (patch.spic !== undefined && (!patch.spic || typeof patch.spic !== 'object' || Array.isArray(patch.spic))) fail(400, 'The staff photos are not valid');
    const { record, result } = await mutate(mine.id, (r) => {
      const u = r.state.u = r.state.u || {}, before = r.version;
      for (const k of [...SITE_TEXT, 'gal', 'spic']) if (patch[k] !== undefined) u[k] = patch[k];
      if (patch.sitePublished !== undefined) u.sitePublished = patch.sitePublished === 1 ? 1 : 0;
      if (patch.indexable !== undefined) u.indexable = patch.indexable !== false;
      if (Buffer.byteLength(JSON.stringify(r.state)) > Number(env.MAX_STATE_BYTES || 1800000)) fail(413, 'This school record is too large. Remove older reports and try again.');
      return before;
    });
    return { ...view(record), previousVersion: result };
  });

  add('DELETE', 'school', 'user', async ({ user }) => {
    const mine = await needOwned(user);
    if (blobs.removePrefix) {
      try { await blobs.removePrefix(`${mine.id}/`, false); await blobs.removePrefix(`kyc/${safeId(user.sub)}/`, true); await blobs.removePrefix(`documents/${mine.id}/`, true); }
      catch (e) { await db.upsert({ id: `cleanup_${mine.id}`, type: 'cleanup', schoolId: mine.id, status: 'failed', at: now() }); throw Object.assign(new Error('We could not remove all school files yet. Nothing was deleted. Please try again.'), { expose: true, status: 502 }); }
    }
    for (const type of ['verify', 'credential', 'enquiry', 'payment', 'otp', 'visit']) for (const d of await db.find({ type, schoolId: mine.id })) await db.remove(d.id);
    await db.remove(mine.id);
    if (seo) { try { await seo.remove(mine.id); } catch (e) { console.error('seo remove failed', e.message); } }
    return { ok: true };
  });

  // Teacher accounts
  add('POST', 'invites', 'user', async ({ user, body }) => {
    const mine = await needOwned(user), token = crypto.randomBytes(18).toString('base64url');
    const { record, result } = await mutate(mine.id, (r) => {
      r.state.team = r.state.team || [];
      let m = body.memberId && r.state.team.find((x) => x.id === body.memberId);
      // Teachers added before accounts existed have no id yet.
      if (!m && body.name) { m = r.state.team.find((x) => !x.id && x.n === body.name); if (m) m.id = crypto.randomUUID(); }
      if (!m) { const n = pub.clean(String(body.name || '').trim()).slice(0, 80); if (n.length < 2) fail(400, 'Enter the teacher’s name'); m = { id: crypto.randomUUID(), n, p: '', r: 'Class teacher', joined: 0 }; r.state.team.push(m); }
      if (m.joined) fail(400, 'This teacher has already joined');
      m.tokHash = sha(token); m.invitedAt = now();
      return m.id;
    });
    return { token, memberId: result, schoolId: record.id, ...view(record) };
  });
  const invited = (record, token) => (record?.state.team || []).find((m) => m.tokHash && m.tokHash === sha(token) && !m.joined && Date.now() - Date.parse(m.invitedAt) < 7 * 864e5);
  add('POST', 'invites/info', 'none', async ({ body, ip }) => {
    await limit(`invite:${ip}`, 40);
    const r = await school(body.schoolId), m = invited(r, body.token) || fail(404, 'This invite is not valid or has expired. Ask the school owner for a new link.');
    return { school: r.state.u.biz, name: m.n };
  });
  add('POST', 'invites/accept', 'user', async ({ user, body }) => {
    if (await owned(user)) fail(400, 'This account already owns a school. Sign in with a different email.');
    if (await teaching(user)) fail(400, 'This account is already a teacher at a school');
    const { record } = await mutate(body.schoolId, (r) => {
      const m = invited(r, body.token) || fail(404, 'This invite is not valid or has expired');
      const name = pub.clean(String(body.name || '').trim()).slice(0, 80), phone = String(body.phone || '').replace(/\D/g, '');
      if (name.length < 3) fail(400, 'Enter your full name');
      if (!/^0\d{10}$/.test(phone)) fail(400, 'Enter an 11-digit phone number starting with 0');
      const memberEmail = accountEmail(user);
      Object.assign(m, { n: name, p: phone, joined: now().slice(0, 10), entraUserId: user.sub, ...(memberEmail ? { mail: memberEmail } : {}) }); delete m.tokHash;
      notify(r.state, `${name} joined as a teacher`, name);
    });
    const member = (record.state.team || []).find((m) => m.entraUserId === user.sub);
    if (member?.mail) await sendEmail({ to: member.mail, subject: `Welcome to ${record.state.u.biz} on GOV`, text: `Welcome, ${member.n}!\n\nYour teacher account has joined ${record.state.u.biz} on GOV. Sign in here: ${String(env.APP_ORIGIN || '').split(/[\s,]+/)[0].replace(/\/$/, '')}/#login` });
    await sendSchoolUpdate(record, `${member?.n || 'A teacher'} joined the school team`, user.sub);
    return { ok: true };
  });
  add('PUT', 'teacher', 'user', async ({ user, body }) => {
    const t = await teaching(user) || fail(403, 'Teacher access required');
    const data = pub.clean(body.class || null), profile = pub.clean(body.profile || {});
    let update = '', studentUpdate = '';
    const { record } = await mutate(t.record.id, (r) => {
      if (body.baseVersion !== r.version) fail(409, 'The school changed while you were editing. Your changes were not saved; the latest copy will be loaded.', 'stale');
      const i = r.state.team.findIndex((m) => m.entraUserId === user.sub); if (i < 0) fail(403, 'Teacher access required');
      const me = r.state.team[i];
      if (profile.n !== undefined) { const name = String(profile.n).trim(); if (name.length < 3 || name.length > 80) fail(400, 'Enter a full name between 3 and 80 characters'); me.n = pub.clean(name); }
      for (const k of ['mail', 'sub', 'bio', 'pic']) if (profile[k] !== undefined) me[k] = String(profile[k]).slice(0, 600);
      if (!data) return;
      const c = (r.state.classes || []).find((x) => x.n === data.n && x.t === i) || fail(403, 'This class is not assigned to you');
      const previousStudents = new Set((c.stu || []).map(pub.norm));
      const added = data.stu.filter((name) => !previousStudents.has(pub.norm(name))).length;
      const changed = JSON.stringify([...TEACHER_FIELDS, 'stu'].map((k) => c[k] || null)) !== JSON.stringify([...TEACHER_FIELDS, 'stu'].map((k) => data[k] || null));
      const submitting = data.st === 'Submitted' && (c.st !== 'Submitted' || changed);
      if ((c.st === 'Approved' || c.pub) && (changed || submitting)) fail(409, 'These results are already signed. Ask the school owner to return them.', 'locked');
      if (!changed && !submitting) return;
      validateTeacherClass(data, c, submitting);
      c.stu = data.stu.map((s) => s.trim());
      for (const k of TEACHER_FIELDS) if (data[k] !== undefined) c[k] = data[k];
      if (added) { studentUpdate = `${added} student${added === 1 ? '' : 's'} added to the school register`; notify(r.state, studentUpdate, me.n); }
      if (submitting) { c.st = 'Submitted'; c.returnNote = ''; update = `${me.n} submitted the ${c.n} results`; notify(r.state, update, me.n); }
    });
    if (studentUpdate) await sendSchoolUpdate(record, studentUpdate, user.sub);
    if (update) await sendSchoolUpdate(record, update, user.sub);
    return { teacherIndex: t.index, state: teacherState(record, t.index), version: record.version };
  });

  // Didit-hosted identity verification. Configure DIDIT_API_KEY and DIDIT_WORKFLOW_ID to enable it.
  add('POST', 'didit/session', 'user', async ({ user }) => {
    if (!didit) fail(503, 'Didit verification is not configured');
    const mine = await needOwned(user);
    const callback = env.DIDIT_CALLBACK_URL || `${String(env.APP_ORIGIN || '').split(/[\s,]+/)[0].replace(/\/$/, '')}/?didit=1`;
    const session = await didit.createSession({
      workflow_id: env.DIDIT_WORKFLOW_ID,
      vendor_data: mine.id,
      callback,
      callback_method: 'both',
      metadata: { schoolId: mine.id, ownerId: user.sub },
      language: env.DIDIT_LANGUAGE || 'en',
      expected_details: { id_country: 'NGA' }
    });
    await mutate(mine.id, (r) => {
      r.verification = { ...(r.verification || {}), provider: 'didit', diditSessionId: session.session_id, status: 'pending', submittedAt: now() };
      r.state.u.kyc = KYC.pending;
    });
    return { url: session.url, sessionId: session.session_id };
  });

  // Manual verification for the GOV Verified badge
  add('POST', 'verification', 'user', async ({ user, body }) => {
    if (didit) fail(400, 'Use Didit to verify your NIN and complete the live face check. Do not upload identity photos.');
    const mine = await needOwned(user), rc = pub.clean(String(body.rc || '').trim()).slice(0, 40), nin = String(body.nin || '').replace(/\D/g, '');
    const folder = `kyc/${safeId(user.sub)}/`, ok = (n) => typeof n === 'string' && n.startsWith(folder) && !n.includes('..');
    if (!rc || nin.length !== 11 || !ok(body.certificate)) fail(400, 'Add the CAC number and certificate, and an 11-digit NIN/BVN');
    const locInput = body.loc || {}, lat = Number(locInput.lat), lng = Number(locInput.lng), acc = Number(locInput.acc), capturedAt = Date.parse(locInput.at || '');
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) fail(400, 'Capture a valid school location using your device');
    if (!Number.isFinite(acc) || acc < 0 || acc > 300) fail(400, 'Capture the school location again with accuracy of 300 metres or better');
    if (!Number.isFinite(capturedAt) || capturedAt > Date.now() + 120000 || Date.now() - capturedAt > 10 * 60000) fail(400, 'Capture the school location again; location evidence must be less than 10 minutes old');
    if (!String(mine.state.u?.addr || mine.state.u?.city || '').trim()) fail(400, 'Add the school address or city before submitting location verification');
    const loc = { lat, lng, acc, at: new Date(capturedAt).toISOString() };
    const { record } = await mutate(mine.id, (r) => {
      if (r.verification?.status === 'approved') fail(400, 'Your school is already verified');
      r.verification = { status: 'pending', submittedAt: now(), rc, nin: encrypt(nin), certificate: body.certificate, selfie: body.selfie, loc };
      r.state.u.kyc = 'Pending';
    });
    return view(record);
  });
  add('GET', 'platform/verifications', 'user', async ({ user }) => {
    needPlatform(user);
    const list = (await db.find({ type: 'school' })).filter((r) => statusOf(r) === 'pending');
    for (const r of list) await audit(user, 'kyc_view', r.id);
    return { schools: await Promise.all(list.map(async (r) => { const v = r.verification; return { id: r.id, name: r.state.u.biz, address: r.state.u.addr || r.state.u.city || '', owner: r.state.u.own || '', rc: v.rc || '', nin: v.nin ? decrypt(v.nin) : '', loc: v.loc, reason: v.reason || '', submittedAt: v.submittedAt, signature: r.state.u.sig || '', certificate: v.certificate ? await blobs.readUrl(v.certificate) : '', selfie: v.selfie ? await blobs.readUrl(v.selfie) : '' }; })) };
  });
  add('POST', 'platform/verify', 'user', async ({ user, body }) => {
    needPlatform(user);
    if (!['approved', 'rejected'].includes(body.decision)) fail(400, 'Choose approve or reject');
    const reason = pub.clean(String(body.reason || '').trim()).slice(0, 300);
    if (body.decision === 'rejected' && !reason) fail(400, 'Give a reason for rejecting');
    await audit(user, 'kyc_decision', String(body.schoolId || ''), { decision: body.decision });
    const { record } = await mutate(body.schoolId, (r) => {
      if (r.ownerId === user.sub && !env.ALLOW_SELF_APPROVAL) fail(403, 'You cannot approve your own school');
      r.verification = { ...(r.verification || {}), status: body.decision, reason, reviewedBy: user.sub, reviewedAt: now() };
      r.state.u.kyc = KYC[body.decision];
      notify(r.state, body.decision === 'approved' ? 'Your school is now GOV Verified' : `Verification rejected: ${reason}`, 'GOV');
    });
    await sendSchoolUpdate(record, body.decision === 'approved' ? 'Your school is now GOV Verified' : `Verification rejected: ${reason}`, user.sub);
    return { ok: true };
  });
  add('POST', 'platform/seo/rebuild', 'user', async ({ user }) => { needPlatform(user); if (!seo) fail(503, 'SEO not configured'); return seo.rebuildAll(); });
  add('GET', 'platform/overview', 'user', async ({ user }) => {
    needPlatform(user);
    const schools = (await db.find({ type: 'school' })).map((r) => {
      const classes = r.state.classes || [];
      return { id: r.id, school: r.state.u?.biz || '', classes: classes.length, students: classes.reduce((n, c) => n + (c.stu || []).length, 0), staff: (r.state.team || []).length, status: statusOf(r), updatedAt: r.updatedAt };
    });
    const sum = (key) => schools.reduce((n, x) => n + x[key], 0);
    const totals = { schools: schools.length, students: sum('students'), staff: sum('staff'), classes: sum('classes'), verified: schools.filter((x) => x.status === 'approved').length };
    totals.users = totals.schools + totals.staff + totals.students;
    const states = (await db.find({ type: 'school' })).map((r) => r.state);
    totals.parents = new Set(states.flatMap((st) => (st.classes || []).flatMap((c) => Object.values(c.parent || {})))).size;
    totals.publishedClasses = states.reduce((n, st) => n + (st.classes || []).filter((c) => c.pub).length, 0);
    totals.cbtTests = (await db.find({ type: 'cbt_exam' })).length;
    totals.pending = schools.filter((x) => x.status === 'pending').length;
    const from = lagosDay(29);
    totals.views30 = (await db.find({ type: 'visit' })).filter((d) => d.day >= from).reduce((n, d) => n + d.views, 0);
    return { schools, totals };
  });

  /* ---------- visits to public pages ----------
     One small document per school per day. No cookie and no stored address: unique visitors are estimated from a
     keyed hash that includes the day, so the same person cannot be followed from one day to the next. */
  const VISIT_PAGES = ['landing', 'portal', 'site', 'about', 'academics', 'admissions', 'life', 'news', 'contact', 'results', 'student'];
  const lagosDay = (ago = 0) => new Date(Date.now() + 3600000 - ago * 86400000).toISOString().slice(0, 10);
  add('POST', 'public/visit', 'none', async ({ body, ip }) => {
    await limit(`visit:${ip}`, 200);
    const page = VISIT_PAGES.includes(body.page) ? body.page : fail(400, 'Unknown page'), device = body.device === 'desktop' ? 'desktop' : 'mobile';
    let key = '_gov';
    if (body.schoolId) { const r = await school(safeId(body.schoolId)); if (!r || r.state.u?.sitePublished !== 1) return { counted: false }; key = r.id; }
    const day = lagosDay(), id = `visit_${key}_${day}`, who = ip ? mac(`visit|${day}|${key}|${ip}|${device}`).slice(0, 12) : '';
    for (let i = 0; i < 6; i++) {
      const old = await db.get(id);
      const d = old || { id, type: 'visit', schoolId: key, day, views: 0, uniques: 0, pages: {}, devices: {}, seen: [], ttl: 400 * 86400 };
      d.views += 1; d.pages[page] = (d.pages[page] || 0) + 1; d.devices[device] = (d.devices[device] || 0) + 1;
      if (who && !d.seen.includes(who) && d.seen.length < 5000) { d.seen.push(who); d.uniques += 1; }
      try { if (old) await db.replace(d); else await db.create(d); return { counted: true }; } catch (e) { if (e.code !== 412 && e.code !== 409) throw e; }
    }
    return { counted: false };
  });
  const visitRows = async (where) => { const from = lagosDay(89); return (await db.find({ type: 'visit', ...where })).filter((d) => d.day >= from).map(({ schoolId, day, views, uniques, pages, devices }) => ({ schoolId, day, views, uniques, pages, devices })); };
  add('GET', 'analytics/visits', 'user', async ({ user }) => { const mine = await needOwned(user); return { today: lagosDay(), days: await visitRows({ schoolId: mine.id }) }; });
  add('GET', 'platform/visits', 'user', async ({ user }) => {
    needPlatform(user);
    const names = Object.fromEntries((await db.find({ type: 'school' })).map((r) => [r.id, r.state.u?.biz || r.id]));
    return { today: lagosDay(), days: (await visitRows({})).map((d) => ({ ...d, school: d.schoolId === '_gov' ? 'GOV home and result pages' : names[d.schoolId] || d.schoolId })) };
  });

  add('GET', 'platform/audit', 'user', async ({ user }) => {
    needPlatform(user);
    return { entries: (await db.find({ type: 'audit' })).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100) };
  });

  // CBT result sheets carry their own codes, checked against the live attempts.
  async function cbtCode(e, attemptId = '') {
    const code = mac(['cbt', e.schoolId, e.id, attemptId].join('|')).slice(0, 24);
    await db.upsert({ id: `verify_${code}`, type: 'verify', kind: 'cbt', schoolId: e.schoolId, examId: e.id, attemptId });
    return code;
  }
  const redactStudent = (name) => String(name || '').trim().split(/\s+/).filter(Boolean).map((part) => `${part[0].toUpperCase()}.`).join(' ');
  async function cbtVerify(r, doc) {
    const e = await db.get(doc.examId);
    if (!e || e.schoolId !== r.id) return { valid: false };
    const rows = (await db.find({ type: 'cbt_attempt', examId: e.id })).filter((a) => a.status === 'submitted' && (!doc.attemptId || a.id === doc.attemptId));
    if (!rows.length) return { valid: false };
    return { valid: true, kind: 'cbt', verified: statusOf(r) === 'approved', school: r.state.u.biz, title: e.title, className: e.classId, subject: e.subject,
      student: doc.attemptId ? redactStudent(rows[0].student) : '', submittedAt: doc.attemptId ? rows[0].submittedAt || '' : '', resultCount: rows.length };
  }

  // QR codes: an unguessable reference that is always checked against the live record.
  const describe = (c, state) => ({ className: c.n, term: c.term || state.u.term || 'First Term', session: c.sess || state.u.sess || '2026/27' });
  async function issue(record, c, student) {
    const d = describe(c, record.state), code = mac([record.id, d.className, d.term, d.session, pub.norm(student)].join('|')).slice(0, 24);
    await db.upsert({ id: `verify_${code}`, type: 'verify', schoolId: record.id, ...d, student });
    return code;
  }
  add('POST', 'codes', 'user', async ({ user, body }) => {
    const mine = await owned(user), t = mine ? null : await teaching(user), r = mine || t?.record || fail(403, 'Sign in as the school');
    const c = pub.signedSets(r.state).find((x) => x.n === body.className && (body.term === undefined || (x.term || '') === body.term) && (body.session === undefined || (x.sess || '') === body.session) && (mine || x.t === t.index));
    if (!c) return { codes: {} };
    return { codes: Object.fromEntries(await Promise.all(c.stu.map(async (s, k) => [k, await issue(r, c, s)]))) };
  });
  add('GET', 'verify', 'none', async ({ query, ip }) => {
    await limit(`verify:${ip}`, 60);
    const code = String(query.code || ''), doc = /^[a-f0-9]{24}$/.test(code) && await db.get(`verify_${code}`), r = doc && await school(doc.schoolId);
    if (r && doc.kind) return cbtVerify(r, doc);
    const m = r && pub.findStudent(r.state, doc, pub.signedSets)[0];
    if (!m) return { valid: false };
    // Signed but not published, or since withdrawn: say so, and show no scores.
    if (!m.c.pub) return { valid: false, unpublished: true };
    return { valid: true, verified: statusOf(r) === 'approved', school: r.state.u.biz, student: redactStudent(m.s), ...describe(m.c, r.state), signedOn: m.c.ad || '' };
  });

  async function handleDiditWebhook(body) {
    const eventId = String(body.event_id || '');
    if (!eventId) fail(400, 'Missing Didit event id');
    if (await db.get(`didit_event_${eventId}`)) return { ok: true, duplicate: true };
    const schoolId = safeId(body.vendor_data || body.metadata?.schoolId || body.metadata?.school_id);
    const r = await school(schoolId);
    if (r && body.session_id && r.verification?.diditSessionId === body.session_id) {
      const remoteStatus = body.status || body.decision?.status;
      let mapped = diditStatus(remoteStatus);
      if (mapped === 'approved' && !diditApprovalChecks(body.decision || body)) mapped = 'rejected';
      let update = '';
      const { record } = await mutate(r.id, (current) => {
        current.verification = { ...(current.verification || {}), provider: 'didit', diditSessionId: body.session_id, status: mapped, reason: mapped === 'rejected' && String(remoteStatus || '').toLowerCase() === 'approved' ? 'Didit must confirm a full Nigerian NIN match and a live face check' : '', diditStatus: String(remoteStatus || ''), updatedAt: now() };
        current.state.u.kyc = KYC[mapped];
        if (mapped === 'approved') { update = 'Your school is now GOV Verified'; notify(current.state, update, 'Didit'); }
        if (mapped === 'rejected') { update = current.verification.reason ? `Didit verification was not approved. ${current.verification.reason}.` : 'Didit verification was not approved. Please review and resubmit.'; notify(current.state, update, 'Didit'); }
      });
      if (update) await sendSchoolUpdate(record, update, null);
    }
    await db.create({ id: `didit_event_${eventId}`, type: 'didit_event', eventId, schoolId, at: now(), ttl: 86400 });
    return { ok: true };
  }

  // Public pages
  add('GET', 'public/map', 'none', async () => ({ schools: (await db.find({ type: 'school' })).map(seoLib.mapEntry).filter(Boolean) }));
  add('GET', 'public/schools', 'none', async () => ({ schools: (await db.find({ type: 'school' })).map((r) => pub.directoryEntry(r.id, r.state)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)), otp: !!sms }));
  add('GET', 'public/school', 'none', async ({ query }) => { let r = query.schoolId ? await school(query.schoolId) : null; if (!r && query.slug) { r = (await db.find({ type: 'school' })).find(x => x.state && x.state.u && (x.id === query.slug || pub.slugify(x.state.u.biz) === query.slug)) || null; } if (!r) return { state: null }; const s = pub.publicSite(r.state); if (!s) return { state: null, unpublished: true, otp: !!sms }; s.u.schoolId = r.id; s.u.kyc = KYC[statusOf(r)]; return { state: s, otp: !!sms }; });
  const NOMATCH = 'No published result matches these details. Check them or contact the school office.';
  const report = async (r, m) => { const out = pub.report(r.state, m.c, m.k); out.school.kyc = KYC[statusOf(r)]; out.class.code = await issue(r, m.c, m.s); return out; };
  const otpKey = (b) => [safeId(b.schoolId), pub.norm(b.student), pub.norm(b.className), pub.norm(b.term), pub.norm(b.session), String(b.phone || '').replace(/\D/g, '').slice(-10)].join('|');
  add('POST', 'public/otp', 'none', async ({ body, ip }) => {
    if (!sms) fail(400, 'SMS codes are not switched on');
    const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
    await limit(`otp:${phone}`, 3, 60); await limit(`otpip:${ip}`, 10, 60);
    const challenge = crypto.randomBytes(16).toString('hex'), r = await school(body.schoolId), m = r ? pub.lookupByPhone(r.state, body) : [];
    if (m.length === 1) {
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      await db.upsert({ id: `otp_${challenge}`, type: 'otp', schoolId: safeId(body.schoolId), key: mac(otpKey(body)), codeHash: mac(challenge + code), expires: Date.now() + 10 * 60000, tries: 0, ttl: 900 });
      await sms(`234${phone}`, `Your GOV result code is ${code}. It expires in 10 minutes.`);
    }
    return { challenge };
  });
  add('POST', 'public/lookup', 'none', async ({ body, ip }) => {
    await limit(`look:${safeId(body.schoolId)}:${pub.norm(body.student)}`, 8); await limit(`lookip:${ip}`, 40);
    const r = await school(body.schoolId);
    if (sms) {
      const d = /^[a-f0-9]{32}$/.test(body.challenge || '') && await db.get(`otp_${body.challenge}`);
      if (!d || d.expires < Date.now() || d.tries >= 5 || d.key !== mac(otpKey(body))) fail(403, 'That code is wrong or has expired');
      if (d.codeHash !== mac(body.challenge + String(body.code || ''))) { await db.upsert({ ...d, tries: d.tries + 1 }); fail(403, 'That code is wrong or has expired'); }
      await db.remove(d.id);
    }
    const m = r ? pub.lookupByPhone(r.state, body) : [];
    if (m.length !== 1) fail(404, NOMATCH);
    return report(r, m[0]);
  });
  // Student profile portal: school-scoped full name + the guardian phone on the school register.
  // The browser holds an encrypted, expiring token; it names no one in plain text and the profile is rebuilt from the school record on every request.
  const STUDENT_NOMATCH = 'We could not match those details to a student on this school’s register. Check the full name and the parent phone number the school has on file.';
  const phone10 = (v) => String(v || '').replace(/\D/g, '').slice(-10);
  const parentPhone = (v) => {
    const digits = String(v || '').replace(/\D/g, '');
    const ten = digits.startsWith('234') && digits.length === 13 ? digits.slice(3) : digits.startsWith('0') && digits.length === 11 ? digits.slice(1) : '';
    return /^\d{10}$/.test(ten) ? `234${ten}` : '';
  };
  const sendSmsNotice = async (recipients, text) => {
    if (!sms) return;
    await Promise.all([...new Set(recipients.filter(Boolean))].map(async (to) => {
      try { await sms(to, text); }
      catch (e) { console.error('parent SMS notification failed', e.message); }
    }));
  };
  const sendPublishedResultsSms = async (record, c) => {
    const recipients = new Map();
    (c.stu || []).forEach((student, i) => {
      const to = parentPhone((c.parent || {})[i]);
      if (to) recipients.set(to, [...(recipients.get(to) || []), student]);
    });
    const origin = String(env.APP_ORIGIN || '').split(/[\s,]+/)[0].replace(/\/$/, '');
    const link = origin ? ` ${origin}/?school=${encodeURIComponent(record.id)}#student` : '';
    await Promise.all([...recipients].map(([to, students]) => sendSmsNotice([to],
      `${record.state.u.biz}: results for ${students.join(', ').slice(0, 70)} (${c.n}, ${c.term || 'term'} ${c.sess || ''}) are published.${link}`)));
  };
  const sendPaymentSms = async (record, student, className, amount, receipt) => {
    const students = [...(record.state.classes || []), ...(record.state.archives || [])]
      .filter((c) => !className || c.n === className)
      .filter((c) => (c.stu || []).some((name) => pub.norm(name) === pub.norm(student)));
    const recipients = students.flatMap((c) => (c.stu || []).flatMap((name, i) => pub.norm(name) === pub.norm(student) ? [parentPhone((c.parent || {})[i])] : []));
    await sendSmsNotice(recipients, `${record.state.u.biz}: payment of ₦${Number(amount).toLocaleString('en-NG')} for ${student} was recorded. Receipt ${receipt}.`);
  };
  const studentToken = (sid, student, phone) => encrypt(JSON.stringify({ v: 1, sid, student: pub.norm(student), phone: phone10(phone), exp: Date.now() + 30 * 60000 }));
  const studentSession = async (body, ip) => {
    let d = null; try { d = JSON.parse(decrypt(String(body.token || ''))); } catch { /* tampered or not a token */ }
    if (!d || d.v !== 1 || !(d.exp > Date.now())) fail(401, 'Your session has ended. Please sign in again.', 'expired');
    await limit(`stsess:${d.sid}:${d.student}`, 120); await limit(`stsessip:${ip}`, 200);
    const r = await school(d.sid), matches = r ? pub.studentMatches(r.state, d) : [];
    if (!matches.length) fail(401, 'Your session has ended. Please sign in again.', 'expired');
    return { r, who: d, matches };
  };
  const aboutId = (who) => `about_${who.sid}_${mac(`about|${who.sid}|${who.student}|${who.phone}`).slice(0, 24)}`;
  const ABOUT = { about: 500, hobbies: 200, favourite: 200, achievements: 200, phone: 20, email: 100, address: 200, guardian: 100, state: 80, dob: 10 };
  const aboutOf = async (who) => { const d = await db.get(aboutId(who)); return Object.fromEntries(Object.keys(ABOUT).map((k) => [k, d?.[k] || ''])); };
  const myPhotos = async (who) => (await db.find({ type: 'photo', schoolId: who.sid })).filter((x) => x.owner === aboutId(who)).map(({ id, data, status }) => ({ id, data, status }));
  add('POST', 'public/student/photos', 'none', async ({ body, ip }) => ({ photos: await myPhotos((await studentSession(body, ip)).who) }));
  const reviewItems = async (user) => {
    const ctx = await cbtTeacher(user), classes = ctx.record.state.classes || [];
    const mine = (x) => ctx.owner || classes.some((c) => c.n === x.className && c.t === ctx.teacherIndex);
    const list = async (type) => (await db.find({ type, schoolId: ctx.record.id })).filter(mine);
    return { photos: await list('photo'), abouts: (await list('about')).filter((x) => Object.keys(ABOUT).some((k) => x[k])) };
  };
  add('GET', 'review', 'user', async ({ user }) => reviewItems(user));
  add('POST', 'review', 'user', async ({ user, body }) => {
    const items = await reviewItems(user), kind = body.kind === 'photo' ? 'photos' : 'abouts', item = items[kind].find((x) => x.id === body.id);
    if (!item) fail(404, 'That item is not in your review list.');
    if (body.action === 'remove') await db.remove(item.id);
    else if (body.action === 'approve' && kind === 'photos') await db.upsert({ ...item, status: 'approved' });
    else fail(400, 'Unknown action');
    return reviewItems(user);
  });
  add('POST', 'public/student/login', 'none', async ({ body, ip }) => {
    const sid = safeId(body.schoolId);
    if (!sid || pub.norm(body.student).length < 3 || phone10(body.phone).length < 10) fail(400, 'Enter the student’s full name and the parent phone number.');
    await limit(`stlogin:${sid}:${pub.norm(body.student)}`, 8); await limit(`stloginip:${ip}`, 40);
    const r = await school(sid);
    const matches = r ? pub.studentMatches(r.state, body) : [];
    if (!matches.length) fail(404, STUDENT_NOMATCH);
    const profile = pub.studentProfile(r.state, matches); profile.school.kyc = KYC[statusOf(r)];
    profile.about = await aboutOf({ sid, student: pub.norm(body.student), phone: phone10(body.phone) });
    return { token: studentToken(sid, body.student, body.phone), profile };
  });
  add('POST', 'public/student/profile', 'none', async ({ body, ip }) => {
    const { r, who, matches } = await studentSession(body, ip), profile = pub.studentProfile(r.state, matches); profile.school.kyc = KYC[statusOf(r)];
    profile.about = await aboutOf(who);
    return { profile };
  });
  add('POST', 'public/student/report', 'none', async ({ body, ip }) => {
    const { r, who } = await studentSession(body, ip), m = pub.studentReportMatch(r.state, who, { className: body.className, term: body.term, session: body.session });
    if (!m) fail(404, 'That report is not published for this student.');
    return report(r, m);
  });

  // School-issued testimonials and transcripts remain private in Blob Storage.
  // Anonymous verification requires the unguessable GOV code and returns a short-lived read link.
  add('POST', 'credentials', 'user', async ({ user, body }) => {
    const r = await needOwned(user), kind = String(body.kind || ''), title = pub.clean(String(body.title || '').trim()).slice(0, 120);
    const student = pub.clean(String(body.student || '').trim()).slice(0, 100), reference = pub.clean(String(body.reference || '').trim()).slice(0, 80), name = String(body.name || '');
    if (!['testimonial', 'transcript'].includes(kind)) fail(400, 'Choose testimonial or transcript');
    if (title.length < 2) fail(400, 'Enter a document title');
    if (!name.startsWith(`documents/${r.id}/`) || name.includes('..') || !blobs.getSize) fail(400, 'Upload a valid document first');
    let size = 0; try { size = await blobs.getSize(name, true); } catch { fail(400, 'Uploaded document was not found. Please upload it again.'); }
    if (!(size > 0) || size > Number(env.MAX_UPLOAD_BYTES || 10485760)) fail(400, 'Uploaded document is empty or too large');
    const code = crypto.randomBytes(12).toString('hex'), record = { id: `credential_${code}`, type: 'credential', code, schoolId: r.id, kind, title, student, reference, name, issuedAt: pub.clean(String(body.issuedAt || '').trim()).slice(0, 40), createdAt: now() };
    await db.create(record);
    return { code, kind, title, student, reference, issuedAt: record.issuedAt };
  });
  add('GET', 'credentials', 'user', async ({ user }) => {
    const r = await needOwned(user), documents = await db.find({ type: 'credential', schoolId: r.id });
    return { documents: documents.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(({ code, kind, title, student, reference, issuedAt, createdAt }) => ({ code, kind, title, student, reference, issuedAt, createdAt })) };
  });
  add('DELETE', 'credentials', 'user', async ({ user, body }) => {
    const r = await needOwned(user), code = String(body.code || ''), d = /^[a-f0-9]{24}$/.test(code) && await db.get(`credential_${code}`);
    if (!d || d.type !== 'credential' || d.schoolId !== r.id) fail(404, 'Verification document not found');
    if (d.name) await blobs.remove(d.name, true);
    await db.remove(d.id);
    return { ok: true };
  });
  add('GET', 'public/credential', 'none', async ({ query, ip }) => {
    await limit(`credential:${ip}`, 40);
    const code = String(query.code || ''), d = /^[a-f0-9]{24}$/.test(code) && await db.get(`credential_${code}`), r = d && await school(d.schoolId);
    if (!d || d.type !== 'credential' || !r) return { valid: false };
    const documentUrl = d.name && blobs.readUrl ? await blobs.readUrl(d.name) : '';
    return { valid: true, kind: d.kind, title: d.title, student: d.student || '', reference: d.reference || '', issuedAt: d.issuedAt || '', school: r.state.u.biz, schoolVerified: statusOf(r) === 'approved', documentUrl };
  });
  add('POST', 'public/enquiry', 'none', async ({ body, ip }) => {
    await limit(`enq:${ip}`, 5, 60);
    const r = await school(body.schoolId) || fail(404, 'School not found');
    const f = (k, n) => pub.clean(String(body[k] || '').trim()).slice(0, n), name = f('n', 80), phone = String(body.p || '').replace(/\D/g, '').slice(0, 15);
    if (name.length < 2 || phone.length < 10) fail(400, 'Enter your name and a valid phone number');
    await db.create({ id: `enquiry_${crypto.randomUUID()}`, type: 'enquiry', schoolId: r.id, name, phone, level: f('c', 60), message: f('m', 600), createdAt: now() });
    return { ok: true };
  });
  add('GET', 'enquiries', 'user', async ({ user }) => { const mine = await needOwned(user); return { enquiries: (await db.find({ type: 'enquiry', schoolId: mine.id })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100).map(({ id, name, phone, level, message, createdAt }) => ({ id, name, phone, level, message, createdAt })) }; });

  // Computer-based tests (CBT). This module is intentionally free for schools for now.
  // The browser is never trusted for time, scoring, access, or answer keys.
  const CBT_FREE = true;
  const cbtId = (prefix) => `${prefix}_${crypto.randomUUID()}`;
  const cbtClean = (v, max = 20000) => pub.clean(String(v ?? '').trim()).slice(0, max);
  const cbtIso = (v, fallback) => { const d = v ? new Date(v) : new Date(fallback || Date.now()); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
  const cbtExamCode = () => crypto.randomBytes(4).toString('hex').toUpperCase();
  const cbtPin = () => String(crypto.randomInt(100000, 1000000));
  const cbtHash = (v) => mac(`cbt|${v}`);
  const cbtTeacher = async (user, classId) => {
    const mine = await owned(user);
    if (mine) return { record: mine, owner: true, teacherIndex: null };
    const t = await teaching(user);
    if (!t) fail(403, 'Teacher access required');
    if (classId !== undefined && classId !== null && !(t.record.state.classes || []).some((c) => c.n === classId && c.t === t.index)) fail(403, 'This class is not assigned to you');
    return { record: t.record, owner: false, teacherIndex: t.index };
  };
  const cbtExam = async (id) => { const x = await db.get(String(id)); return x && x.type === 'cbt_exam' ? x : null; };
  const cbtQuestion = async (id) => { const x = await db.get(String(id)); return x && x.type === 'cbt_question' ? x : null; };
  const cbtClass = (r, id) => (r.state.classes || []).find((c) => c.n === id) || fail(404, 'Class not found');
  const cbtQuestionPublic = (q) => ({ id: q.id, type: q.type, text: q.text, options: q.options, marks: q.marks, imageRef: q.imageRef || '' });
  const cbtTeacherQuestion = (q) => ({ ...cbtQuestionPublic(q), subject: q.subject, classId: q.classId || '', answer: q.answer, createdAt: q.createdAt });
  const cbtCsv = (csv) => String(csv || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const cells = line.split(',').map((x) => x.trim().replace(/^"|"$/g, ''));
    return { text: cells[0], options: cells.slice(1, 5).filter(Boolean), answer: Number(cells[5] || 0), marks: Number(cells[6] || 1) };
  });
  const cbtValidateQuestion = (raw) => {
    const type = raw.type === 'true-false' ? 'true-false' : 'multiple-choice';
    const options = type === 'true-false' ? ['True', 'False'] : (Array.isArray(raw.options) ? raw.options : []).map((x) => cbtClean(x, 500)).filter(Boolean).slice(0, 6);
    const answer = raw.answer === null || raw.answer === undefined || raw.answer === '' ? NaN : Number(raw.answer);
    if (cbtClean(raw.text).length < 2) fail(400, 'Each question needs question text');
    if (options.length < 2 || options.length > 6) fail(400, 'Questions need between two and six options');
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) fail(400, 'Each question needs a valid correct-answer index');
    const marks = Number(raw.marks ?? 1);
    if (!Number.isFinite(marks) || marks <= 0 || marks > 100) fail(400, 'Question marks must be between 0 and 100');
    return { type, text: cbtClean(raw.text), options, answer, marks: Math.round(marks * 100) / 100, imageRef: cbtClean(raw.imageRef, 500) };
  };
  // Grade once the deadline has passed by a margin, so a student who closed the browser still gets a score.
  const cbtGrade = async (a) => {
    const qs = (await Promise.all(a.questionIds.map(cbtQuestion))).filter(Boolean);
    let score = 0, correct = 0;
    for (const q of qs) { const v = a.answers[q.id]; const ok = v !== undefined && (Array.isArray(v) ? JSON.stringify([...v].sort()) === JSON.stringify([String(q.answer)]) : String(v) === String(q.answer)); if (ok) { score += q.marks; correct++; } }
    a.score = Math.round(score * 100) / 100; a.status = 'submitted'; a.submittedAt = now(); a.lastSavedAt = a.submittedAt; await db.upsert(a);
    return { correct, total: qs.length };
  };
  const cbtAttemptsFor = async (e) => {
    const rows = await db.find({ type: 'cbt_attempt', examId: e.id });
    for (const a of rows) if (a.status === 'in-progress' && Date.parse(a.deadlineAt) + 90000 < Date.now()) await cbtGrade(a);
    return rows;
  };
  // Teachers only see work for the classes assigned to them.
  const cbtMine = (ctx, classId) => ctx.owner || !classId || (ctx.record.state.classes || []).some((c) => c.n === classId && c.t === ctx.teacherIndex);
  const cbtSession = (attempt) => encrypt(JSON.stringify({ v: 1, attemptId: attempt.id, examId: attempt.examId, exp: attempt.deadlineAt }));
  const cbtAttempt = async (token, id, { late = false } = {}) => {
    let d; try { d = JSON.parse(decrypt(String(token || ''))); } catch { fail(401, 'This exam session is invalid', 'expired'); }
    if (!d || d.v !== 1 || d.attemptId !== id || (!late && Date.parse(d.exp) < Date.now())) fail(401, 'This exam session has expired', 'expired');
    const a = await db.get(id), e = a && await cbtExam(a.examId);
    if (!a || !e || a.status !== 'in-progress') fail(403, 'This exam attempt is no longer available');
    return { a, e };
  };
  const cbtDeadline = (a) => Date.parse(a.deadlineAt) <= Date.now();
  const cbtAttemptView = async (a, e) => {
    const questions = [];
    for (const id of a.questionIds) { const q = await cbtQuestion(id); if (q) questions.push(cbtQuestionPublic(q)); }
    return { attemptId: a.id, exam: { id: e.id, title: e.title, subject: e.subject, durationMin: e.durationMin, questionCount: questions.length, resultVisibility: e.resultVisibility }, questions, answers: a.answers || {}, flags: a.flags || [], deadlineAt: a.deadlineAt, timeLeftMs: Math.max(0, Date.parse(a.deadlineAt) - Date.now()), status: a.status, savedAt: a.lastSavedAt || null };
  };

  add('GET', 'cbt/meta', 'none', async () => ({ free: CBT_FREE, phase: 1, paymentRequired: false, supportedQuestionTypes: ['multiple-choice', 'true-false'] }));
  add('GET', 'cbt/questions', 'user', async ({ user, query }) => {
    const ctx = await cbtTeacher(user, query.classId), qs = await db.find({ type: 'cbt_question', schoolId: ctx.record.id });
    return { free: CBT_FREE, questions: qs.filter((q) => cbtMine(ctx, q.classId) && (!query.subject || q.subject === query.subject)).map(cbtTeacherQuestion) };
  });
  add('POST', 'cbt/questions', 'user', async ({ user, body }) => {
    const ctx = await cbtTeacher(user, body.classId), items = Array.isArray(body.questions) ? body.questions : cbtCsv(body.csv);
    if (!items.length || items.length > 500) fail(400, 'Import between one and 500 questions');
    const created = [];
    for (const raw of items) { const q = cbtValidateQuestion(raw), record = { id: cbtId('cbtq'), schoolId: ctx.record.id, classId: cbtClean(body.classId, 80), subject: cbtClean(body.subject, 120), level: cbtClean(body.level, 80), topic: cbtClean(body.topic, 120), ...q, imageRef: /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(raw.imageRef || '') && raw.imageRef.length < 200000 ? raw.imageRef : '', type: 'cbt_question', createdBy: user.sub, createdAt: now() }; await db.create(record); created.push(cbtTeacherQuestion(record)); }
    return { free: CBT_FREE, questions: created };
  });
  add('GET', 'cbt/exams', 'user', async ({ user }) => { const ctx = await cbtTeacher(user), exams = await db.find({ type: 'cbt_exam', schoolId: ctx.record.id }); return { free: CBT_FREE, exams: exams.filter((e) => cbtMine(ctx, e.classId)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(({ questionIds, ...e }) => ({ ...e, questionCount: questionIds.length })) }; });
  add('POST', 'cbt/exams', 'user', async ({ user, body }) => {
    const ctx = await cbtTeacher(user, body.classId), c = cbtClass(ctx.record, body.classId), ids = Array.isArray(body.questionIds) ? [...new Set(body.questionIds.map(String))] : [];
    if (!ids.length || ids.length > 200) fail(400, 'Choose between one and 200 questions');
    const qs = await Promise.all(ids.map(cbtQuestion)); if (qs.some((q) => !q || q.schoolId !== ctx.record.id)) fail(403, 'A question does not belong to this school');
    const kind = body.kind === 'exam' ? 'exam' : 'test', durationMin = Math.max(1, Math.min(480, Number(body.durationMin || 30))), opensAt = cbtIso(body.opensAt) || now(), closesAt = cbtIso(body.closesAt, Date.now() + 30 * 864e5);
    if (Date.parse(closesAt) <= Date.parse(opensAt)) fail(400, 'Close time must be after open time');
    const record = { id: cbtId('cbte'), type: 'cbt_exam', schoolId: ctx.record.id, classId: c.n, subject: cbtClean(body.subject, 120), term: cbtClean(body.term, 80), session: cbtClean(body.session, 40), kind, targetColumn: kind === 'exam' ? 'Exam' : 'CA', title: cbtClean(body.title || `${c.n} ${body.subject || ''} ${kind === 'exam' ? 'Exam' : 'Test'}`, 180), durationMin, opensAt, closesAt, maxAttempts: 1, shuffleQuestions: body.shuffleQuestions !== false, shuffleOptions: body.shuffleOptions !== false, resultVisibility: body.resultVisibility === 'after-submit' ? 'after-submit' : 'hidden', status: 'scheduled', maxScore: qs.reduce((n, q) => n + q.marks, 0), questionIds: ids, code: cbtExamCode(), createdBy: user.sub, createdAt: now() };
    await db.create(record); return { free: CBT_FREE, exam: { ...record, questionCount: ids.length } };
  });
  // One-step PDF import: a questions PDF (plus an optional answer-key PDF) becomes questions and an exam.
  // The server holds the answer key, so every submission is scored immediately and never by the browser.
  const pdfBuffer = (b64, label) => {
    const raw = String(b64 || '').replace(/^data:[^,]*,/, '');
    if (!raw) return null;
    const buf = Buffer.from(raw, 'base64');
    if (buf.length > Number(env.MAX_UPLOAD_BYTES || 10485760)) fail(413, `The ${label} PDF is too large`);
    return buf;
  };
  const isPdfBuf = (b) => b.subarray(0, 5).toString('latin1') === '%PDF-';
  const isImgBuf = (b) => (b[0] === 0xff && b[1] === 0xd8) || b.subarray(1, 4).toString('latin1') === 'PNG';
  // Selectable text is read directly. Scans and photos go to the optional OCR service.
  const readPaper = async (buf, label) => {
    const pdf = isPdfBuf(buf);
    if (!pdf && !isImgBuf(buf)) fail(400, `The ${label} must be a PDF or a clear photo (JPG or PNG)`);
    let text = pdf ? await (pdfText || pdfq.extractPdfText)(buf) : '';
    if (String(text).replace(/\s/g, '').length >= 20) return text;
    if (!ocr) fail(422, pdf ? `No selectable text was found in the ${label}. It looks like a scan. Export it as PDF from Word or Google Docs, or ask GOV to switch on scan reading (OCR).` : `Photos are read with OCR, which is not switched on yet. Upload a PDF exported from Word or Google Docs.`);
    text = await ocr({ buffer: buf, kind: pdf ? 'pdf' : 'image' });
    if (String(text).replace(/\s/g, '').length < 20) fail(422, `The ${label} could not be read. Use a straight, well-lit photo or a clearer scan.`);
    return text;
  };
  add('POST', 'cbt/import', 'user', async ({ user, body }) => {
    const ctx = await cbtTeacher(user, body.classId), subject = cbtClean(body.subject, 120);
    if (!subject) fail(400, 'Choose the subject for this test');
    const qBuf = pdfBuffer(body.questionsPdf, 'questions'), aBuf = pdfBuffer(body.answersPdf, 'answers');
    if (!qBuf) fail(400, 'Upload the questions PDF');
    const qText = await readPaper(qBuf, 'questions file');
    const { questions, skipped, pictures = [] } = pdfq.parseQuestions(qText);
    if (!questions.length) fail(422, 'No questions were found. Number each question (1. 2. 3.) and put the options on lines starting A. B. C. D.');
    if (questions.length > 200) fail(422, 'A test can have at most 200 questions. Split the paper into two PDFs.');
    let key = null;
    if (aBuf) {
      const aText = await readPaper(aBuf, 'answers file'), written = pdfq.parseWrittenKey(aText);
      for (const k of skipped) if (written.has(k.num)) k.answer = written.get(k.num);
      key = pdfq.parseAnswerKey(aText);
      if (!key.size) fail(422, 'No answers were found in the answers PDF. Write them like "1. B   2. C   3. A".');
    }
    const { missing, invalid } = pdfq.applyAnswers(questions, key), problems = [];
    const missingPictures = pictures.filter((num) => !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(body.pics?.[num] || '') || body.pics[num].length >= 200000);
    if (missing.length) problems.push(`No correct answer found for question ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? ' and more' : ''}. Upload the answers PDF or write "Answer: B" under each question.`);
    if (invalid.length) problems.push(`The answer for question ${invalid.slice(0, 10).join(', ')} is not one of its options.`);
    if (missingPictures.length) problems.push(`Question ${missingPictures.join(', ')} contains picture content. Attach each original question picture using a filename with that question number before creating the test.`);
    for (const q of questions) { const m = Number(body.marksByNum?.[q.num]); if (m >= 0.5 && m <= 100) q.marks = m; }
    const preview = questions.map(({ num, text, options, answer, marks, type }) => ({ num, text, options, answer, marks, type, picture: pictures.includes(num), imageRef: body.pics?.[num] || '' }));
    const notes = missingPictures.length ? ['Image content cannot be extracted from the source PDF. Attach the matching question pictures by question number; questions with missing pictures cannot be imported.'] : [];
    if (body.preview) return { preview: true, questions: preview, skipped, problems, notes, totalMarks: preview.reduce((n, q) => n + q.marks, 0) };
    if (problems.length) fail(422, problems.join(' '));
    const made = await routes['POST cbt/questions'].fn({ user, body: { classId: body.classId, subject, topic: body.topic, questions: preview.map(({ num, text, options, answer, marks, type }) => ({ text, options, answer, marks, type, imageRef: body.pics?.[num] })) } });
    const made_exam = await routes['POST cbt/exams'].fn({ user, body: { classId: body.classId, subject, kind: body.kind, title: body.title, term: body.term, session: body.session, durationMin: body.durationMin, opensAt: body.opensAt, closesAt: body.closesAt, questionIds: made.questions.map((q) => q.id), resultVisibility: body.resultVisibility === 'hidden' ? 'hidden' : 'after-submit' } });
    return { imported: made.questions.length, skipped, exam: made_exam.exam, examCode: made_exam.exam.code };
  });
  add('GET', 'cbt/exams/{id}', 'user', async ({ user, params }) => { const x = await cbtExam(params.id), ctx = x && await cbtTeacher(user, x.classId); if (!x || !ctx || x.schoolId !== ctx.record.id) fail(404, 'Exam not found'); return { exam: { ...x, questions: (await Promise.all(x.questionIds.map(cbtQuestion))).map(cbtTeacherQuestion) } }; });
  add('PUT', 'cbt/exams/{id}', 'user', async ({ user, body, params }) => { const x = await cbtExam(params.id), ctx = x && await cbtTeacher(user, x.classId); if (!x || !ctx || x.schoolId !== ctx.record.id) fail(404, 'Exam not found'); const patch = {}; for (const k of ['title', 'subject', 'term', 'session', 'resultVisibility']) if (body[k] !== undefined) patch[k] = cbtClean(body[k], 180); if (body.status && ['draft', 'scheduled', 'live', 'closed'].includes(body.status)) patch.status = body.status; Object.assign(x, patch, { updatedAt: now() }); await db.upsert(x); return { exam: x }; });
  add('POST', 'cbt/exams/{id}/access', 'user', async ({ user, body, params }) => { const e = await cbtExam(params.id), ctx = e && await cbtTeacher(user, e.classId); if (!e || !ctx || e.schoolId !== ctx.record.id) fail(404, 'Exam not found'); const c = cbtClass(ctx.record, e.classId), out = []; for (const studentId of (Array.isArray(body.studentIds) ? body.studentIds : c.stu.map((_, i) => String(i)))) { const k = Number(studentId), student = c.stu[k] || c.stu.find((n) => pub.norm(n) === pub.norm(studentId)); if (!student) continue; const pin = cbtPin(), record = { id: `cbta_${e.id}_${k}`, type: 'cbt_access', schoolId: e.schoolId, examId: e.id, studentId: String(k), student, pinHash: cbtHash(pin), issuedAt: now(), reentryAllowed: true }; await db.upsert(record); out.push({ studentId: String(k), student, pin }); } return { examCode: e.code, access: out }; });
  add('GET', 'cbt/exams/{id}/monitor', 'user', async ({ user, params }) => { const e = await cbtExam(params.id), ctx = e && await cbtTeacher(user, e.classId); if (!e || !ctx || e.schoolId !== ctx.record.id) fail(404, 'Exam not found'); const rows = await cbtAttemptsFor(e); return { monitor: rows.map((a) => ({ attemptId: a.id, student: a.student, status: a.status, answered: Object.keys(a.answers || {}).length, total: a.questionIds.length, deadlineAt: a.deadlineAt, flags: a.flags || [], submittedAt: a.submittedAt || null })) }; });
  add('GET', 'cbt/exams/{id}/results', 'user', async ({ user, params }) => { const e = await cbtExam(params.id), ctx = e && await cbtTeacher(user, e.classId); if (!e || !ctx || e.schoolId !== ctx.record.id) fail(404, 'Exam not found'); const rows = await cbtAttemptsFor(e); return { code: await cbtCode(e), results: rows.map((a) => ({ attemptId: a.id, student: a.student, score: a.score, maxScore: e.maxScore, percentage: a.score == null ? null : Math.round(a.score / e.maxScore * 1000) / 10, status: a.status, submittedAt: a.submittedAt || null })) }; });
  add('POST', 'cbt/exams/{id}/push', 'user', async ({ user, body, params }) => {
    const e = await cbtExam(params.id), ctx = e && await cbtTeacher(user, e.classId);
    if (!e || !ctx || e.schoolId !== ctx.record.id) fail(404, 'Exam not found');
    if (body.confirm !== true) fail(400, 'Confirm the score-sheet preview before pushing scores');
    const rows = (await cbtAttemptsFor(e)).filter((a) => a.status === 'submitted');
    if (!rows.length) fail(409, 'No student has submitted this exam yet.');
    const col = e.targetColumn === 'Exam' ? 1 : 0, max = col ? 60 : 40;
    let count = 0;
    const { record } = await mutate(ctx.record.id, (r) => {
      const cls = cbtClass(r, e.classId); count = 0;
      if (cls.st === 'Approved' || cls.pub) fail(409, 'These results are already signed. Ask the school owner to return them first.', 'locked');
      if (!(cls.subs || []).includes(e.subject)) fail(409, `${e.subject} is not one of the subjects for ${cls.n}. Add it under Classes first.`);
      cls.sc = cls.sc || {};
      for (const a of rows) {
        // Match by name: the register may have changed since the student sat the exam.
        const i = cls.stu[Number(a.studentId)] === a.student ? Number(a.studentId) : cls.stu.indexOf(a.student);
        if (i < 0) continue;
        cls.sc[i] = cls.sc[i] || {}; cls.sc[i][e.subject] = cls.sc[i][e.subject] || ['', ''];
        cls.sc[i][e.subject][col] = String(Math.round((Number(a.score || 0) / e.maxScore) * max * 100) / 100); count++;
      }
      return count;
    });
    audit(user, 'cbt_scores_pushed', ctx.record.id, { examId: e.id, count });
    return { ok: true, count, targetColumn: e.targetColumn, version: record.version };
  });
  add('POST', 'public/cbt/start', 'none', async ({ body, ip }) => { const r = await school(body.schoolId), e = r && (await db.find({ type: 'cbt_exam', schoolId: r.id })).find((x) => x.code === String(body.examCode || '').toUpperCase()); if (!r || !e) fail(404, 'Exam code or school was not found'); await limit(`cbt-start:${ip}`, 30); if (Date.parse(e.opensAt) > Date.now() || Date.parse(e.closesAt) < Date.now() || e.status === 'closed') fail(403, 'This exam is not open'); const c = cbtClass(r, e.classId), k = c.stu.findIndex((n) => pub.norm(n) === pub.norm(body.student)); if (k < 0) fail(403, 'Student details do not match this exam'); const access = await db.get(`cbta_${e.id}_${k}`); if (!access || access.pinHash !== cbtHash(body.pin)) fail(403, 'The exam PIN is not valid'); let a = (await db.find({ type: 'cbt_attempt', examId: e.id, studentId: String(k) }))[0]; if (a && a.status === 'in-progress' && Date.parse(a.deadlineAt) <= Date.now()) { await cbtGrade(a); fail(409, 'Your time for this exam has ended. Your saved answers were submitted.'); } if (a && a.status !== 'in-progress') fail(409, 'You have already submitted this exam.'); if (!a) { const qs = [...e.questionIds]; if (e.shuffleQuestions) for (let i = qs.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [qs[i], qs[j]] = [qs[j], qs[i]]; } const started = Date.now(), deadlineAt = new Date(Math.min(started + e.durationMin * 60000, Date.parse(e.closesAt))).toISOString(); a = { id: `cbtat_${e.id}_${k}`, type: 'cbt_attempt', schoolId: r.id, examId: e.id, studentId: String(k), student: c.stu[k], startedAt: new Date(started).toISOString(), deadlineAt, questionIds: qs, answers: {}, flags: [], status: 'in-progress', shuffleSeed: crypto.randomBytes(8).toString('hex'), lastSavedAt: now() }; await db.create(a); } return { token: cbtSession(a), attempt: await cbtAttemptView(a, e) }; });
  add('GET', 'public/cbt/attempt/{id}', 'none', async ({ query, params }) => { const { a, e } = await cbtAttempt(query.token, params.id); return cbtAttemptView(a, e); });
  add('POST', 'public/cbt/attempt/{id}/answer', 'none', async ({ body, params }) => { const { a, e } = await cbtAttempt(body.token, params.id); if (cbtDeadline(a)) fail(403, 'The exam time has ended', 'expired'); const q = await cbtQuestion(body.questionId); if (!q || !a.questionIds.includes(q.id)) fail(400, 'That question is not part of this attempt'); const value = Array.isArray(body.answer) ? body.answer.map(String).slice(0, 6) : String(body.answer ?? '').slice(0, 500); a.answers[q.id] = value; a.lastSavedAt = now(); if (body.flag === true && !a.flags.includes(q.id)) a.flags.push(q.id); if (body.flag === false) a.flags = a.flags.filter((x) => x !== q.id); await db.upsert(a); return { ok: true, savedAt: a.lastSavedAt, timeLeftMs: Math.max(0, Date.parse(a.deadlineAt) - Date.now()) }; });
  add('POST', 'public/cbt/attempt/{id}/submit', 'none', async ({ body, params }) => {
    const { a, e } = await cbtAttempt(body.token, params.id, { late: true });
    const { correct, total } = await cbtGrade(a), show = e.resultVisibility === 'after-submit';
    return { submitted: true, status: a.status, code: show ? await cbtCode(e, a.id) : undefined, student: show ? a.student : undefined, title: e.title, score: show ? a.score : undefined, maxScore: show ? e.maxScore : undefined, correct: show ? correct : undefined, total: show ? total : undefined, percent: show && e.maxScore ? Math.round(a.score / e.maxScore * 1000) / 10 : undefined };
  });
  add('POST', 'cbt/attempts/{id}/mark', 'user', async ({ user, body, params }) => { const a = await db.get(params.id), e = a && await cbtExam(a.examId), ctx = e && await cbtTeacher(user, e.classId); if (!a || !e || !ctx || a.schoolId !== ctx.record.id) fail(404, 'Attempt not found'); const score = Number(body.score); if (!Number.isFinite(score) || score < 0 || score > e.maxScore) fail(400, 'Score is outside the exam range'); a.score = score; await db.upsert(a); return { ok: true, score }; });

  // School fees. Each school connects its OWN Paystack account, so money goes straight to the school.
  // Parents pay from the student portal, Paystack calls the school's webhook, and GOV records the payment against the invoice.
  const PS_KEY = /^sk_(live|test)_[A-Za-z0-9]{16,}$/;
  const psFetch = psFetchImpl || globalThis.fetch;
  const schoolKey = (r) => { try { return r.paystackEnc ? decrypt(r.paystackEnc) : ''; } catch { return ''; } };
  const paystackStatus = (r) => ({ connected: !!r.paystackEnc, mode: r.paystackMeta?.mode || '', last4: r.paystackMeta?.last4 || '', connectedAt: r.paystackMeta?.connectedAt || '', webhookPath: `paystack/webhook/${r.id}` });
  const ownerOnly = async (user) => (await owned(user)) || fail(403, 'Only the school owner can manage payments');
  add('GET', 'payments/paystack', 'user', async ({ user }) => paystackStatus(await ownerOnly(user)));
  add('PUT', 'payments/paystack', 'user', async ({ user, body }) => {
    const mine = await ownerOnly(user), key = String(body.secretKey || '').trim();
    if (!PS_KEY.test(key)) fail(400, 'That does not look like a Paystack secret key. It starts with sk_live_ or sk_test_.');
    const ok = await psFetch('https://api.paystack.co/balance', { headers: { authorization: `Bearer ${key}` } }).then((x) => x.ok).catch(() => false);
    if (!ok) fail(400, 'Paystack did not accept that key. Copy the secret key again from Paystack: Settings, then API Keys & Webhooks.');
    const { record } = await mutate(mine.id, (rec) => { rec.paystackEnc = encrypt(key); rec.paystackMeta = { mode: key.startsWith('sk_live') ? 'live' : 'test', last4: key.slice(-4), connectedAt: now() }; });
    return paystackStatus(record);
  });
  add('DELETE', 'payments/paystack', 'user', async ({ user }) => {
    const mine = await ownerOnly(user);
    const { record } = await mutate(mine.id, (rec) => { delete rec.paystackEnc; delete rec.paystackMeta; });
    return paystackStatus(record);
  });
  const feeTotal = (i) => (i.items || []).reduce((n, x) => n + Number(x.amount || 0), 0);
  const paidOnline = async (r) => (await db.find({ type: 'fee_payment', schoolId: r.id })).filter((p) => p.status === 'paid');
  add('GET', 'fees/online', 'user', async ({ user }) => {
    const mine = await ownerOnly(user);
    return { payments: (await paidOnline(mine)).map((p) => ({ reference: p.reference, invoiceId: p.invoiceId, student: p.student, amount: p.amount / 100, paidAt: p.paidAt, receipt: p.receipt, method: p.method || 'Paystack', by: p.recordedBy || 'Paystack' })) };
  });
  // Every confirmed payment recorded by GOV itself (Paystack or a bursar). Amounts are stored in kobo.
  const docPays = (docs) => docs.map((p) => ({ id: p.id, invoiceId: p.invoiceId, amount: p.amount / 100, method: p.method || 'Paystack', date: String(p.paidAt || '').slice(0, 10), receipt: p.receipt || '', reference: p.note || '', by: p.recordedBy || 'Paystack' }));
  const allPayments = async (r) => [
    ...((r.state.fees || {}).payments || []).filter((p) => !p.voided).map((p) => ({ id: p.id, invoiceId: p.invoiceId, amount: Number(p.amount || 0), method: p.method || 'Office', date: p.date || String(p.createdAt || '').slice(0, 10), receipt: p.receipt || '', reference: p.reference || '', by: p.recordedBy || 'School office' })),
    ...docPays(await paidOnline(r)),
  ];
  const invoiceRows = (r, pays) => ((r.state.fees || {}).invoices || []).map((i) => {
    const paid = pays.filter((p) => p.invoiceId === i.id).reduce((n, p) => n + p.amount, 0), total = feeTotal(i);
    return { id: i.id, student: i.student, admissionNo: i.admissionNo || '', className: i.className, term: i.term, session: i.session, items: (i.items || []).map((x) => ({ name: x.name, amount: Number(x.amount || 0) })), total, paid, remaining: Math.max(0, total - paid), status: paid >= total && total > 0 ? 'Paid' : paid ? 'Partly paid' : 'Unpaid' };
  });

  // Bursars: invited staff who can see fee invoices and record payments, and nothing else in the school.
  const bursarDoc = async (user) => (await db.find({ type: 'bursar', uid: user.sub }))[0] || null;
  const needBursar = async (user) => { const b = await bursarDoc(user), r = b && await school(b.schoolId); return b && r ? { b, r } : fail(403, 'This account is not a bursar for any school'); };
  add('GET', 'bursars', 'user', async ({ user }) => {
    const r = await ownerOnly(user), inv = await db.find({ type: 'bursar_invite', schoolId: r.id }), act = await db.find({ type: 'bursar', schoolId: r.id });
    return { bursars: [...act.map((b) => ({ id: b.id, name: b.name, email: b.email, status: 'active', joinedAt: b.joinedAt })), ...inv.map((i) => ({ id: i.id, name: i.name, email: i.email, status: 'invited', invitedAt: i.createdAt, token: decrypt(i.tokEnc) }))] };
  });
  add('POST', 'bursars/invite', 'user', async ({ user, body }) => {
    const r = await ownerOnly(user), name = String(body.name || '').trim().slice(0, 80), email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter the bursar’s full name and a valid email address');
    if ((await db.find({ type: 'bursar_invite', schoolId: r.id })).length + (await db.find({ type: 'bursar', schoolId: r.id })).length >= 10) fail(400, 'A school can have at most 10 bursars');
    const token = crypto.randomBytes(24).toString('hex');
    await db.create({ id: `bursarinv_${sha(token)}`, type: 'bursar_invite', schoolId: r.id, name, email, tokEnc: encrypt(token), createdAt: now(), ttl: 14 * 86400 });
    return { token, name, email };
  });
  add('POST', 'bursars/remove', 'user', async ({ user, body }) => {
    const r = await ownerOnly(user), d = await db.get(String(body.id || ''));
    if (!d || d.schoolId !== r.id || !['bursar', 'bursar_invite'].includes(d.type)) fail(404, 'Bursar not found');
    await db.remove(d.id); return { ok: true };
  });
  add('POST', 'bursars/accept', 'user', async ({ user, body }) => {
    await limit(`bacc:${user.sub}`, 10, 3600);
    const r = await school(body.schoolId) || fail(404, 'This invitation is not valid'), had = await bursarDoc(user);
    if (had && had.schoolId === r.id) return { ok: true, school: r.state.u?.biz || '' };
    const inv = await db.get(`bursarinv_${sha(String(body.token || ''))}`);
    if (!inv || inv.type !== 'bursar_invite' || inv.schoolId !== r.id || Date.now() - Date.parse(inv.createdAt) > 14 * 864e5) fail(404, 'This invitation is not valid or has expired. Ask the school owner for a new link.');
    if (r.ownerId === user.sub) fail(400, 'You own this school already');
    await db.upsert({ id: `bursar_${r.id}_${safeId(user.sub)}`, type: 'bursar', schoolId: r.id, uid: user.sub, name: inv.name, email: inv.email, joinedAt: now() });
    await db.remove(inv.id); return { ok: true, school: r.state.u?.biz || '' };
  });
  add('GET', 'bursar/overview', 'user', async ({ user }) => {
    const { b, r } = await needBursar(user), pays = await allPayments(r), invoices = invoiceRows(r, pays), by = new Map(invoices.map((i) => [i.id, i])), today = now().slice(0, 10);
    const payments = pays.filter((p) => by.has(p.invoiceId)).sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.receipt).localeCompare(String(x.receipt))).slice(0, 300).map((p) => ({ ...p, student: by.get(p.invoiceId).student, className: by.get(p.invoiceId).className }));
    return { school: { id: r.id, biz: r.state.u?.biz || '', hasPaystack: !!r.paystackEnc }, bursar: { name: b.name }, invoices, payments,
      totals: { invoices: invoices.length, collected: pays.reduce((n, p) => n + p.amount, 0), outstanding: invoices.reduce((n, i) => n + i.remaining, 0), today: pays.filter((p) => p.date === today).reduce((n, p) => n + p.amount, 0) } };
  });
  const feeTracking = async (r) => {
    const rows = new Map();
    for (const inv of r.state.fees?.invoices || []) {
      const who = { student: pub.norm(inv.student) }, key = `${inv.className}|${who.student}`;
      if (rows.has(key)) continue;
      const list = (await feeStatement(r, who)).invoices.filter((i) => i.className === inv.className);
      const sum = (k) => list.reduce((n, i) => n + i[k], 0);
      rows.set(key, { student: inv.student, className: inv.className, billed: sum('total'), paid: sum('paid'), balance: sum('remaining'), invoices: list });
    }
    return { students: [...rows.values()].sort((a, b) => b.balance - a.balance) };
  };
  add('GET', 'fees/tracking', 'user', async ({ user }) => feeTracking(await needOwned(user)));
  add('GET', 'bursar/tracking', 'user', async ({ user }) => feeTracking((await needBursar(user)).r));
  add('POST', 'bursar/payments', 'user', async ({ user, body }) => {
    const { b, r } = await needBursar(user); await limit(`bpay:${b.uid}`, 80, 3600);
    const inv = invoiceRows(r, await allPayments(r)).find((i) => i.id === String(body.invoiceId || '')) || fail(404, 'That invoice was not found');
    const amount = Math.round(Number(body.amount) * 100) / 100;
    if (!(amount > 0) || amount > inv.remaining) fail(400, `Enter an amount above zero and no more than ₦${inv.remaining.toLocaleString('en-NG')}`);
    const method = ['Transfer', 'Cash', 'POS'].includes(body.method) ? body.method : 'Transfer', date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? body.date : now().slice(0, 10);
    const n = (await db.find({ type: 'fee_payment', schoolId: r.id })).filter((p) => p.source === 'bursar').length + 1, receipt = `GOV/${new Date().getFullYear()}/B-${String(n).padStart(4, '0')}`, reference = `bur_${crypto.randomBytes(12).toString('hex')}`;
    await db.create({ id: `fee_payment_${safeId(reference)}`, type: 'fee_payment', source: 'bursar', reference, schoolId: r.id, invoiceId: inv.id, student: pub.norm(inv.student), amount: Math.round(amount * 100), status: 'paid', method, note: String(body.reference || '').trim().slice(0, 80), paidAt: `${date}T12:00:00.000Z`, recordedBy: b.name, receipt, createdAt: now() });
    await sendPaymentSms(r, inv.student, inv.className, amount, receipt);
    await sendOwnerEmail(r, 'Bursar payment recorded', `A fee payment for ${inv.student} was recorded by ${b.name}: ₦${amount.toLocaleString('en-NG')} · receipt ${receipt}.`);
    return { receipt, remaining: Math.round((inv.remaining - amount) * 100) / 100 };
  });

  // The student's own statement: invoices from the school's fee ledger plus payments recorded by the office or by Paystack.
  const feeStatement = async (r, who) => {
    const f = r.state.fees || {}, online = await paidOnline(r), ledger = (f.payments || []).filter((p) => !p.voided);
    const invoices = (f.invoices || []).filter((i) => pub.norm(i.student) === who.student).map((i) => {
      const payments = [
        ...ledger.filter((p) => p.invoiceId === i.id).map((p) => ({ amount: Number(p.amount || 0), method: p.method || 'Office', date: p.date || p.createdAt || '', receipt: p.receipt || '' })),
        ...online.filter((p) => p.invoiceId === i.id).map((p) => ({ amount: p.amount / 100, method: p.method || 'Paystack', date: p.paidAt, receipt: p.receipt })),
      ].sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const total = feeTotal(i), paid = payments.reduce((n, p) => n + p.amount, 0);
      return { id: i.id, className: i.className, term: i.term, session: i.session, items: (i.items || []).map((x) => ({ name: x.name, amount: Number(x.amount || 0) })), total, paid, remaining: Math.max(0, total - paid), payments };
    });
    return { invoices, canPay: !!r.paystackEnc };
  };
  add('POST', 'public/student/fees', 'none', async ({ body, ip }) => { const { r, who } = await studentSession(body, ip); return feeStatement(r, who); });
  add('POST', 'public/student/pay', 'none', async ({ body, ip }) => {
    const { r, who } = await studentSession(body, ip); await limit(`feepay:${r.id}:${who.student}`, 10, 3600);
    const key = schoolKey(r); if (!key) fail(503, 'This school has not switched on online fee payment yet. Please pay at the school office.');
    const inv = (await feeStatement(r, who)).invoices.find((i) => i.id === String(body.invoiceId || '')) || fail(404, 'That invoice was not found');
    if (!(inv.remaining > 0)) fail(400, 'This invoice is already fully paid');
    const amount = Math.round(Number(body.amount ?? inv.remaining) * 100) / 100;
    if (!Number.isFinite(amount) || (amount < 100 && amount !== inv.remaining)) fail(400, 'Enter an amount of at least ₦100');
    if (amount > inv.remaining) fail(400, `The most you can pay on this invoice is ₦${inv.remaining.toLocaleString('en-NG')}`);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email || '')) ? String(body.email) : 'parent@privateschools.tech';
    const reference = `fee_${crypto.randomBytes(16).toString('hex')}`, origin = String(env.APP_ORIGIN || '').split(',')[0].trim();
    const res = await psFetch('https://api.paystack.co/transaction/initialize', { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ email, amount: Math.round(amount * 100), currency: 'NGN', reference, callback_url: `${origin}/?school=${r.id}#student`, metadata: { schoolId: r.id, invoiceId: inv.id, purpose: 'school fees' } }) });
    const x = await res.json().catch(() => ({}));
    if (!res.ok || !x.status || !x.data?.authorization_url) fail(502, 'Paystack could not start this payment. Please try again.');
    await db.create({ id: `fee_payment_${safeId(reference)}`, type: 'fee_payment', reference, schoolId: r.id, invoiceId: inv.id, student: who.student, amount: Math.round(amount * 100), status: 'pending', createdAt: now() });
    return { reference, authorizationUrl: x.data.authorization_url };
  });
  // Paystack signs each webhook with the school's own secret key, so every school has its own webhook URL.
  async function schoolWebhook(schoolId, raw, signature) {
    const r = await school(safeId(schoolId)), key = r && schoolKey(r);
    if (!key) return 404;
    const expected = crypto.createHmac('sha512', key).update(raw).digest('hex');
    if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return 401;
    const e = JSON.parse(raw);
    if (e.event !== 'charge.success') return 200;
    const p = await db.get(`fee_payment_${safeId(e.data?.reference)}`);
    if (p && p.type === 'fee_payment' && p.schoolId === r.id && p.status !== 'paid' && Number(e.data.amount) === p.amount && String(e.data.currency || 'NGN') === 'NGN') {
      const n = (await paidOnline(r)).length + 1;
      const receipt = `GOV/${new Date().getFullYear()}/ON-${String(n).padStart(4, '0')}`;
      await db.upsert({ ...p, status: 'paid', paidAt: now(), receipt });
      const invoice = (r.state.fees?.invoices || []).find((i) => i.id === p.invoiceId);
      await sendPaymentSms(r, p.student, invoice?.className, p.amount / 100, receipt);
      await sendOwnerEmail(r, 'Online fee payment confirmed', `A Paystack fee payment for ${p.student} was confirmed: ₦${(p.amount / 100).toLocaleString('en-NG')} · receipt ${receipt}.`);
    }
    return 200;
  }

  add('POST', 'assets/upload-url', 'user', async ({ user, body }) => {
    const { filename, contentType, purpose } = body, kyc = purpose === 'kyc', credential = purpose === 'credential', schoolDoc = purpose === 'transcript', size = Number(body.size || 0), max = Number(env.MAX_UPLOAD_BYTES || 10485760);
    if (kyc && didit) fail(400, 'Didit verification captures your NIN and face securely. Identity photos cannot be uploaded.');
    if (!filename || !(kyc ? /^(image\/(png|jpeg|webp)|application\/pdf)$/ : ((schoolDoc || credential) ? /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/ : /^image\/(png|jpeg|webp|gif)$/)).test(contentType)) fail(400, 'That file type is not supported');
    if (size > max) fail(413, 'That file is too large');
    const mine = await owned(user), t = mine ? null : await teaching(user), d = new Date();
    if (credential && !mine) fail(403, 'Only the school owner can upload verification documents');
    const schoolId = mine?.id || t?.record.id;
    const folder = kyc ? `kyc/${safeId(user.sub)}` : credential ? `documents/${schoolId}` : `${mine ? schoolId : `${schoolId}/teachers/${safeId(user.sub)}`}`;
    if (!kyc && !credential && schoolId && blobs.getPrefixBytes) {
      const quota = Number(env.MAX_SCHOOL_STORAGE_BYTES || 104857600);
      const used = await blobs.getPrefixBytes(`${schoolId}/`, false);
      if (used + size > quota) fail(413, 'This school has reached its storage limit. Delete an old file or contact support.');
    }
    return blobs.uploadUrl(`${folder}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}-${safeId(filename)}`, contentType, kyc || credential);
  });

  add('POST', 'assets/confirm', 'user', async ({ user, body }) => {
    const name = String(body.name || ''), kyc = body.purpose === 'kyc', credential = body.purpose === 'credential', schoolDoc = body.purpose === 'transcript', max = Number(env.MAX_UPLOAD_BYTES || 10485760);
    if (kyc && didit) fail(400, 'Didit verification captures your NIN and face securely. Identity photos cannot be uploaded.');
    const mine = await owned(user), t = mine ? null : await teaching(user);
    if (credential && !mine) fail(403, 'Only the school owner can upload verification documents');
    const folder = kyc ? `kyc/${safeId(user.sub)}/` : credential ? `documents/${mine?.id || ''}/` : `${mine ? mine.id : `${t?.record.id || safeId(user.sub)}/teachers/${safeId(user.sub)}`}/`;
    if (!name.startsWith(folder) || name.includes('..')) fail(403, 'You cannot confirm this file');
    if (!kyc && !credential && blobs.getSize && blobs.getPrefixBytes) {
      const schoolId = mine?.id || t?.record.id;
      const quota = Number(env.MAX_SCHOOL_STORAGE_BYTES || 104857600);
      const used = schoolId ? await blobs.getPrefixBytes(`${schoolId}/`, false) : 0;
      const incoming = await blobs.getSize(`pending/${name}`, true);
      if (used + incoming > quota) fail(413, 'This school has reached its storage limit. Delete an old file or contact support.');
    }
    try { await blobs.finalize(name, { isPrivate: kyc || credential, max, kinds: kyc ? ['png', 'jpeg', 'webp', 'pdf'] : (schoolDoc || credential ? ['png', 'jpeg', 'webp', 'gif', 'pdf'] : ['png', 'jpeg', 'webp', 'gif']) }); }
    catch (e) { if (e.rejected) fail(400, e.message); throw e; }
    return { ok: true };
  });

  add('DELETE', 'assets', 'user', async ({ user, body }) => {
    const name = String(body.name || ''), kyc = body.purpose === 'kyc', credential = body.purpose === 'credential';
    const mine = await owned(user), t = mine ? null : await teaching(user);
    if (credential && !mine) fail(403, 'Only the school owner can remove verification documents');
    const folder = kyc ? `kyc/${safeId(user.sub)}/` : credential ? `documents/${mine?.id || ''}/` : `${mine ? mine.id : `${t?.record.id || safeId(user.sub)}/teachers/${safeId(user.sub)}`}/`;
    if (!name.startsWith(folder) || name.includes('..')) fail(403, 'You cannot delete this file');
    await blobs.remove(name, kyc || credential);
    return { ok: true };
  });

  async function handle(method, route, { user, body = {}, query = {}, params: suppliedParams = {}, ip = '' }) {
    let r = routes[`${method} ${route}`], params = { ...suppliedParams };
    if (!r) {
      const actual = String(route).split('/');
      r = Object.values(routes).find((candidate) => {
        if (candidate.method !== method) return false;
        const pattern = candidate.route.split('/'); if (pattern.length !== actual.length) return false;
        return pattern.every((part, i) => part === actual[i] || /^\{[^}]+\}$/.test(part));
      });
      if (r) r.route.split('/').forEach((part, i) => { const m = /^\{([^}]+)\}$/.exec(part); if (m) params[m[1]] = actual[i]; });
    }
    if (!r) return { status: 404, body: { error: 'Not found' } };
    try {
      if (r.access === 'user' && !user) fail(401, 'Please sign in');
      return { status: 200, body: await r.fn({ user, body: body || {}, query, ip, params }) };
    } catch (e) {
      if (!e.expose) return { status: 500, body: { error: 'Something went wrong. Please try again.' }, error: e };
      return { status: e.status, body: { error: e.message, code: e.code } };
    }
  }
  return { routes: Object.values(routes), handle, schoolWebhook, handleDiditWebhook };
}
module.exports = { createService };
