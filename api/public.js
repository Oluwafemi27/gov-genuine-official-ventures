// Pure helpers for everything anonymous users can see. Allowlists only: new fields stay private by default.
const DEFAULT_SESSION = '2026/27';
const clean = (v) => typeof v === 'string' ? v.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”')
  : Array.isArray(v) ? v.map(clean)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__').map(([k, x]) => [clean(k), clean(x)]))
  : v;
const slugify = (s) => String(s || '').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const phoneKey = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
const SITE_FIELDS = ['schoolId', 'biz', 'city', 'addr', 'mail', 'wa', 'tag', 'about', 'est', 'mission', 'vals', 'pmsg', 'prin', 'fac', 'adm', 'ann', 'hours', 'ig', 'fb', 'staff', 'spic', 'req', 'fees', 'ev', 'news', 'gal', 'logo', 'cover', 'tpl', 'rt', 'rfee', 'term', 'sess', 'nxt', 'kyc', 'sitePublished', 'indexable'];
const REPORT_FIELDS = ['schoolId', 'biz', 'city', 'addr', 'wa', 'tag', 'logo', 'own', 'sig', 'stampImg', 'rt', 'term', 'sess', 'opened', 'nxt'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]));
const resultSets = (state) => [...(state.classes || []), ...(state.archives || [])].filter((c) => c && c.pub);
const termOf = (c, u) => c.term || u.term || 'First Term';
const sessOf = (c, u) => c.sess || u.sess || DEFAULT_SESSION;

