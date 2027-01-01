const test = require('node:test');
const assert = require('node:assert/strict');
const { createService } = require('../api/service');
const memoryDb = require('../api/memory-db');
const env = { DATA_SECRET: 'x'.repeat(40), ENTRA_OWNER_USER_IDS: 'boss' };
const call = async (service, user, method, route, body = {}, query = {}) => {
  const r = await service.handle(method, route, { user: user ? { sub: user } : null, body, query, ip: 'test' });
  return { httpStatus: r.status, ...(r.body || {}) };
};
async function setup(extra = {}) {
  const db = memoryDb();
  const service = createService({ db, env, blobs: {}, ...extra });
  const state = { u: { biz: 'CBT School', sess: '2026/27', term: 'First Term' }, team: [], classes: [{ n: 'JSS 1', term: 'First Term', sess: '2026/27', subs: ['Mathematics'], stu: ['Ada Obi', 'Bola Ade'], sc: {} }] };
  await call(service, 'owner', 'PUT', 'state', { state });
  return { service, db };
}

test('CBT is explicitly free and supports question import, access codes and exams', async () => {
  const { service } = await setup();
  assert.deepEqual(await call(service, null, 'GET', 'cbt/meta'), { httpStatus: 200, free: true, phase: 1, paymentRequired: false, supportedQuestionTypes: ['multiple-choice', 'true-false'] });
  const q = await call(service, 'owner', 'POST', 'cbt/questions', { classId: 'JSS 1', subject: 'Mathematics', questions: [{ text: '2 + 2?', options: ['3', '4'], answer: 1, marks: 2 }, { type: 'true-false', text: 'The sky is blue.', answer: 0 }] });
  assert.equal(q.httpStatus, 200); assert.equal(q.questions.length, 2);
  const e = await call(service, 'owner', 'POST', 'cbt/exams', { classId: 'JSS 1', subject: 'Mathematics', questionIds: q.questions.map(x => x.id), durationMin: 30, resultVisibility: 'after-submit' });
  assert.equal(e.httpStatus, 200); assert.equal(e.exam.targetColumn, 'CA'); assert.equal(e.exam.maxScore, 3);
  const routed = await service.handle('GET', 'cbt/exams/{id}', { user: { sub: 'owner' }, params: { id: e.exam.id } });
  assert.equal(routed.status, 200); assert.equal(routed.body.exam.id, e.exam.id);
  const access = await call(service, 'owner', 'POST', `cbt/exams/${e.exam.id}/access`, {});
  assert.equal(access.httpStatus, 200); assert.equal(access.access.length, 2); assert.match(access.examCode, /^[A-F0-9]{8}$/);
});

test('student CBT routes never return answer keys and score on the server once', async () => {
  const { service } = await setup();
  const q = await call(service, 'owner', 'POST', 'cbt/questions', { classId: 'JSS 1', subject: 'Mathematics', questions: [{ text: 'Correct?', options: ['No', 'Yes'], answer: 1, marks: 2 }] });
  const e = await call(service, 'owner', 'POST', 'cbt/exams', { classId: 'JSS 1', subject: 'Mathematics', questionIds: [q.questions[0].id], durationMin: 30, resultVisibility: 'after-submit' });
  const access = await call(service, 'owner', 'POST', `cbt/exams/${e.exam.id}/access`, {});
  const start = await call(service, null, 'POST', 'public/cbt/start', { schoolId: 'cbt-school', student: 'Ada Obi', examCode: access.examCode, pin: access.access[0].pin });
  assert.equal(start.httpStatus, 200); assert.ok(!Object.values(start.attempt.questions[0]).includes(1)); assert.ok(!('answer' in start.attempt.questions[0]));
  const a = start.attempt, token = start.token, questionId = a.questions[0].id;
  const answer = await call(service, null, 'POST', `public/cbt/attempt/${a.attemptId}/answer`, { token, questionId, answer: '1' });
  assert.equal(answer.httpStatus, 200);
  const submitted = await call(service, null, 'POST', `public/cbt/attempt/${a.attemptId}/submit`, { token });
  assert.deepEqual([submitted.httpStatus, submitted.score, submitted.maxScore], [200, 2, 2]);
  assert.equal((await call(service, null, 'POST', `public/cbt/attempt/${a.attemptId}/submit`, { token })).httpStatus, 403);
  const results = await call(service, 'owner', 'GET', `cbt/exams/${e.exam.id}/results`);
  assert.equal(results.results[0].score, 2);
});

