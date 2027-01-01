/* GOV CBT: free school CBT workspace and public student runner. */
(() => {
  const api = window.GOVApi, post = window.GOVPost;
  const h = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
  const err = (e) => e?.message || 'Something went wrong. Try again.';
  const LETTERS = 'ABCDEF', OTHER = '__other';
  const schoolId = () => new URLSearchParams(location.search).get('school') || S.u?.schoolId || '';
  const studentLink = () => location.origin + '/?school=' + encodeURIComponent(S.u?.schoolId || schoolId()) + '#cbt-start';
  const panel = (title, body) => '<div class="box" style="padding:16px 18px;margin:12px 0"><h2 style="margin-top:0">' + title + '</h2>' + body + '</div>';
  const csv = (rows) => rows.map((r) => r.map((v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
  const saveCsv = (name, rows) => govSaveBlob(new Blob(['\ufeff' + csv(rows)], { type: 'text/csv;charset=utf-8' }), name);
  const fileName = (s) => String(s || 'cbt').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();

  /* ---------- teacher workspace ---------- */
  PUB.push('cbt-start');
  const blank = () => ({ cls: '', subject: '', other: '', kind: 'test', time: '30', title: '', marks: '1', show: 'after-submit', typed: '', skip: {} });
  let F = blank(), files = { q: null, a: null }, T = { exams: [], questions: [], loaded: false, loading: false, failed: '' }, pdfHtml = '', busy = false, sheetData = null, mySchool = '';

  const myClasses = () => (S.classes || []).filter((c) => S.sess !== 'teacher' || c.t === S.as);
  const curClass = () => { const list = myClasses(); let c = list.find((x) => x.n === F.cls); if (!c) { c = list[0]; F.cls = c ? c.n : ''; } return c; };
  const subjectsOf = (c) => (c?.subs || []).filter(Boolean);
  const curSubject = () => {
    const subs = subjectsOf(curClass());
    if (F.subject !== OTHER && !subs.includes(F.subject)) F.subject = subs[0] || OTHER;
    return F.subject === OTHER ? F.other.trim() : F.subject;
  };
  const bank = () => T.questions.filter((q) => q.subject === curSubject() && (!q.classId || q.classId === F.cls));

  const reload = async () => {
    const [e, q] = await Promise.all([api('/cbt/exams'), api('/cbt/questions')]);
    T.exams = e.exams || []; T.questions = q.questions || []; T.failed = '';
  };
  async function load() {
    T.loading = true;
    try { await reload(); } catch (e) { T.failed = err(e); }
    T.loaded = true; T.loading = false; paint();
  }
  // Repaint only the workspace so the page does not jump to the top.
  function paint() { const root = $('cbtRoot'); if (root) root.innerHTML = workspace(); }

  const opt = (v, label, cur) => '<option value="' + h(v) + '"' + (v === cur ? ' selected' : '') + '>' + h(label) + '</option>';
  const input = (key, label, attrs = '') => '<label>' + label + '<input data-cbt="' + key + '" value="' + h(F[key]) + '" ' + attrs + '></label>';
  const select = (key, label, pairs) => '<label>' + label + '<select data-cbt="' + key + '">' + pairs.map(([v, t]) => opt(v, t, F[key])).join('') + '</select></label>';
  const chosen = (k) => files[k] ? '<span class="mut">Selected: <b>' + h(files[k].name) + '</b></span>' : '';

  function workspace() {
    const head = '<div class="greet"><div><h1>CBT workspace</h1><p>Computer-based tests and exams for your school. CBT is free for schools for now.</p></div></div>';
    const failed = T.failed ? '<div class="box" style="padding:12px 16px"><p style="color:var(--red)">' + h(T.failed) + '</p><button class="btn o s" onclick="cbtRetry()">Try again</button></div>' : '';
    const c = curClass();
    if (!c) return head + failed + panel('No class yet', '<p class="mut">' + (S.sess === 'teacher' ? 'Ask the school owner to assign you to a class.' : 'Add a class and its subjects first, then come back here.') + '</p>' + (S.sess === 'teacher' ? '' : '<a class="btn f" href="#classes">Go to classes</a>'));
    const subject = curSubject(), subs = subjectsOf(c), qs = bank();

    const setup = panel('1. Class and subject',
      select('cls', 'Class', myClasses().map((x) => [x.n, x.n]))
      + select('subject', 'Subject', [...subs.map((s) => [s, s]), [OTHER, 'Other subject…']])
      + (F.subject === OTHER ? input('other', 'Subject name', 'placeholder="Type the subject"') + '<p class="mut">To add these scores to result sheets later, the subject must be on the class’s subject list.</p>' : '')
      + select('kind', 'Type', [['test', 'Test → CA (40)'], ['exam', 'Exam → Exam (60)']])
      + input('time', 'Time limit (minutes)', 'type="number" min="1" max="480" inputmode="numeric"')
      + input('title', 'Title (optional)', 'placeholder="First term test"')
      + select('show', 'Students see their score', [['after-submit', 'Yes, after submitting'], ['hidden', 'No, I will share it']]));

    const pdf = panel('2a. Upload questions from PDF',
      '<p class="mut">Number each question (1. 2. 3.) and put each option on its own line starting A. B. C. D. Add an answers PDF (for example <b>1. B&nbsp; 2. C</b>) or write <b>Answer: B</b> under each question. Embedded PDF pictures must also be attached below as image files named with their question number (for example <b>4.jpg</b>).</p>'
      + '<label>Questions PDF or photo<input data-cbtfile="q" type="file" accept="application/pdf,image/jpeg,image/png,.pdf"></label>' + chosen('q')
      + '<label>Answers PDF or photo (optional)<input data-cbtfile="a" type="file" accept="application/pdf,image/jpeg,image/png,.pdf"></label>' + chosen('a')
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn o" onclick="cbtPdfPreview()">Check PDF</button><button class="btn f" onclick="cbtPdfImport()">Create test from PDF</button></div>'
      + picInput + '<label>Marks per question (optional), e.g. 1=2, 5=3<input oninput="cbtMarks(this.value)"></label>'
      + '<div id="cbtPdfOut" style="margin-top:10px">' + pdfHtml + '</div>');

    const typed = panel('2b. Or type questions',
      '<p class="mut">Leave an empty line between questions. Mark the right one with <b>Answer: B</b>. For true/false, write the question and then <b>Answer: True</b>.</p>'
      + picInput + input('marks', 'Marks for each question', 'type="number" min="0.5" max="100" step="0.5"')
      + '<label>Questions<textarea data-cbt="typed" rows="9" placeholder="What is 2 + 2?&#10;A. 3&#10;B. 4&#10;Answer: B&#10;&#10;The sun rises in the east.&#10;Answer: True">' + h(F.typed) + '</textarea></label>'
      + '<button class="btn f" onclick="cbtCreateQuestions()">Save questions</button>');

    const picked = qs.filter((q) => !F.skip[q.id]);
    const create = panel('3. Create the exam', qs.length
      ? '<p class="mut"><b>' + picked.length + '</b> of ' + qs.length + ' saved ' + h(subject) + ' questions selected · ' + picked.reduce((n, q) => n + q.marks, 0) + ' marks</p>'
        + '<div style="max-height:260px;overflow:auto">' + qs.map((q) => '<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" style="width:auto;flex:none" data-cbtq="' + h(q.id) + '"' + (F.skip[q.id] ? '' : ' checked') + '><span>' + h(q.text) + '<br><span class="mut">Answer: ' + h(q.options[q.answer]) + '</span></span></label>').join('') + '</div>'
        + '<button class="btn f" onclick="cbtCreateExam()">Create exam</button>'
      : '<p class="mut">No saved questions for ' + h(subject || 'this subject') + ' in ' + h(c.n) + ' yet. Save some above first.</p>');

    const exams = panel('Your CBT exams', !T.loaded ? '<p class="mut">Loading…</p>' : T.exams.map((e) => {
      const b = (fn, label) => '<button class="btn o s" onclick="' + fn + '(\'' + h(e.id) + '\')">' + label + '</button>';
      return '<div style="padding:10px 0;border-bottom:1px solid var(--line,#ddd)"><b>' + h(e.title || e.subject) + '</b><div class="mut">' + h(e.classId) + ' · ' + h(e.kind) + ' · ' + e.durationMin + ' min · ' + e.maxScore + ' marks · ' + (e.status === 'closed' ? 'Closed' : 'Open') + '</div><div class="mut">Exam code: <b>' + h(e.code) + '</b></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + b('cbtAccess', 'PINs') + b('cbtMonitor', 'Monitor') + b('cbtResults', 'Results') + b('cbtToggleExam', e.status === 'closed' ? 'Reopen' : 'Close') + '</div></div>';
    }).join('') || '<p class="mut">No exams yet.</p>');

    return head + failed + setup + pdf + typed + create + exams + '<p class="mut">Students open <b>' + h(studentLink()) + '</b> and enter the exam code and their own PIN.</p>';
  }

  R.cbt = () => {
    const who = S.u?.schoolId || '';
    if (who !== mySchool) { mySchool = who; F = blank(); files = { q: null, a: null }; pdfHtml = ''; T = { exams: [], questions: [], loaded: false, loading: false, failed: '' }; }
    if (!T.loaded && !T.loading) { T.loading = true; setTimeout(load, 0); }
    return '<div id="cbtRoot">' + workspace() + '</div>';
  };
  addEventListener('hashchange', () => { if (location.hash !== '#cbt') { T.loaded = false; T.failed = ''; } });

  // Keep what was typed or chosen, so a redraw never loses it.
  document.addEventListener('input', (e) => { const k = e.target?.dataset?.cbt; if (k) F[k] = e.target.value; });
  document.addEventListener('change', (e) => {
    const d = e.target?.dataset || {};
    if (d.cbtfile) { files[d.cbtfile] = e.target.files[0] || files[d.cbtfile]; pdfHtml = ''; paint(); }
    else if (d.cbtq) { F.skip[d.cbtq] = !e.target.checked; paint(); }
    else if (d.cbt) { F[d.cbt] = e.target.value; if (['cls', 'subject', 'other'].includes(d.cbt)) paint(); }
  });

  const once = (fn) => async (...args) => { if (busy) return; busy = true; try { await fn(...args); } catch (e) { alertT(h(err(e))); } finally { busy = false; } };
  const needSubject = () => { const s = curSubject(); if (!s) throw new Error('Choose the subject first.'); return s; };

  // Blocks separated by blank lines. Never guesses a correct answer.
  function parseTyped(raw, marks) {
    return raw.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.split('\n').map((x) => x.trim()).filter(Boolean)).filter((l) => l.length).map((lines, n) => {
      const where = 'Question ' + (n + 1) + ': ';
      const at = lines.findIndex((x) => /^(correct\s+)?(answer|ans)\s*[:=\-]/i.test(x));
      if (at < 0) throw new Error(where + 'add a line such as "Answer: B".');
      const answerText = lines[at].replace(/^(correct\s+)?(answer|ans)\s*[:=\-]\s*/i, '').trim();
      const body = lines.filter((_, i) => i !== at);
      body[0] = (body[0] || '').replace(/^\d{1,3}\s*[.)]\s+/, '');
      const first = body.findIndex((x, i) => i > 0 && /^\(?A[.)]\s*/i.test(x));
      let text, options;
      if (first > 0) {
        text = body.slice(0, first).join(' ');
        options = [];
        for (const line of body.slice(first)) {
          const m = /^\(?([A-F])[.)]\s*(.*)$/i.exec(line);
          if (m) options.push(m[2]); else options[options.length - 1] += ' ' + line;
        }
      } else { text = body[0]; options = body.slice(1); }
      const tf = !options.length && /^(true|false)$/i.test(answerText);
      if (tf) options = ['True', 'False'];
      if (options.length < 2 || options.length > 6) throw new Error(where + 'give between two and six options.');
      let answer = options.findIndex((o) => o.toLowerCase() === answerText.toLowerCase());
      if (answer < 0 && /^[A-F][.)]?$/i.test(answerText)) answer = LETTERS.indexOf(answerText[0].toUpperCase());
      if (answer < 0 && /^\d$/.test(answerText)) answer = Number(answerText) - 1;
      if (answer < 0 || answer >= options.length) throw new Error(where + '"' + answerText + '" does not match any option.');
      return { text, options, answer, marks, type: tf ? 'true-false' : 'multiple-choice' };
    });
  }
  window.cbtParseTyped = parseTyped;

  const createQuestions = once(async () => {
    const subject = needSubject();
    if (!F.typed.trim()) throw new Error('Type at least one question.');
    const questions = parseTyped(F.typed, Number(F.marks) || 1);
    await post('/cbt/questions', { subject, classId: F.cls, questions: questions.map((q, i) => ({ ...q, imageRef: pics[i + 1] })) });
    pics = {}; F.typed = ''; await reload(); paint();
    alertT(questions.length + (questions.length === 1 ? ' question' : ' questions') + ' saved. Now press <b>Create exam</b> in step 3.');
  });

  let pics = {}, marksText = '';
  window.cbtPics = async (input) => {
    pics = {};
    for (const f of input.files) {
      const n = parseInt(f.name.match(/\d+/)?.[0] || '', 10); if (!n) continue;
      const bmp = await createImageBitmap(f), k = Math.min(1, 800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = bmp.width * k; c.height = bmp.height * k;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      pics[n] = c.toDataURL('image/jpeg', 0.7);
    }
    alertT(Object.keys(pics).length + ' picture(s) attached to question numbers ' + (Object.keys(pics).join(', ') || 'none: name files 1.jpg, 2.jpg…'));
  };
  window.cbtMarks = (v) => { marksText = v; };
  const picInput = '<label>Question pictures (optional). Name each file by its question number: 1.jpg, 4.png<input type="file" accept="image/*" multiple onchange="cbtPics(this)"></label>';
  const examFields = () => ({ classId: F.cls, subject: needSubject(), kind: F.kind, durationMin: Number(F.time) || 30, title: F.title.trim() || undefined, resultVisibility: F.show });
  const createExam = once(async () => {
    const questionIds = bank().filter((q) => !F.skip[q.id]).map((q) => q.id);
    if (!questionIds.length) throw new Error('Select at least one saved question.');
    await post('/cbt/exams', { ...examFields(), questionIds });
    F.title = ''; await reload(); paint();
    alertT('Exam created. Press <b>PINs</b> beside it to give each student access.');
  });

  const fileB64 = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file could not be read. Choose it again.')); r.readAsDataURL(f); });
  async function pdfBody(preview) {
    const fields = examFields();
    if (!files.q) throw new Error('Choose the questions PDF.');
    if (files.q.size > 8e6 || (files.a && files.a.size > 8e6)) throw new Error('Each file must be under 8 MB.');
    return { ...fields, questionsPdf: await fileB64(files.q), answersPdf: files.a ? await fileB64(files.a) : undefined, preview, pics, marksByNum: Object.fromEntries([...marksText.matchAll(/(\d+)\s*=\s*(\d+(?:\.\d+)?)/g)].map((m) => [m[1], Number(m[2])])) };
  }
  const pdfOut = (t) => { pdfHtml = t; const x = $('cbtPdfOut'); if (x) x.innerHTML = t; };
  const warn = (t) => '<p style="color:var(--red)">' + h(t) + '</p>';
  async function pdfRun(preview) {
    if (busy) return; busy = true;
    pdfOut('<p class="mut">' + (preview ? 'Reading the file…' : 'Creating the test…') + '</p>');
    try {
      const x = await post('/cbt/import', await pdfBody(preview));
      const skipped = (x.notes || []).map(warn).join('') + (x.skipped || []).map((k) => '<p class="mut">Question ' + h(k.num) + ' not imported: ' + h(k.reason) + (k.text ? '<br>' + h(k.text) : '') + (k.answer ? '<br>Answer key: ' + h(k.answer) : '') + '</p>').join('');
      if (preview) {
        pdfOut('<p><b>' + x.questions.length + ' questions found</b> · ' + x.totalMarks + ' marks</p>' + (x.problems || []).map(warn).join('') + skipped
          + x.questions.map((q) => '<div class="mut" style="margin:8px 0"><b>' + q.num + '. ' + h(q.text) + '</b><br>' + q.options.map((o, i) => (i === q.answer ? '✓ ' : '') + LETTERS[i] + '. ' + h(o)).join(' · ') + (q.imageRef ? '<br><img alt="Question ' + h(q.num) + ' picture" style="max-width:240px;max-height:180px;object-fit:contain" src="' + h(q.imageRef) + '">' : q.picture ? '<br><b style="color:var(--red)">Picture required; attach a question image.</b>' : '') + '</div>').join('')
          + ((x.problems || []).length ? '' : '<p class="mut">Looks right? Press <b>Create test from PDF</b>.</p>'));
      } else {
        files = { q: null, a: null }; F.title = ''; await reload();
        pdfHtml = '<p><b>Test created with ' + x.imported + ' questions.</b></p><p>Exam code: <b style="font-size:20px;letter-spacing:2px">' + h(x.examCode) + '</b></p><p class="mut">Press <b>PINs</b> beside the exam below to get each student’s PIN.</p>' + skipped;
        paint();
      }
    } catch (e) { pdfOut(warn(err(e))); } finally { busy = false; }
  }

  const find = (id) => T.exams.find((e) => e.id === id) || {};
  const table = (rows) => '<div class="tw" style="max-height:45vh;overflow:auto"><table class="sc" style="width:100%">' + rows.map((r, i) => '<tr>' + r.map((v) => (i ? '<td>' : '<th>') + h(v) + (i ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table></div>';
  const btn = (js, label, cls = 'btn o f') => '<button class="' + cls + '" onclick="' + js + '">' + label + '</button>';

  const access = once(async (id) => {
    const e = find(id), key = 'cbtpins:' + id;
    let issued = false; try { issued = !!localStorage[key]; } catch {}
    if (issued && !(await ask('New PINs will replace the ones you gave out before for this exam. Continue?'))) return;
    const x = await post('/cbt/exams/' + id + '/access', {});
    if (!x.access.length) throw new Error('This class has no students yet. Add students first.');
    try { localStorage[key] = '1'; } catch {}
    sheetData = { name: fileName(e.title) + '-pins.csv', rows: [['Student', 'PIN', 'Exam code', 'School ID', 'Link'], ...x.access.map((a) => [a.student, a.pin, x.examCode, S.u.schoolId, studentLink()])] };
    sheet('<h2>Student PINs</h2><p class="mut">Exam code <b>' + h(x.examCode) + '</b>. Save this list now: PINs are not shown again.</p>' + table([['Student', 'PIN'], ...x.access.map((a) => [a.student, a.pin])]) + '<p class="mut" style="word-break:break-all">' + h(studentLink()) + '</p>' + btn('cbtSheetCsv()', 'Download PIN list (CSV)', 'btn f') + btn('closeS()', 'Close'));
  });
  function ask(question) {
    return new Promise((done) => {
      const outside = (e) => { if (e.target.id === 'sheet') window.cbtAnswerAsk(false); };
      $('sheet').addEventListener('click', outside);
      window.cbtAnswerAsk = (v) => { $('sheet').removeEventListener('click', outside); closeS(); done(v); };
      sheet('<p>' + h(question) + '</p>' + btn('cbtAnswerAsk(true)', 'Yes, continue', 'btn f') + btn('cbtAnswerAsk(false)', 'Cancel'));
    });
  }

  const monitor = once(async (id) => {
    const rows = (await api('/cbt/exams/' + id + '/monitor')).monitor || [];
    const done = rows.filter((r) => r.status === 'submitted').length;
    sheet('<h2>Live monitor</h2><p>Started: <b>' + rows.length + '</b> · Submitted: <b>' + done + '</b> · In progress: <b>' + (rows.length - done) + '</b></p>' + (rows.length ? table([['Student', 'Answered', 'Status'], ...rows.map((r) => [r.student, r.answered + '/' + r.total, r.status])]) : '') + btn('cbtMonitor(\'' + h(id) + '\')', 'Refresh', 'btn f') + btn('closeS()', 'Close'));
  });

  const results = once(async (id) => {
    const e = find(id), got = await api('/cbt/exams/' + id + '/results'), rows = (got.results || []).sort((a, b) => String(a.student).localeCompare(String(b.student)));
    const data = [['Student', 'Score', 'Out of', '%', 'Status'], ...rows.map((r) => [r.student, r.score ?? '—', r.maxScore, r.percentage ?? '—', r.status])];
    sheetData = { name: fileName(e.title) + '-results', title: e.title, rows: data, code: got.code };
    sheet('<h2>Results</h2><p class="mut">' + h(e.title) + '</p>' + (rows.length
      ? table(data) + btn('cbtSheetPdf()', 'Download PDF', 'btn f') + btn('cbtSheetImage()', 'Download image') + btn('cbtSheetCsv()', 'Download CSV (Excel)') + btn('cbtPush(\'' + h(id) + '\')', 'Add scores to result sheets')
      : '<p class="mut">No student has started this exam yet.</p>') + btn('closeS()', 'Close'));
  });

  // A code-only slot for a CBT sheet: the server has already issued the code.
  const qrFor = (code, who) => govQrSlot({ code, n: '', stu: [who || ''] }, 0);
  // A clean copy of the results for the PDF or image file.
  async function exportResults(format) {
    const d = sheetData; if (!d) return;
    const node = document.createElement('div');
    node.innerHTML = '<div style="display:flex;gap:16px;align-items:center;margin-bottom:14px"><div style="flex:1"><h2 style="margin:0 0 4px;font-size:22px">' + h(S.u?.biz || 'School') + '</h2><p style="margin:0">' + h(d.title) + ' · Results</p></div>' + qrFor(d.code) + '</div><table style="border-collapse:collapse;width:100%;font-size:14px">' + d.rows.map((r, i) => '<tr>' + r.map((v) => '<td style="border:1px solid #888;padding:6px 8px;font-weight:' + (i ? 400 : 700) + '">' + h(v) + '</td>').join('') + '</tr>').join('') + '</table>'
      + govSignoff({ head: S.u?.own, signed: false });
    node.style.cssText = 'position:fixed;left:-9999px;top:0;width:700px;padding:24px;background:#fff;color:#111;font-family:Arial,sans-serif';
    document.body.appendChild(node);
    try { await govExport(node, d.name, format); } catch (e) { alertT(h(err(e))); } finally { node.remove(); }
  }

  const push = once(async (id) => {
    const e = find(id);
    if (!(await ask('Put these scores into the ' + e.targetColumn + ' column for ' + e.subject + ' in ' + e.classId + '? Existing scores there are replaced.'))) return;
    if (window.flushGovChanges) await window.flushGovChanges();
    const x = await post('/cbt/exams/' + id + '/push', { confirm: true });
    if (typeof loadMe === 'function') await loadMe();
    alertT(x.count + ' score(s) added to the result sheets.');
  });

  const toggleExam = once(async (id) => {
    await api('/cbt/exams/' + id, { method: 'PUT', body: JSON.stringify({ status: find(id).status === 'closed' ? 'scheduled' : 'closed' }) });
    await reload(); paint();
  });

  Object.assign(window, {
    cbtCreateQuestions: createQuestions, cbtCreateExam: createExam, cbtPdfPreview: () => pdfRun(true), cbtPdfImport: () => pdfRun(false),
    cbtAccess: access, cbtMonitor: monitor, cbtResults: results, cbtPush: push, cbtToggleExam: toggleExam,
    cbtSheetCsv: () => saveCsv(sheetData.name.replace(/(\.csv)?$/, '.csv'), sheetData.rows), cbtSheetPdf: () => exportResults('pdf'), cbtSheetImage: () => exportResults('png'),
    cbtRetry: () => { T.loaded = false; T.failed = ''; draw(); },
  });

  /* ---------- student ---------- */
  const KEY = 'gov-cbt-attempt';
  const fresh = () => ({ attempt: null, token: '', answers: {}, flags: {}, pending: {}, result: null, submitting: false, note: '' });
  let st = fresh(), tick = null, restored = false;
  const stop = () => { clearInterval(tick); tick = null; };
  const forget = () => { try { sessionStorage.removeItem(KEY); } catch {} };
  const stMsg = (t) => { const x = $('cbtStudentMsg'); if (x) x.textContent = t; };
  const setNote = (t) => { st.note = t; const x = $('cbtSaveNote'); if (x) x.textContent = t; };
  const left = () => Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
  const clock = () => Math.floor(left() / 60) + ':' + String(left() % 60).padStart(2, '0');

  function begin(attempt, token) {
    stop(); st = fresh(); st.attempt = attempt; st.token = token; st.answers = { ...(attempt.answers || {}) };
    for (const id of attempt.flags || []) st.flags[id] = true;
    // Use the server's remaining time, so a phone with a wrong clock still counts correctly.
    st.deadline = Date.now() + attempt.timeLeftMs;
    try { sessionStorage.setItem(KEY, JSON.stringify({ id: attempt.attemptId, token })); } catch {}
    tick = setInterval(onTick, 1000);
  }
  let lastTry = 0;
  function onTick() {
    const x = $('cbtClock'); if (x) x.textContent = 'Time left: ' + clock();
    if (Date.now() - lastTry < 5000) return;
    if (!left()) { lastTry = Date.now(); submit(true); }
    else if (Object.keys(st.pending).length) { lastTry = Date.now(); for (const q of Object.keys(st.pending)) send(q); }
  }
  async function send(qid) {
    const value = st.answers[qid], flag = !!st.flags[qid];
    if (value === undefined) return;
    st.pending[qid] = true; setNote('Saving…');
    try {
      await post('/public/cbt/attempt/' + st.attempt.attemptId + '/answer', { token: st.token, questionId: qid, answer: String(value), flag });
      if (st.answers[qid] === value) delete st.pending[qid];
      setNote(Object.keys(st.pending).length ? 'Saving…' : 'All answers saved');
    } catch (e) {
      if (e.code === 'expired' || e.status === 403) { delete st.pending[qid]; setNote(err(e)); }
      else setNote('Not saved yet. Check your connection; GOV will keep trying.');
    }
  }
  const progress = () => { const x = $('cbtCount'); if (x) x.textContent = Object.keys(st.answers).length + ' of ' + st.attempt.questions.length + ' answered'; };

  async function start() {
    const school = $('cbtSchool').value.trim().toLowerCase(), name = $('cbtStudent').value.trim(), code = $('cbtCode').value.trim(), pin = $('cbtPin').value.trim();
    if (!school || !name || !code || !pin) return stMsg('Enter all exam details.');
    if (busy) return; busy = true; stMsg('Starting…');
    try { const x = await post('/public/cbt/start', { schoolId: school, student: name, examCode: code, pin }); begin(x.attempt, x.token); draw(); }
    catch (e) { stMsg(err(e)); } finally { busy = false; }
  }
  async function submit(timeUp) {
    if (st.submitting || !st.attempt) return;
    st.submitting = true; setNote('Submitting…');
    try {
      await Promise.all(Object.keys(st.pending).map(send));
      if (!timeUp && Object.keys(st.pending).length) throw new Error('Some answers are not saved yet. Check your connection and try again.');
      const x = await post('/public/cbt/attempt/' + st.attempt.attemptId + '/submit', { token: st.token });
      stop(); forget(); st = fresh(); st.result = x; draw();
    } catch (e) {
      st.submitting = false;
      if (e.status === 403 || e.status === 401) { stop(); forget(); st = fresh(); st.result = { closed: err(e) }; draw(); }
      else { setNote(err(e)); if (!timeUp) alertT(h(err(e))); }
    }
  }
  async function restore() {
    restored = true;
    let saved; try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch {}
    if (!saved) return;
    try {
      const x = await api('/public/cbt/attempt/' + saved.id + '?token=' + encodeURIComponent(saved.token));
      begin(x, saved.token); if (location.hash === '#cbt-start') draw();
    } catch (e) { if (e.status === 401 || e.status === 403) forget(); }
  }

  R['cbt-start'] = () => {
    if (st.result) {
      const x = st.result;
      return '<h1>Student CBT</h1>' + panel(x.closed ? 'Exam closed' : 'Submitted', '<p>' + h(x.closed || (x.score === undefined ? 'Your answers were received. Your school will share your result.' : 'Score: ' + x.score + '/' + x.maxScore + ' (' + x.percent + '%) · ' + x.correct + ' of ' + x.total + ' correct')) + '</p>' + (x.code ? '<div style="display:flex;justify-content:center;margin:10px 0">' + qrFor(x.code, x.student) + '</div>' : '') + '<button class="btn f" onclick="cbtDone()">Done</button>');
    }
    if (!st.attempt) {
      if (!restored) setTimeout(restore, 0);
      return '<h1>Student CBT</h1><p class="mut">Enter the details supplied by your school.</p>' + panel('Start an exam', '<label>School ID<input id="cbtSchool" value="' + h(schoolId()) + '" autocapitalize="none"></label><label>Student full name<input id="cbtStudent" autocomplete="name"></label><label>Exam code<input id="cbtCode" autocapitalize="characters" autocomplete="off"></label><label>Personal PIN<input id="cbtPin" inputmode="numeric" autocomplete="off"></label><p id="cbtStudentMsg" class="mut"></p><button class="btn f" onclick="cbtStartStudent()">Start CBT</button>') + '<p class="mut">Your answers save as you go.</p>';
    }
    const q = st.attempt.questions || [];
    return '<h1>' + h(st.attempt.exam?.title || 'CBT exam') + '</h1>'
      + '<div class="banner" style="position:sticky;top:0;z-index:5"><b id="cbtClock">Time left: ' + clock() + '</b><span id="cbtCount">' + Object.keys(st.answers).length + ' of ' + q.length + ' answered</span></div><p class="mut" id="cbtSaveNote">' + h(st.note) + '</p>'
      + q.map((x, i) => '<div class="box" style="padding:14px 16px;margin:12px 0"><div class="mut">Question ' + (i + 1) + ' · ' + x.marks + (x.marks === 1 ? ' mark' : ' marks') + '</div><p><b>' + h(x.text) + '</b></p>' + (x.imageRef ? '<img alt="Question picture" style="max-width:100%" src="' + h(x.imageRef) + '">' : '')
        + (x.options || []).map((o, j) => '<label style="display:flex;gap:10px;align-items:center;font-weight:400;padding:8px 0"><input type="radio" style="width:auto;flex:none;margin:0" name="q-' + h(x.id) + '" ' + (String(st.answers[x.id]) === String(j) ? 'checked' : '') + ' onchange="cbtAnswer(\'' + h(x.id) + '\',' + j + ')"><span>' + h(o) + '</span></label>').join('')
        + '<button class="btn o s" onclick="cbtToggleFlag(\'' + h(x.id) + '\',this)">' + (st.flags[x.id] ? '⚑ Flagged' : 'Flag to review') + '</button></div>').join('')
      + '<button class="btn f" onclick="cbtSubmit()">Submit CBT</button>';
  };

  Object.assign(window, {
    cbtStartStudent: start,
    cbtAnswer: (qid, v) => { st.answers[qid] = String(v); progress(); send(qid); },
    cbtToggleFlag: (qid, el) => { st.flags[qid] = !st.flags[qid]; el.textContent = st.flags[qid] ? '⚑ Flagged' : 'Flag to review'; send(qid); },
    cbtSubmit: async () => {
      const missing = st.attempt.questions.length - Object.keys(st.answers).length;
      if (await ask((missing ? missing + ' question(s) not answered. ' : '') + 'Submit this CBT now?')) submit(false);
    },
    cbtDone: () => { st = fresh(); draw(); },
  });
})();