function publicSite(state) {
  if (!state.u || state.u.sitePublished !== 1) return null;
  return clean({ u: pick(state.u || {}, SITE_FIELDS), classes: (state.classes || []).map((c) => ({ n: c.n, subs: c.subs || [], stu: (c.stu || []).map(() => ''), pub: c.pub ? 1 : 0, term: c.term, sess: c.sess })) });
}
function directoryEntry(id, state) {
  const u = state.u || {}, sets = resultSets(state);
  if (!u.biz || !sets.length) return null;
  const uniq = (a) => [...new Set(a.filter(Boolean))].sort();
  return clean({ id, name: u.biz, classes: uniq(sets.map((c) => c.n)), terms: uniq(sets.map((c) => termOf(c, u))), session: u.sess || sessOf(sets[0], u) });
}
const average = (c, k) => { const s = (c.sc || [])[k] || {}, v = (c.subs || []).filter((x) => s[x] && s[x][0] !== '').map((x) => (+s[x][0] || 0) + (+s[x][1] || 0)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
// One student's report, re-indexed to 0 so no classmate data leaves the server.
function report(state, c, k) {
  const u = state.u || {};
  const one = { n: c.n, st: c.st, pub: c.pub ? 1 : 0, subs: c.subs || [], stu: [c.stu[k]], term: termOf(c, u), sess: sessOf(c, u), prm: c.prm, ad: c.ad, daysOpen: c.daysOpen, nextTerm: c.nextTerm,
    size: c.stu.length, position: c.stu.filter((_, i) => average(c, i) > average(c, k)).length + 1,
    teacherName: c.teacherName || (c.t != null && state.team?.[c.t] ? state.team[c.t].n : '') };
  for (const key of ['age', 'sex', 'att', 'sc', 'cm', 'aff', 'skill', 'height', 'weight', 'bill', 'readiness', 'promoted']) one[key] = { 0: (c[key] || {})[k] };
  return clean({ school: pick(u, REPORT_FIELDS), class: one });
}
// A result is signed once the head approves it; publishing also implies approval.
const signedSets = (state) => [...(state.classes || []), ...(state.archives || [])].filter((c) => c && (c.pub || c.st === 'Approved'));
function findStudent(state, { student, className, term, session }, sets = resultSets) {
  const u = state.u || {};
  return sets(state).filter((c) => norm(clean(c.n)) === norm(className) && (!term || norm(termOf(c, u)) === norm(term)) && (!session || norm(sessOf(c, u)) === norm(session)))
    .flatMap((c) => (c.stu || []).map((s, k) => ({ c, k, s })).filter((x) => norm(clean(x.s)) === norm(student)));
}
function lookupByPhone(state, query) {
  const phone = phoneKey(query.phone);
  if (!phone || !norm(query.student) || !query.className || !query.term || !query.session) return [];
  return findStudent(state, query).filter(({ c, k }) => phoneKey((c.parent || {})[k]) === phone);
}

/* ---------- student profile portal ----------
   A student signs in with their full name and the parent/guardian phone the school registered. Everything below is an
   allowlist: the profile shows this one student's own record and only the results the school has published. */
const TERM_ORDER = ['First Term', 'Second Term', 'Third Term'];
const maskPhone = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 10 ? `${d.slice(0, 4)}••••${d.slice(-3)}` : ''; };
// Every place this student appears (current classes and archived terms) under the same guardian phone.
function studentMatches(state, { student, phone }) {
  const want = norm(student), ph = phoneKey(phone);
  if (!want || !ph) return [];
  const out = [];
  [['current', state.classes || []], ['archive', state.archives || []]].forEach(([where, list]) => list.forEach((c) => {
    if (!c) return;
    (c.stu || []).forEach((s, k) => { if (norm(clean(s)) === want && phoneKey((c.parent || {})[k]) === ph) out.push({ c, k, s, where }); });
  }));
  return out;
}
const resultOrder = (a, b) => String(b.session).localeCompare(String(a.session)) || TERM_ORDER.indexOf(b.term) - TERM_ORDER.indexOf(a.term);
const timetableOf = (value) => {
  if (typeof value === 'string') return value.slice(0, 3000);
  if (!value || typeof value !== 'object' || typeof value.url !== 'string') return '';
  let url;
  try { url = new URL(value.url); } catch { return ''; }
  if (!['http:', 'https:'].includes(url.protocol) || !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(value.type)) return '';
  return { url: url.href, name: String(value.name || 'Class timetable').slice(0, 120), type: value.type };
};
function studentProfile(state, matches) {
  const u = state.u || {};
  const now = matches.find((m) => m.where === 'current') || matches[0];
  const { c, k } = now, at = (key) => (c[key] || {})[k];
  const teacher = c.teacherName || (c.t != null && state.team?.[c.t] ? state.team[c.t].n : '');
  const avg = (x) => { const a = average(x.c, x.k); return a ? Math.round(a * 10) / 10 : null; };
  const results = matches.filter((m) => m.c.pub).map((m) => ({
    className: m.c.n, term: termOf(m.c, u), session: sessOf(m.c, u), average: avg(m),
    position: m.c.stu.filter((_, i) => average(m.c, i) > average(m.c, m.k)).length + 1, size: m.c.stu.length,
    subjects: (m.c.subs || []).length, attendance: (m.c.att || {})[m.k] || '', daysOpen: m.c.daysOpen || u.opened || '',
    promoted: (m.c.promoted || {})[m.k] || '', comment: (m.c.cm || {})[m.k] || '',
  })).sort(resultOrder);
  return clean({
    school: pick(u, REPORT_FIELDS),
    student: { name: now.s, className: c.n, term: termOf(c, u), session: sessOf(c, u), admissionNo: at('adm') || '', age: at('age') || '', sex: at('sex') || '', classTeacher: teacher, guardianPhone: maskPhone((c.parent || {})[k]), height: at('height') || '', weight: at('weight') || '', enrolled: now.where === 'current', currentPublished: !!c.pub },
    courses: { className: c.n, term: termOf(c, u), session: sessOf(c, u), subjects: (c.subs || []).slice(), classTeacher: teacher, timetable: timetableOf(c.timetable), notices: u.notices || '' },
    results,
  });
}
// The one published report for a class/term/session, only if it belongs to this student and guardian phone.
const studentReportMatch = (state, who, q) => findStudent(state, { ...q, student: who.student }).find(({ c, k }) => c.pub && phoneKey((c.parent || {})[k]) === phoneKey(who.phone));
module.exports = { slugify, studentMatches, studentProfile, studentReportMatch, maskPhone, SITE_FIELDS, signedSets, clean, norm, publicSite, directoryEntry, report, findStudent, lookupByPhone };