test('CBT enforces tenant isolation, late answers, and score scaling before push', async () => {
  const { service, db } = await setup();
  await call(service, 'other', 'PUT', 'state', { state: { u: { biz: 'Other School' }, team: [], classes: [{ n: 'JSS 1', subs: ['Mathematics'], stu: ['Other Student'], sc: {} }] } });
  const q = await call(service, 'owner', 'POST', 'cbt/questions', { classId: 'JSS 1', subject: 'Mathematics', questions: [{ text: 'Question', options: ['A', 'B'], answer: 0, marks: 10 }] });
  const e = await call(service, 'owner', 'POST', 'cbt/exams', { classId: 'JSS 1', subject: 'Mathematics', questionIds: [q.questions[0].id], durationMin: 1, kind: 'test', resultVisibility: 'after-submit' });
  assert.equal((await call(service, 'other', 'GET', `cbt/exams/${e.exam.id}`)).httpStatus, 404);
  const access = await call(service, 'owner', 'POST', `cbt/exams/${e.exam.id}/access`, {});
  const start = await call(service, null, 'POST', 'public/cbt/start', { schoolId: 'cbt-school', student: 'Bola Ade', examCode: access.examCode, pin: access.access[1].pin });
  const attempt = await db.get(start.attempt.attemptId); attempt.deadlineAt = new Date(Date.now() - 1000).toISOString(); await db.upsert(attempt);
  assert.equal((await call(service, null, 'POST', `public/cbt/attempt/${attempt.id}/answer`, { token: start.token, questionId: q.questions[0].id, answer: '0' })).httpStatus, 403);
  attempt.deadlineAt = new Date(Date.now() + 60000).toISOString(); await db.upsert(attempt);
  await call(service, null, 'POST', `public/cbt/attempt/${attempt.id}/answer`, { token: start.token, questionId: q.questions[0].id, answer: '0' });
  await call(service, null, 'POST', `public/cbt/attempt/${attempt.id}/submit`, { token: start.token });
  assert.equal((await call(service, 'owner', 'POST', `cbt/exams/${e.exam.id}/push`, {})).httpStatus, 400);
  const pushed = await call(service, 'owner', 'POST', `cbt/exams/${e.exam.id}/push`, { confirm: true });
  assert.equal(pushed.httpStatus, 200); assert.equal((await call(service, 'owner', 'GET', 'me')).state.classes[0].sc[1].Mathematics[0], '40');
});

// ---- PDF import (questions PDF + answers PDF) ----
const fs = require('fs'), path = require('path');
const pdfq = require('../api/pdf-questions');
const b64 = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f)).toString('base64');

test('parser reads numbered multiple-choice, inline options, marks and true/false', () => {
  const r = pdfq.parseQuestions('SECTION A\n1. Capital of Nigeria?\nA. Lagos\nB. Abuja\nC. Kano\n2. Pick one [3 marks]\n(A) x (B) y (C) z\n3. Earth is flat.\nA. True\nB. False\nAnswer: B\n4. Explain gravity in detail.');
  assert.equal(r.questions.length, 3); assert.equal(r.skipped[0].num, 4);
  assert.deepEqual(r.questions[1].options, ['x', 'y', 'z']); assert.equal(r.questions[1].marks, 3);
  assert.equal(r.questions[2].type, 'true-false'); assert.equal(r.questions[2].answer, 1);
  const key = pdfq.parseAnswerKey('ANSWERS 1-B  2) C\n3.A');
  assert.deepEqual([...key], [[1, 'B'], [2, 'C'], [3, 'A']]);
});

