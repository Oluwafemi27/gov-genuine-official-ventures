// Turns the text of a question PDF (and an optional answer-key PDF) into CBT questions.
// Pure functions so they can be tested without a PDF library; extractPdfText wraps pdf-parse.
const LETTERS = 'ABCDEF';
const idx = (l) => LETTERS.indexOf(String(l).toUpperCase());

function cleanLines(text) {
  return String(text || '').replace(/\r/g, '\n').replace(/\f/g, '\n').replace(/[\u00a0\t]+/g, ' ')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
    .filter((l) => !/^\d{1,3}$/.test(l) && !/^page\s+\d+(\s+of\s+\d+)?$/i.test(l) && !(l.length < 80 && /^(section|part)\s+[a-z0-9ivx]+\b/i.test(l)));
}

// "A. 3 B. 4 C. 5" on one line -> separate option lines.
function splitInlineOptions(line) {
  if (!/^\(?A[.)]\s/i.test(line)) return [line];
  const parts = line.split(/\s+(?=\(?[B-F][.)]\s)/);
  return parts.length > 1 ? parts : [line];
}

const OPTION = /^\(?([A-Fa-f])[.):]\)?\s*(.*)$/;
const QUESTION = /^(?:q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.):\-]\s*(.+)$/i;
const ANSWER_LINE = /^(?:correct\s+)?(?:answer|ans|key)\s*[:.\-]?\s*\(?(true|false|[A-Fa-f])\)?\s*$/i;
const MARKS = /\s*[\[(]\s*(\d+(?:\.\d+)?)\s*marks?\s*[\])]\s*/i;

// Exported quiz papers head every item "Question 3 of 40". Split on those headers so numbers inside the
// text are never mistaken for new questions.
const HEADER = /^question\s+(\d{1,3})\s+of\s+\d{1,3}$/i;
const PICTURE = '[[picture]]';

function parseBlocks(text) {
  const lines = String(text).replace(/(\d+\s*pts?\b[^\n]*?)?(Question\s+\d{1,3}\s+of\s+\d{1,3})/gi, '\n$2\n');
  const blocks = [];
  let cur = null, picture = false;
  for (const line of cleanLines(lines)) {
    if (line === PICTURE) { picture = true; continue; }
    const h = HEADER.exec(line);
    if (h) { cur = { num: Number(h[1]), lines: [], picture }; picture = false; blocks.push(cur); continue; }
    if (cur && !/^\d+\s*pts?\b/i.test(line)) cur.lines.push(line);
  }
  const questions = [], skipped = [], pictures = [];
  for (const b of blocks) {
    if (b.picture) pictures.push(b.num);
    const body = b.lines.join('\n').replace(/This question is designed[\s\S]*?manual assistance\./i, '').split('\n').filter(Boolean);
    if (body.some((l) => /^\d\.\s*\[\s*\]/.test(l))) { questions.push(...parseMatching(b.num, body)); continue; }
    const words = [], options = [];
    let answer = null, marks = 1;
    for (const line of body.flatMap(splitInlineOptions)) {
      const a = ANSWER_LINE.exec(line), o = OPTION.exec(line);
      if (a) answer = /^true$/i.test(a[1]) ? 0 : /^false$/i.test(a[1]) ? 1 : idx(a[1]);
      else if (o && idx(o[1]) === options.length) options.push(o[2].trim());
      else if (options.length) options[options.length - 1] += ` ${line}`;
      else { const m = MARKS.exec(line); if (m && !/\d\s*x\s*\d/i.test(line)) marks = Number(m[1]); words.push(line.replace(MARKS, ' ').trim()); }
    }
    const q = { num: b.num, text: words.join(' ').trim(), options, marks, answer };
    if (options.length < 2) skipped.push({ num: b.num, text: q.text, reason: 'Written answer: it cannot be auto-marked, so mark it by hand.' });
    else questions.push({ ...q, type: options.length === 2 && /^true$/i.test(options[0]) && /^false$/i.test(options[1]) ? 'true-false' : 'multiple-choice' });
  }
  return { questions, skipped, pictures };
}

// "1. [ ] sentence ___   A. word" tables become one multiple-choice question per row.
function parseMatching(num, lines) {
  const options = [], rows = [];
  for (let line of lines) {
    const o = /(?:^|\s)([A-F])\.\s+(\S+)$/.exec(line);
    if (o) { options[idx(o[1])] = o[2]; line = line.slice(0, o.index).trim(); }
    const r = /^\d\.\s*\[\s*\]\s*(.*)$/.exec(line);
    if (r) rows.push(r[1]);
    else if (rows.length && line) rows[rows.length - 1] += ` ${line}`;
  }
  return rows.map((text, i) => ({ num: `${num}.${i + 1}`, text: text.trim(), options: options.filter(Boolean), marks: 1, answer: null, type: 'multiple-choice' }));
}

// The written text beside each number in an answer key, for questions a teacher marks by hand.
function parseWrittenKey(text) {
  const map = new Map();
  for (const l of cleanLines(text)) { const m = /^(\d{1,3})[.)]?\s+(.+)$/.exec(l); if (m && !map.has(Number(m[1]))) map.set(Number(m[1]), m[2]); }
  return map;
}

