/* GOV result templates. Loaded after gov-features.js.
   Junior (Nursery to Primary 6): teal term report sheet.   Senior (JSS and SS): navy and gold academic performance report.
   "Auto" (the default) picks by class name. The four older designs still work when a school chooses one of them. */
(() => {
  'use strict';
  const NEW = [['Auto', 'Junior sheet for Nursery to Primary 6, Senior report for JSS and SS'], ['Junior', 'Teal term report sheet for Nursery to Primary 6'], ['Senior', 'Navy and gold report for JSS and SS']];
  NEW.slice().reverse().forEach((d) => { if (!RT.some((x) => x[0] === d[0])) RT.unshift(d); });

  const SENIOR_RE = /\b(jss|sss|ss|senior|year\s*(7|8|9|1[0-3])|basic\s*[789]|grade\s*(7|8|9|1[0-2]))\b/i;
  const JUNIOR_RE = /nursery|\bnur\b|kg\b|kindergarten|creche|crèche|reception|pre[- ]?(nursery|school|k)|primary|\bpry\b|basic\s*[1-6]\b|grade\s*[1-6]\b|year\s*[1-6]\b/i;
  const isJunior = (c) => { const n = String((c && c.n) || ''); return !SENIOR_RE.test(n) && JUNIOR_RE.test(n); };
  const RM = { A: 'Excellent', B: 'Very good', C: 'Good', D: 'Fair', E: 'Pass', F: 'Needs improvement' };
  const SCALE = [['A', '70-100'], ['B', '60-69'], ['C', '50-59'], ['D', '45-49'], ['E', '40-44'], ['F', '0-39']];
  const TRAITS = () => AFF.filter((x) => x !== 'Height' && x !== 'Weight');
  const approved = (c) => c.st === 'Approved' || c.pub;
  const up = (t) => esc(String(t || '').toUpperCase());

  /* ---------- shared by every result: GOV QR code and sign-off lines ---------- */
  const signedClass = (c) => c.st === 'Approved' || !!c.pub;
  const codes = {};
  const classKeyOf = (n, t, ss) => [n, t, ss].join('|');
  const qrUrl = (code) => { const id = encodeURIComponent((S.u && S.u.schoolId) || new URLSearchParams(location.search).get('school') || ''); return location.origin + '/?' + (id ? 'school=' + id + '&' : '') + '#verify-' + code; };
  function qrInner(code) {
    const q = qrcode(0, 'M'), url = qrUrl(code); q.addData(url); q.make();
    return `<a class="gqr-box" href="${esc(url)}">${q.createSvgTag({ scalable: true, margin: 3 })}</a><span>Scan to verify on GOV<br>${esc(code.slice(0, 12))}<br>${esc(code.slice(12))}</span>`;
  }
  const qrNote = (box, text) => `<span class="gqr-box gqr-wait">${box}</span><span>${text}</span>`;
  const hook = (js) => `<img class="fit-hook" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" onload="${js}">`;
  // The code for one pupil's result. Signed results without one yet are filled in as soon as GOV issues it.
  window.govQrSlot = (c, k) => {
    const student = c.stu[k] || '', known = c.code || (codes[classKeyOf(c.n, c.term || '', c.sess || '')] || {})[student];
    if (known) return `<div class="gqr">${qrInner(known)}</div>`;
    if (!signedClass(c)) return `<div class="gqr">${qrNote('Not signed', 'GOV QR code is added when the head signs')}</div>`;
    return `<div class="gqr" data-pending="1" data-n="${esc(c.n)}" data-t="${esc(c.term || '')}" data-s="${esc(c.sess || '')}" data-stu="${esc(student)}">${qrNote('…', 'Getting GOV QR code')}${hook('govFillQr(this.parentNode)')}</div>`;
  };
  const loading = {};
  function fetchCodes(n, t, ss) {
    const key = classKeyOf(n, t, ss);
    return loading[key] || (loading[key] = (async () => {
      try {
        if (window.flushGovChanges) await window.flushGovChanges();
        const got = (await window.GOVPost('/codes', { className: n, term: t, session: ss })).codes || {};
        const c = [...(S.classes || []), ...(S.archives || [])].find((x) => x.n === n && (x.term || '') === t && (x.sess || '') === ss);
        if (c) codes[key] = Object.fromEntries(c.stu.map((name, i) => [name, got[i]]));
      } catch (e) { console.warn(e); } finally { delete loading[key]; }
    })());
  }
  window.govFillQr = async (root) => {
    const slots = root.matches('.gqr[data-pending]') ? [root] : [...root.querySelectorAll('.gqr[data-pending]')];
    for (const el of slots) {
      const { n, t, s: ss, stu } = el.dataset;
      await fetchCodes(n, t, ss);
      const code = (codes[classKeyOf(n, t, ss)] || {})[stu];
      if (code) { el.innerHTML = qrInner(code); delete el.dataset.pending; }
      else el.innerHTML = qrNote('!', 'QR code not loaded. Check your connection.');
    }
    return !root.querySelector('.gqr[data-pending]') && !(root.matches('.gqr') && root.dataset.pending);
  };
  // Signature and stamp each sit on their own ruled line, named underneath.
  window.govSignoff = (o) => {
    const slot = (img, label, who, cls) => `<div class="gs ${cls || ''}"><div class="gs-ink">${img}</div><div class="gs-line"></div><b>${label}</b><span>${esc(who)}</span></div>`;
    const sig = o.signed && o.sig ? `<img src="${esc(o.sig)}" alt="Head of school’s signature">` : '';
    const stamp = o.signed && o.stamp ? `<img src="${esc(o.stamp)}" alt="Official school stamp">` : '';
    return `<div class="gsign">${slot('', 'Signature', 'Class teacher' + (o.teacher ? ': ' + o.teacher : ''))}${slot(sig, 'Signature', 'Head of school' + (o.head ? ': ' + o.head : ''))}${slot(stamp, 'Stamp', 'Official school stamp', 'gs-stamp')}<p>Date signed: <b>${esc(o.date || '______________')}</b></p></div>`;
  };

  function ctx(c, k) {
    const s = c.sc[k] || {}, school = S.u || {}, a = avg(c, k), term = TERM(c), sess = c.sess || term.split(' ').pop();
    const termName = term.split(' ').slice(0, -1).join(' ') || term;
    const rows = c.subs.map((x) => { const v = s[x] || ['', ''], ok = v[0] !== '' && v[1] !== '' && v[0] != null && v[1] != null, total = (+v[0] || 0) + (+v[1] || 0); return { name: x, ca: ok ? +v[0] : '', ex: ok ? +v[1] : '', total: ok ? total : '', grade: ok ? gr(total) : '' }; });
    const scored = rows.filter((r) => r.total !== '');
    return {
      c, k, s, school, a, term, termName, sess, rows, scored, student: c.stu[k] || '', size: c.size || c.stu.length,
      pos: c.position || c.stu.filter((_, i) => avg(c, i) > a).length + 1, sumTotal: scored.reduce((n, r) => n + r.total, 0), max: c.subs.length * 100,
      traits: (c.aff || {})[k] || {}, skills: (c.skill || {})[k] || {}, att: (c.att || {})[k] || '', days: c.daysOpen || school.opened || '',
      teacher: c.teacherName || (c.t != null && S.team[c.t] ? S.team[c.t].n : ''), signed: approved(c),
      next: c.nextTerm || school.nxt || '', logo: school.logo || '', date: c.ad || '',
    };
  }
  const sign = (x) => govSignoff({ teacher: x.teacher, head: x.school.own, sig: x.school.sig, stamp: x.school.stampImg, date: x.date, signed: x.signed });
  const hit = '<img class="fit-hook" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" onload="govFitTemplate(this)">';

  /* ------------------------------ Senior ------------------------------ */
  function senior(x) {
    const { school: u, c } = x, grade = x.scored.length ? gr(x.a) : '';
    const logo = x.logo ? `<img class="t-lg" src="${esc(x.logo)}" alt="School logo">` : `<span class="t-lg t-ini">${esc((u.biz || 'S')[0])}</span>`;
    const rows = x.rows.map((r, i) => `<tr><td class="t-l">${i + 1}.&nbsp; ${up(r.name)}</td><td>${r.ca}</td><td>${r.ex}</td><td class="t-b">${r.total}</td><td class="t-b">${r.grade}</td></tr>`).join('');
    const attrs = [...TRAITS().map((t) => [t, x.traits[t]]), ...SKILLS.map((t) => [t, x.skills[t]])].map(([t, v]) => `<tr><td>${esc(t)}</td><td class="t-n">${v || '—'}</td></tr>`).join('');
    const scale = SCALE.map(([g, r]) => `<tr><td>${g} (${r})</td><td>${RM[g]}</td></tr>`).join('');
    return `<article class="rc-tpl sr${x.rows.length > 13 ? ' dense' : ''}" data-w="703"><div class="sr-in">
<header class="sr-head">${logo}<div class="sr-school"><h2>${up(u.biz || 'School')}</h2>${u.addr || u.city ? `<p class="t-ad">${up(u.addr || u.city)}</p>` : ''}${u.tag ? `<p class="t-mo">Motto: ${esc(u.tag)}</p>` : ''}</div>${govQrSlot(c, x.k)}</header>
<h3 class="sr-title">STUDENT’S ACADEMIC PERFORMANCE REPORT</h3><p class="sr-sub">${up(x.termName)} EXAMINATION REPORT ▪ ${esc(x.sess)} SESSION</p>
<div class="sr-grid"><div class="r1"><span>NAME OF STUDENT:</span> <b>${up(x.student)}</b></div><div class="r2a"><span>CLASS:</span> <b>${up(c.n)}</b></div><div class="r2b"><span>TERM:</span> <b>${esc(x.termName)}</b></div><div class="r1"><span>OUT OF:</span> <b>${x.size} Students</b></div>
<div class="r3a"><span>TOTAL MARKS:</span> <b>${x.scored.length ? `${x.sumTotal} / ${x.max}` : '—'}</b></div><div class="r3b"><span>PERCENTAGE:</span> <b>${x.scored.length ? x.a.toFixed(1) + '%' : '—'}</b></div><div class="r3c"><span>GRADE:</span> <b>${grade ? `${grade} (${RM[grade]})` : '—'}</b></div><div class="r1"><span>NEXT TERM COMMENCES:</span> <b>${esc(x.next || '—')}</b></div></div>
<div class="sr-marks">${x.logo ? `<img class="t-wm" src="${esc(x.logo)}" alt="">` : ''}<table class="t-tb"><thead><tr><th class="t-l">SUBJECT</th><th>TEST<small>(40)</small></th><th>EXAM<small>(60)</small></th><th>TOTAL<small>(100)</small></th><th>GRADE</th></tr></thead><tbody>${rows}</tbody></table></div>
<div class="sr-low"><div class="t-bx"><div class="t-bh">Affective &amp; Psychomotor Attributes</div><table class="t-tb2"><tr><td></td><td class="t-n t-sm">1 to 5</td></tr>${attrs}</table></div>
<div class="t-bx t-sc"><div class="t-bh">Grading Scale</div><table class="t-tb2">${scale}</table></div>
<div class="t-bx t-cm"><div class="t-bh">Official Comments &amp; Endorsement</div><div class="t-cb"><b>Class Teacher’s Report:</b><p>${esc((c.cm || {})[x.k] || '—')}</p></div><div class="t-cb t-last"><b>Principal’s Remarks:</b><p>${esc(c.prm || '—')}</p></div></div></div>
${sign(x)}
<p class="sr-foot">Position: <b>${x.pos}</b> of ${x.size}${(c.promoted || {})[x.k] ? ` &nbsp;▪&nbsp; Promoted to: <b>${esc(c.promoted[x.k])}</b>` : ''}${x.att ? ` &nbsp;▪&nbsp; Attendance: <b>${esc(x.att)}${x.days ? ' / ' + esc(x.days) : ''}</b>` : ''}</p></div>${hit}</article>`;
  }

  /* ------------------------------ Junior ------------------------------ */
  function junior(x) {
    const { school: u, c } = x, grade = x.scored.length ? gr(x.a) : '';
    const logo = x.logo ? `<img class="t-lg" src="${esc(x.logo)}" alt="School logo">` : `<span class="t-lg t-ini">${esc((u.biz || 'S')[0])}</span>`;
    const rows = x.rows.map((r) => `<tr><td class="t-l">${esc(r.name)}</td><td>${r.ca}</td><td>${r.ex}</td><td class="t-b">${r.total}</td><td class="t-b">${r.grade}</td><td class="t-rm">${r.grade ? RM[r.grade] : ''}</td></tr>`).join('');
    const aff = TRAITS().map((t) => `<tr><td>${esc(t)}</td><td class="t-n">${x.traits[t] || ''}</td></tr>`).join('');
    const psy = SKILLS.map((t) => `<tr><td>${esc(t)}</td><td class="t-n">${x.skills[t] || ''}</td></tr>`).join('');
    const fld = (l, v, w) => `<div class="t-f" style="flex:${w || 1}"><b>${l}</b><span>${esc(v)}</span></div>`;
    return `<article class="rc-tpl jr${x.rows.length > 13 ? ' dense' : ''}" data-w="703"><div class="jr-band"></div>
<header class="jr-head">${logo}<div><h2>${up(u.biz || 'School')}</h2>${u.tag ? `<h4>${up(u.tag)}</h4>` : ''}<p>${esc(u.addr || u.city || '')}${u.wa || u.phone ? ` ▪ Tel: ${esc(u.wa || u.phone)}` : ''}</p></div>${govQrSlot(c, x.k)}</header><div class="jr-gold"></div>
<div class="jr-title">TERM REPORT SHEET ▪ ACADEMIC RECORD</div>
<div class="jr-fields"><div class="t-rw">${fld('Pupil’s Name:', x.student, 3)}${fld('Gender:', (c.sex || {})[x.k] || '', 1.2)}</div>
<div class="t-rw">${fld('Class / Grade:', c.n, 1.2)}${fld('Term:', x.termName, 1.2)}${fld('Session:', x.sess, 1)}</div>
<div class="t-rw">${fld('Registration No:', (c.adm || {})[x.k] || '', 1.3)}${fld('Age:', (c.age || {})[x.k] || '', .7)}${fld('No. in Class:', x.size, .9)}${fld('Attendance:', x.att ? `${x.att} / ${x.days}` : '', 1)}</div></div>
<div class="jr-main"><div class="jr-l"><table class="t-tb"><thead><tr><th class="t-l">SUBJECT</th><th>CONT. ASSESSMENT<small>(40)</small></th><th>EXAM<small>(60)</small></th><th>TOTAL<small>(100)</small></th><th>GRADE</th><th>REMARKS</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="6">TOTAL MARKS: <b>${x.scored.length ? x.sumTotal : '____'}</b> / ${x.max} &nbsp; PERCENTAGE: <b>${x.scored.length ? x.a.toFixed(1) : '____'}</b>% &nbsp; GRADE: <b>${grade || '____'}</b> &nbsp; POSITION: <b>${x.pos}</b> / ${x.size}</td></tr></tfoot></table></div>
<div class="jr-r"><div class="t-bx"><div class="t-bh">AFFECTIVE DOMAIN (Rating: 1 - 5)</div><table class="t-tb2">${aff}</table></div><div class="t-bx"><div class="t-bh">PSYCHOMOTOR &amp; SKILLS (1 - 5)</div><table class="t-tb2">${psy}</table></div>
<div class="t-bx t-key"><div class="t-bh">GRADING KEY</div><p>${SCALE.map(([g, r]) => `${g}: ${r} (${RM[g]})`).join(' • ')}</p></div></div></div>
<div class="jr-rem"><div class="t-ln1"><b>Class Teacher’s Remark:</b> <span>${esc((c.cm || {})[x.k] || '')}</span></div>
<div class="t-ln1"><b>Principal’s / Headteacher’s Comment:</b> <span>${esc(c.prm || '')}</span></div>
<div class="t-ln1"><b>Resumption Date for Next Term:</b> <span>${esc(x.next)}</span></div>${sign(x)}</div><div class="jr-band t-b"></div>${hit}</article>`;
  }

  const prev = resultSheet;
  resultSheet = function (c, k) {
    const choice = (S.u && S.u.rt) || c.rt || 'Auto';
    if (!NEW.some((d) => d[0] === choice)) return prev(c, k);
    const x = ctx(c, k), junior_ = choice === 'Junior' || (choice === 'Auto' && isJunior(c));
    return `<div class="report-tools"><button class="btn o s" onclick="downloadTranscriptPdf(this)">Download PDF</button><button class="btn o s" onclick="downloadTranscriptImage(this)">Download image</button><button class="btn o s" onclick="printTranscript(this)">Print</button></div>${junior_ ? junior(x) : senior(x)}`;
  };
  window.govTemplateKind = (c) => (isJunior(c) ? 'Junior' : 'Senior');

  // Scale the fixed A4-width sheet down to fit phones and narrow columns.
  const fit = (el) => { if (!el || !el.parentElement) return; el.style.zoom = ''; const p = el.parentElement, cs = getComputedStyle(p), w = p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), base = Number(el.dataset.w) || 703; if (w && w < base) el.style.zoom = String(Math.max(.4, (w - 2) / base)); };
  window.govFitTemplate = (img) => fit(img.closest('.rc-tpl'));
  addEventListener('resize', () => document.querySelectorAll('.rc-tpl').forEach(fit));

  // A made-up pupil, so every layout can be previewed before the school has registered anyone.
  const SAMPLE_SUBS = ['English Language', 'Mathematics', 'Basic Science', 'Social Studies', 'Civic Education', 'Computer Studies'];
  const sample = () => ({ n: 'JSS 1', subs: SAMPLE_SUBS, stu: ['Sample Pupil'], sc: { 0: Object.fromEntries(SAMPLE_SUBS.map((x, i) => [x, [28 + (i * 3) % 10, 38 + (i * 7) % 18]])) }, st: 'Scoring', pub: 0, term: (S.u && S.u.term) || 'First Term', sess: (S.u && S.u.sess) || '2026/27' });
  const previewSource = () => (S.classes || []).find((x) => x.stu.length && x.subs.length) || sample();
  // The sheet for one named layout, without changing what the school has saved.
  const sheetFor = (name, c) => { const was = S.u.rt; S.u.rt = name; try { return resultSheet(c, 0); } finally { if (was === undefined) delete S.u.rt; else S.u.rt = was; } };
  const bare = (html) => html.replace(/^<div class="report-tools">[\s\S]*?<\/div>/, '');
  const fitThumbs = () => document.querySelectorAll('#app .rt-thumb').forEach((t) => t.style.setProperty('--k', (t.clientWidth / 733).toFixed(3)));
  addEventListener('resize', fitThumbs);
  window.govPickResult = (name) => { const y = scrollY; S.u.rt = name; save(); draw(); scrollTo(0, y); if (window.govToast) govToast(`${name} template applied`); };
  R.rdesign = () => {
    const cur = (S.u && S.u.rt) || 'Auto', c = previewSource(), real = c.stu[0] !== 'Sample Pupil';
    setTimeout(fitThumbs, 0);
    return `<header class="ph2"><div><h1>Result design</h1><p class="sub">Choose how every signed result looks to parents and teachers.</p></div></header>`
      + `<section class="pn"><h2>Result templates</h2><div class="rt-grid">${RT.map((t) => `<div class="rt-card ${cur === t[0] ? 'on' : ''}"><div class="rt-thumb" aria-hidden="true"><div class="rt-scale" inert>${bare(sheetFor(t[0], c))}</div></div><button type="button" class="rt-pick" aria-pressed="${cur === t[0]}" onclick="govPickResult('${t[0]}')"><b>${t[0]}${cur === t[0] ? ' ✓' : ''}</b><span>${esc(t[1])}</span></button></div>`).join('')}</div></section>`
      + `<section class="pn"><h2>Preview: ${esc(cur)}</h2><p class="mut" style="margin-top:0">${real ? `Shown with ${esc(c.stu[0])} from ${esc(c.n)}.` : 'Shown with a sample pupil. Add students to a class to preview your own.'} Only you can see this preview.</p>${sheetFor(cur, c)}</section>`;
  };

  const css = document.createElement('style');
  css.textContent = `
.rc-tpl{box-sizing:border-box;width:703px;max-width:none;margin:12px auto 24px;color:#14213d;font:11.5px/1.25 Arial,Helvetica,sans-serif;position:relative;-webkit-print-color-adjust:exact;print-color-adjust:exact;text-align:left;overflow:hidden}
.rc-tpl *{box-sizing:border-box}.rc-tpl table{border-collapse:collapse;width:100%}.rc-tpl img{max-width:100%}
.rc-tpl .t-lg{width:70px;height:70px;object-fit:contain}.rc-tpl .t-lg.t-ini{display:flex;align-items:center;justify-content:center;border-radius:50%;background:currentColor;color:#fff;font:700 30px/1 Georgia,serif}
.rc-tpl .t-lg.t-ini{background:#1d2f57}
/* ---- Senior ---- */
.rc-tpl.sr{background:#fbf8ee;border:3px solid #1d2f57;box-shadow:inset 0 0 0 5px #fbf8ee,inset 0 0 0 6.5px #b99a58;color:#16264a;min-height:994px}
.sr-in{padding:22px 26px 16px}
.sr-head{display:grid;grid-template-columns:96px 1fr 96px;gap:10px;align-items:center}
.sr-school{text-align:center}.sr-school h2{margin:0;font:700 25px/1.05 Georgia,'Times New Roman',serif;color:#1d2f57;letter-spacing:.2px}.sr-school .t-ad{margin:5px 0 0;font-weight:700;font-size:13px;color:#111}.sr-school .t-mo{margin:2px 0 0;font-size:12px;color:#333}
.sr-title{margin:14px 0 0;text-align:center;font:700 17px/1.1 Arial,sans-serif;color:#1d2f57}.sr-sub{margin:3px 0 10px;text-align:center;font-size:12.5px;color:#111}
.sr-grid{display:grid;grid-template-columns:2fr 1fr 1fr;border:1px solid #333;margin-bottom:12px;background:#fffdf6}
.sr-grid>div{padding:5px 8px;border-bottom:1px solid #333;font-size:12px}.sr-grid>div:last-child{border-bottom:0}.sr-grid span{color:#333}.sr-grid b{font-size:13px;color:#111}
.sr-grid .r1{grid-column:1/-1}.sr-grid .r2a{grid-column:1/3;border-right:1px solid #333}.sr-grid .r2b{grid-column:3}
.sr-grid .r3a{grid-column:1;border-right:1px solid #333}.sr-grid .r3b{grid-column:2;border-right:1px solid #333}.sr-grid .r3c{grid-column:3}
.sr-marks{position:relative;margin-bottom:12px}.sr-marks .t-wm{position:absolute;left:50%;top:50%;width:250px;height:250px;object-fit:contain;transform:translate(-50%,-50%);opacity:.09;pointer-events:none}
.rc-tpl.sr .t-tb{position:relative;background:transparent}.rc-tpl.sr .t-tb th{background:#f3e8c8;border:1px solid #333;padding:5px 4px;font-size:11.5px;text-align:center;color:#111}.rc-tpl.sr .t-tb th small{display:block;font-weight:400;font-size:10px}.rc-tpl.sr .t-tb th.t-l,.rc-tpl.sr .t-tb td.t-l{text-align:left;padding-left:8px}
.rc-tpl.sr .t-tb td{border:1px solid #333;text-align:center;padding:6px 4px;font-size:15px;height:31px}.rc-tpl.sr .t-tb td.t-l{font-size:11.5px;color:#111}.rc-tpl.sr .t-tb td.t-b{font-weight:700;font-size:15.5px}
.rc-tpl.sr.dense .t-tb td{height:24px;padding:3px 4px;font-size:13px}
.sr-low{display:grid;grid-template-columns:1.15fr .85fr 1.5fr;gap:8px;align-items:stretch}
.rc-tpl.sr .t-bx{border:1px solid #333;background:#fffdf6;display:flex;flex-direction:column}.rc-tpl.sr .t-bh{background:#f3e8c8;border-bottom:1px solid #333;padding:5px 7px;font-weight:700;font-size:11.5px;color:#111}
.rc-tpl.sr .t-tb2 td{border-bottom:1px solid #999;padding:4px 7px;font-size:11.5px;color:#111}.rc-tpl.sr .t-tb2 tr:last-child td{border-bottom:0}.rc-tpl.sr .t-tb2 td.t-n{text-align:center;border-left:1px solid #999;width:34%}.rc-tpl.sr .t-tb2 td.t-sm{font-size:10px;color:#444}
.rc-tpl.sr .t-sc td:first-child{width:46%}
.rc-tpl.sr .t-cb{padding:6px 8px 4px;font-size:11px;border-bottom:1px solid #333;flex:1;position:relative}.rc-tpl.sr .t-cb.t-last{border-bottom:0}.rc-tpl.sr .t-cb p{margin:2px 0 4px;min-height:26px;color:#111}
.rc-tpl.sr .t-sg{position:relative;display:flex;flex-direction:column;align-items:flex-end;margin-top:2px;min-height:44px}.rc-tpl.sr .t-sg .t-ink{height:30px;display:flex;align-items:flex-end;margin-right:6px}.rc-tpl.sr .t-sg .t-ink img{max-height:30px;max-width:110px}
.rc-tpl.sr .t-sg .t-sl{border-top:1px solid #333;min-width:150px;text-align:center;font-size:10.5px;padding-top:2px;color:#111}.rc-tpl.sr .t-sg .t-stamp{right:-2px;bottom:-4px;height:58px}
.sr-foot{margin:10px 0 0;text-align:center;font-size:11px;color:#333}
/* ---- Junior ---- */
.rc-tpl.jr{background:#fff;color:#1b2b3a;min-height:994px;border:1px solid #cfd8dc}
.jr-band{height:11px;background:#1f8a8a}.jr-band.t-b{position:absolute;left:0;right:0;bottom:0}
.jr-head{display:flex;gap:16px;align-items:center;padding:12px 24px 10px}.jr-head .t-lg{width:78px;height:78px}.jr-head>div:not(.gqr){flex:1;min-width:0}.jr-head .t-lg.t-ini{background:#1f6f7a}
.jr-head h2{margin:0;font:800 25px/1.05 Arial,sans-serif;color:#2c5360;letter-spacing:.2px}.jr-head h4{margin:3px 0 0;font:700 15px/1.1 Arial;color:#2c6f7a}.jr-head p{margin:5px 0 0;font-size:11.5px;color:#222}
.jr-gold{height:4px;background:#e0a93c}
.jr-title{background:#1f8a8a;color:#fff;text-align:center;font:700 18px/1 Arial;padding:9px 0;letter-spacing:.2px}
.jr-fields{padding:16px 24px 8px}.jr-fields .t-rw{display:flex;gap:18px;margin-bottom:11px}.jr-fields .t-f{display:flex;align-items:flex-end;gap:6px;min-width:0}
.jr-fields .t-f b{font-size:14px;white-space:nowrap;color:#111}.jr-fields .t-f span{flex:1;border-bottom:1.5px solid #2b4a5a;min-height:19px;padding:0 4px 1px;font-size:13px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.jr-main{display:grid;grid-template-columns:1.7fr 1fr;gap:16px;padding:6px 24px 4px;align-items:start}
.rc-tpl.jr .t-tb th{background:#2b8a90;color:#fff;border:1px solid #2b5a66;padding:5px 3px;font-size:10px;text-align:center;line-height:1.15}.rc-tpl.jr .t-tb th small{display:block;font-weight:400}
.rc-tpl.jr .t-tb th.t-l{text-align:center}.rc-tpl.jr .t-tb td{border:1px solid #2b5a66;padding:0 4px;height:29px;font-size:11.5px;text-align:center}.rc-tpl.jr .t-tb td.t-l{text-align:left;padding-left:7px;font-size:12px}.rc-tpl.jr .t-tb td.t-b{font-weight:700}.rc-tpl.jr .t-tb td.t-rm{font-size:9.5px}
.rc-tpl.jr.dense .t-tb td{height:23px;font-size:11px}
.rc-tpl.jr .t-tb tfoot td{background:#e6f2f2;border:1px solid #2b5a66;text-align:left;padding:9px 7px;font-size:10px;height:auto;letter-spacing:.1px}
.rc-tpl.jr .t-bx{border:1px solid #2b5a66;margin-bottom:11px}.rc-tpl.jr .t-bh{background:#24516b;color:#fff;text-align:center;font-weight:700;font-size:10px;padding:5px 3px}
.rc-tpl.jr .t-tb2 td{border-bottom:1px solid #2b5a66;padding:0 6px;height:24px;font-size:11px}.rc-tpl.jr .t-tb2 tr:last-child td{border-bottom:0}.rc-tpl.jr .t-tb2 td.t-n{width:30%;border-left:1px solid #2b5a66;text-align:center;font-weight:700}
.rc-tpl.jr .t-key{background:#e6f2f2}.rc-tpl.jr .t-key .t-bh{background:#24516b}.rc-tpl.jr .t-key p{margin:0;padding:7px;font-size:9.8px;text-align:center;line-height:1.4}
.jr-rem{padding:6px 24px 24px}.jr-rem .t-ln1{display:flex;gap:7px;align-items:flex-end;margin:12px 0 4px;font-size:14px}.jr-rem .t-ln1 b{white-space:nowrap}.jr-rem .t-ln1 span{flex:1;border-bottom:1.5px solid #2b4a5a;min-height:20px;font-size:12.5px;padding:0 4px}
.jr-rem .t-ln2{display:flex;gap:30px;margin:12px 0 6px}.jr-rem .t-lab{flex:1;display:flex;align-items:flex-end;gap:7px;font-size:14px}.jr-rem .t-lab.t-sm{flex:.62}.jr-rem .t-lab b{white-space:nowrap}
.jr-rem .t-fill{flex:1;border-bottom:1.5px solid #2b4a5a;min-height:30px;position:relative;font-size:12px;padding:0 4px;display:flex;align-items:flex-end}.jr-rem .t-fill.t-sgn{min-height:44px}.jr-rem .t-fill img:not(.t-stamp){max-height:38px;max-width:150px}.jr-rem .t-fill .t-stamp{right:6px;bottom:-6px;height:56px}
.fit-hook{display:none}
.gqr{width:96px;text-align:center;font:8.5px/1.3 Arial,Helvetica,sans-serif;color:#222;justify-self:end;flex:none}
.gqr-box{display:flex;align-items:center;justify-content:center;width:92px;height:92px;margin:0 auto 2px;background:#fff;color:#444;text-decoration:none}.gqr-box svg{display:block;width:100%;height:100%}
.gqr-wait{border:1px dashed #777;font-size:10px}
.gsign{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 26px;margin-top:12px;text-align:center;font:10px/1.3 Arial,Helvetica,sans-serif;color:#111;break-inside:avoid}
.gsign .gs{display:flex;flex-direction:column;min-width:0}.gsign .gs-ink{height:66px;display:flex;align-items:flex-end;justify-content:center;position:relative;z-index:1}
.gsign .gs-ink img{max-height:46px;max-width:100%;object-fit:contain;mix-blend-mode:multiply;margin-bottom:-4px}.gsign .gs-stamp .gs-ink img{max-height:66px;margin-bottom:-8px}
.gsign .gs-line{border-top:1.5px solid #222;margin-bottom:3px}.gsign b{font-size:11px}.gsign span{color:#444;overflow-wrap:anywhere}.gsign p{grid-column:1/-1;margin:8px 0 0;text-align:right;font-size:10.5px}
.rt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;margin-top:10px}
.rt-card{position:relative;border:2px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card);display:flex;flex-direction:column}
.rt-card.on{border-color:var(--gr);box-shadow:0 0 0 2px var(--grs)}
.rt-thumb{height:190px;overflow:hidden;background:#fff;pointer-events:none}
.rt-scale{width:733px;transform:scale(var(--k,.2));transform-origin:0 0}
.rt-scale .rc-tpl{margin:12px 15px!important}
.rt-scale .rc{margin:12px 15px!important}
.rt-pick{flex:1;text-align:left;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);padding:10px;cursor:pointer;font:inherit}
.rt-pick::after{content:"";position:absolute;inset:0}
.rt-pick b{display:block}.rt-pick span{display:block;font-size:12px;color:var(--mut);line-height:1.35}

/* The app's global heading and table rules must not change the sheet typography */
.rc-tpl .sr-school h2{font:700 25px/1.05 Georgia,'Times New Roman',serif!important;margin:0!important;color:#1d2f57!important;text-transform:none!important;letter-spacing:.2px!important}
.rc-tpl .sr-title{font:700 17px/1.1 Arial,Helvetica,sans-serif!important;margin:14px 0 0!important;color:#1d2f57!important;text-align:center!important}
.rc-tpl .sr-school p,.rc-tpl .sr-sub,.rc-tpl .sr-foot{margin-left:0!important;margin-right:0!important}
.rc-tpl .jr-head h2{font:800 25px/1.05 Arial,Helvetica,sans-serif!important;margin:0!important;color:#2c5360!important;letter-spacing:.2px!important}
.rc-tpl .jr-head h4{font:700 15px/1.1 Arial,Helvetica,sans-serif!important;margin:3px 0 0!important;color:#2c6f7a!important}
.rc-tpl .jr-head p{margin:5px 0 0!important}
.rc-tpl .jr-title{font:700 18px/1 Arial,Helvetica,sans-serif!important}
.rc-tpl.sr .t-tb,.rc-tpl.jr .t-tb{table-layout:fixed}
.rc-tpl.sr .t-tb th:nth-child(1){width:43%}.rc-tpl.sr .t-tb th:nth-child(2),.rc-tpl.sr .t-tb th:nth-child(3),.rc-tpl.sr .t-tb th:nth-child(5){width:14%}.rc-tpl.sr .t-tb th:nth-child(4){width:15%}
.rc-tpl.jr .t-tb th:nth-child(1){width:32%}.rc-tpl.jr .t-tb th:nth-child(2){width:17%}.rc-tpl.jr .t-tb th:nth-child(3),.rc-tpl.jr .t-tb th:nth-child(4),.rc-tpl.jr .t-tb th:nth-child(5){width:11%}.rc-tpl.jr .t-tb th:nth-child(6){width:18%}
@media print{body.printing .print-target.rc-tpl{zoom:1!important;margin:0!important;width:186mm!important;max-width:186mm!important;min-height:0!important;height:270mm!important;transform-origin:top left;transform:scale(.99)}
 .sr-in{padding:16px 20px 10px}}
@page{size:A4;margin:12mm}
`;
  document.head.appendChild(css);
})();