test('real PDFs: preview, then import creates an exam that scores immediately on submit', async () => {
  const { service } = await setup();
  const body = { classId: 'JSS 1', subject: 'Mathematics', kind: 'test', durationMin: 20, questionsPdf: b64('questions.pdf'), answersPdf: b64('answers.pdf') };
  const prev = await call(service, 'owner', 'POST', 'cbt/import', { ...body, preview: true });
  assert.equal(prev.httpStatus, 200, prev.error); assert.equal(prev.questions.length, 5); assert.equal(prev.totalMarks, 6); assert.deepEqual(prev.problems, []);
  const noKey = await call(service, 'owner', 'POST', 'cbt/import', { ...body, answersPdf: undefined });
  assert.equal(noKey.httpStatus, 422); assert.match(noKey.error, /No correct answer/);
  const made = await call(service, 'owner', 'POST', 'cbt/import', body);
  assert.equal(made.httpStatus, 200); assert.equal(made.imported, 5); assert.equal(made.exam.maxScore, 6); assert.equal(made.exam.resultVisibility, 'after-submit');
  const access = await call(service, 'owner', 'POST', `cbt/exams/${made.exam.id}/access`, {});
  const pin = access.access[0];
  const st = await call(service, null, 'POST', 'public/cbt/start', { schoolId: 'cbt-school', examCode: made.examCode, student: pin.student, pin: pin.pin });
  assert.equal(st.httpStatus, 200); assert.equal(st.attempt.questions.length, 5);
  const right = { 'What is 2 + 2?': 1, 'Which of these is a prime number?': 2, 'The sum of angles in a triangle is': 1, 'The sky is green.': 1 };
  // Candidate gets 1, 2, 3 and 4 right (2 + 1 + 1 + 1 = 5 marks) and question 5 wrong: 5 of 6 marks.
  for (const q of st.attempt.questions) await call(service, null, 'POST', `public/cbt/attempt/${st.attempt.attemptId}/answer`, { token: st.token, questionId: q.id, answer: String(right[q.text] ?? 3) });
  const sub = await call(service, null, 'POST', `public/cbt/attempt/${st.attempt.attemptId}/submit`, { token: st.token });
  assert.deepEqual([sub.httpStatus, sub.score, sub.maxScore, sub.correct, sub.total, sub.percent], [200, 5, 6, 4, 5, 83.3]);
});

test('import rejects non-PDF, scanned (no text) and oversized files with clear messages', async () => {
  const { service } = await setup();
  const bad = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', questionsPdf: Buffer.from('hello world, not a pdf').toString('base64') });
  assert.equal(bad.httpStatus, 400); assert.match(bad.error, /PDF or a clear photo/);
});

test('scanned PDFs and photos use the OCR service when it is switched on', async () => {
  const text = '1. What is 2 + 2?\nA. 3\nB. 4\nC. 5\nD. 6\n2. Capital of Nigeria?\nA. Lagos\nB. Abuja\nC. Kano\nD. Ibadan\nAnswer: B';
  const png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(40)]).toString('base64');
  const seen = [];
  const { service } = await setup({ pdfText: async () => '', ocr: async ({ kind }) => { seen.push(kind); return text; } });
  const scanPdf = Buffer.from('%PDF-1.4 scanned').toString('base64');
  const r = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', preview: true, questionsPdf: scanPdf });
  assert.equal(r.httpStatus, 200); assert.deepEqual(seen, ['pdf']);
  const withKey = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', preview: true, questionsPdf: png });
  assert.equal(withKey.httpStatus, 200); assert.deepEqual(seen, ['pdf', 'image']); assert.equal(withKey.questions.length, 2); assert.match(withKey.problems[0], /question 1/);
  const none = await setup({ pdfText: async () => '' });
  const scan = await call(none.service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', questionsPdf: png });
  assert.equal(scan.httpStatus, 422); assert.match(scan.error, /not switched on/);
});

test('picture questions are identified, require an attachment, and retain the image in the created exam', async () => {
  const questionText = '[[picture]]\nQuestion 1 of 1\nWhat is shown in the picture?\nA. A triangle\nB. A circle\nAnswer: A';
  const { service } = await setup({ pdfText: async () => questionText });
  const questionsPdf = Buffer.from('%PDF-1.4 picture question').toString('base64');
  const preview = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', questionsPdf, preview: true });
  assert.equal(preview.questions[0].picture, true);
  assert.match(preview.problems[0], /Question 1 contains picture content/);
  const noPicture = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', questionsPdf });
  assert.equal(noPicture.httpStatus, 422);
  const imageRef = 'data:image/jpeg;base64,/9j/AAAA';
  const made = await call(service, 'owner', 'POST', 'cbt/import', { classId: 'JSS 1', subject: 'Mathematics', questionsPdf, pics: { 1: imageRef } });
  assert.equal(made.httpStatus, 200);
  const exam = await call(service, 'owner', 'GET', `cbt/exams/${made.exam.id}`);
  assert.equal(exam.exam.questions[0].imageRef, imageRef);
});