function parseQuestions(text) {
  if ((String(text).match(/question\s+\d{1,3}\s+of\s+\d{1,3}/gi) || []).length > 1) return parseBlocks(text);
  const out = [], skipped = [];
  let cur = null, last = 0;
  const finish = () => {
    if (!cur) return;
    const q = { num: cur.num, text: cur.text.join(' ').trim(), options: cur.options.map((o) => o.trim()), marks: cur.marks, answer: cur.answer };
    if (q.options.length < 2) skipped.push({ num: q.num, reason: 'No answer options found. Only multiple-choice and true/false questions can be imported.' });
    else if (q.text.length < 2) skipped.push({ num: q.num, reason: 'No question text found.' });
    else {
      const tf = q.options.length === 2 && /^true$/i.test(q.options[0]) && /^false$/i.test(q.options[1]);
      out.push({ ...q, type: tf ? 'true-false' : 'multiple-choice' });
    }
    cur = null;
  };
  for (const raw of cleanLines(text).filter((l) => l !== PICTURE)) for (const line of splitInlineOptions(raw)) {
    const a = ANSWER_LINE.exec(line);
    if (a && cur) { cur.answer = /^true$/i.test(a[1]) ? 0 : /^false$/i.test(a[1]) ? 1 : idx(a[1]); continue; }
    const o = OPTION.exec(line);
    if (o && cur && idx(o[1]) === cur.options.length) { cur.options.push(o[2]); continue; }
    const q = QUESTION.exec(line);
    if (q && (!cur || Number(q[1]) === last + 1) && !(o && cur && cur.options.length)) {
      finish(); last = Number(q[1]);
      cur = { num: last, text: [], options: [], marks: 1, answer: null };
      let body = q[2]; const m = MARKS.exec(body); if (m) { cur.marks = Number(m[1]); body = body.replace(MARKS, ' '); }
      cur.text.push(body.trim()); continue;
    }
    if (!cur) continue;
    if (cur.options.length) cur.options[cur.options.length - 1] += ` ${line}`;
    else { const m = MARKS.exec(line); if (m) { cur.marks = Number(m[1]); cur.text.push(line.replace(MARKS, ' ').trim()); } else cur.text.push(line); }
  }
  finish();
  return { questions: out, skipped };
}

// "1. B  2. C  3.A" / "1-B" / "1) True" -> Map(number -> 'B' | 'True' ...). The first answer for a number wins.
function parseAnswerKey(text) {
  const map = new Map(), re = /(?<![\d])(\d{1,3})\s*[.):\-–]?\s*\(?(True|False|[A-Fa-f]|T)\)?(?![A-Za-z])/gi;
  // Matching rows such as "25 1. D (their); 2. C (them)" are keyed 25.1, 25.2 ...
  for (const row of cleanLines(text)) {
    const head = /^(\d{1,3})\s+(?=1\.\s*[A-F]\b)/.exec(row);
    if (head) for (const m of row.slice(head[0].length).matchAll(/(\d)\.\s*([A-F])\b/g)) map.set(`${head[1]}.${m[1]}`, m[2]);
  }
  for (const m of String(text || '').replace(/\s+/g, ' ').matchAll(re)) if (!map.has(Number(m[1]))) map.set(Number(m[1]), m[2]);
  return map;
}

function applyAnswers(questions, key) {
  const missing = [], invalid = [];
  for (const q of questions) {
    let a = q.answer;
    if (key && key.has(q.num)) {
      const v = String(key.get(q.num));
      a = /^true$/i.test(v) ? 0 : /^false$/i.test(v) ? 1 : /^t$/i.test(v) && q.options.length === 2 ? 0 : /^f$/i.test(v) && q.options.length === 2 ? 1 : idx(v);
    }
    if (a === null || a === undefined || a < 0) missing.push(q.num);
    else if (a >= q.options.length) invalid.push(q.num);
    else q.answer = a;
  }
  return { missing, invalid };
}

async function extractPdfText(buffer) {
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw Object.assign(new Error('That file is not a PDF'), { status: 400, expose: true });
  let pdfjs;
  try {
    // pdf.js wants these browser classes when the optional canvas package is absent. Text extraction never draws.
    for (const n of ['DOMMatrix', 'ImageData', 'Path2D']) if (!globalThis[n]) globalThis[n] = class {};
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch (e) {
    console.error('pdf.js failed to load', e);
    throw Object.assign(new Error('PDF reading is not working on the server right now. Please type the questions instead and tell GOV support.'), { status: 503, expose: true, cause: e });
  }
  try {
    const task = pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, isEvalSupported: false, disableFontFace: true, verbosity: 0 });
    const doc = await task.promise;
    const lines = [];
    for (let n = 1; n <= Math.min(doc.numPages, 80); n++) {
      const items = (await (await doc.getPage(n)).getTextContent()).items.filter((i) => typeof i.str === 'string');
      let line = '', y = null;
      const start = lines.length;
      for (const it of items) {
        const iy = it.transform ? it.transform[5] : 0;
        if (y !== null && Math.abs(iy - y) > 3 && line) { lines.push(line); line = ''; }
        line += (line && !/\s$/.test(line) && !/^\s/.test(it.str) && Math.abs(iy - y) <= 3 ? ' ' : '') + it.str; y = iy;
        if (it.hasEOL) { lines.push(line); line = ''; y = null; }
      }
      if (line) lines.push(line);
      lines.push('');
      // Pictures (often the reading passage itself) carry no text, so flag the page for the teacher.
      // Small images (tick boxes, radio buttons) are not counted.
      const ops = await (await doc.getPage(n)).getOperatorList();
      if (ops.fnArray.some((f, i) => f === pdfjs.OPS.paintImageXObject && ops.argsArray[i][1] >= 200 && ops.argsArray[i][2] >= 100)) lines.splice(start, 0, PICTURE);
    }
    await task.destroy();
    return lines.join('\n');
  } catch (e) {
    if (e.expose) throw e;
    throw Object.assign(new Error('That PDF could not be read. It may be damaged or password-protected.'), { status: 422, expose: true });
  }
}

module.exports = { parseQuestions, parseAnswerKey, parseWrittenKey, applyAnswers, extractPdfText };
