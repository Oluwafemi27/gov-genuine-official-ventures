/* GOV CRM and analytics. Loaded last.
   - #crm        enquiries as a pipeline, and every parent on the register
   - #feecrm     who owes fees, reminders, promises to pay
   - #analytics  visits to the public website, fees collected, results progress
   - counts visits to public pages (no cookies; see POST /public/visit)
   Follow-up notes are kept in S.crm, inside the school record, and are never part of the public website. */
(() => {
  'use strict';
  const g = (id) => document.getElementById(id);
  const money = (n) => '₦' + Math.round(Number(n || 0)).toLocaleString('en-NG');
  const nice = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const today = () => new Date(Date.now() + 3600000).toISOString().slice(0, 10);   // Nigeria is UTC+1 all year
  const digits = (p) => String(p || '').replace(/\D/g, '');
  const phoneKey = (p) => digits(p).slice(-10);
  const intl = (p) => { const d = digits(p); return d.startsWith('234') ? d : d.startsWith('0') ? '234' + d.slice(1) : d; };
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const route = () => location.hash.slice(1);
  const redraw = () => { const y = scrollY; draw(); scrollTo(0, y); };
  const head = (title, sub, acts = '') => `<header class="ph2"><div><h1>${title}</h1><p class="sub">${sub}</p></div><div class="acts">${acts}</div></header>`;
  const nav = (cur) => `<nav class="pgnav" aria-label="School administration">${[['admin', 'Overview'], ['crm', 'CRM'], ['feecrm', 'Fee follow-up'], ['analytics', 'Analytics'], ['enquiries', 'Enquiries']].map(([id, l]) => `<a href="#${id}"${cur === id ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
  const kpis = (list) => `<div class="crm-kpis">${list.map(([v, l, warn]) => `<div class="${warn ? 'warn' : ''}"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
  const none = (title, text) => `<div class="empty"><b>${title}</b><p>${text}</p></div>`;
  const ownerOnly = (title) => (S.sess === 'teacher' ? head(title, 'Only the school owner can open this page.') : null);
  const chips = (items, cur, fn) => `<div class="chips">${items.map(([v, l]) => `<button type="button" class="chip ${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" onclick="${fn}('${v}')">${l}</button>`).join('')}</div>`;

  /* ---------- data from the server, fetched again each time a page is opened ---------- */
  let cache = {}, cacheFor = '';
  const fetched = (name, path, pages) => {
    const id = (S.u && S.u.schoolId) || '';
    if (cacheFor !== id) { cache = {}; cacheFor = id; }
    if (!cache[name]) {
      const slot = (cache[name] = { data: null, err: '' });
      window.GOVApi(path).then((d) => { slot.data = d; }, (e) => { slot.err = (e && e.message) || 'Could not load this.'; })
        .then(() => { if (cache[name] === slot && pages.includes(route())) redraw(); });
    }
    return cache[name];
  };
  const problem = (slot) => (slot.err ? `<p class="mut" role="alert">${esc(slot.err)}</p>` : '');

  /* ---------- follow-up records ---------- */
  const book = () => S.crm || { leads: [], track: {}, fee: {} };
  const write = (area, key, change) => {
    S.crm = S.crm || {}; S.crm[area] = S.crm[area] || {};
    const rec = S.crm[area][key] || (S.crm[area][key] = { notes: [] });
    change(rec); rec.notes = (rec.notes || []).slice(0, 30); save();
  };
  const notesHtml = (rec) => ((rec.notes || []).length ? `<ul class="crm-notes">${rec.notes.map((n) => `<li><time>${nice(n.at)}</time>${esc(n.text)}</li>`).join('')}</ul>` : '<p class="mut">No notes yet.</p>');
  const contactButtons = (phone, message) => (phone
    ? `<a class="btn o s" href="tel:${esc(digits(phone))}">Call</a><a class="btn o s" href="https://wa.me/${esc(intl(phone))}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn o s" href="sms:${esc(digits(phone))}?&body=${encodeURIComponent(message)}">SMS</a>`
    : '<span class="mut">No phone number on file.</span>');
  const csv = (name, rows) => {
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  window.crmSearch = (inp) => { const q = inp.value.trim().toLowerCase(); document.querySelectorAll('#app .crm-card').forEach((c) => { c.hidden = !!q && !c.dataset.s.includes(q); }); };

  /* ---------- parents on the register ---------- */
  const families = () => {
    const out = new Map();
    for (const c of S.classes || []) (c.stu || []).forEach((name, k) => {
      const phone = (c.parent || {})[k] || '', key = phoneKey(phone) || `none:${norm(name)}|${norm(c.n)}`;
      const f = out.get(key) || { key, phone, children: [] };
      f.children.push({ name, cls: c.n }); out.set(key, f);
    });
    return [...out.values()];
  };

  /* =========================================================
     CRM
     ========================================================= */
  const STAGES = ['New', 'Contacted', 'Visit booked', 'Applied', 'Enrolled', 'Lost'];
  const UI = { tab: 'leads', stage: 'all' };
  const allLeads = (enquiries) => {
    const out = new Map();
    const add = (l) => {
      const key = phoneKey(l.phone) || norm(l.name), had = out.get(key);
      if (had) { had.messages.push(...l.messages); return; }
      out.set(key, { ...l, key });
    };
    for (const e of enquiries) add({ name: e.name, phone: e.phone, level: e.level, at: e.createdAt, source: 'Website', messages: e.message ? [e.message] : [] });
    for (const l of book().leads || []) add({ ...l, source: l.source || 'Added by you', messages: l.message ? [l.message] : [] });
    return [...out.values()].map((l) => { const t = (book().track || {})[l.key] || {}; return { ...l, stage: t.stage || 'New', followUp: t.followUp || '', rec: t }; })
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  };
  let shown = [];
  const due = (d) => d && d <= today();
  const leadCard = (l, i) => `<article class="crm-card" data-s="${esc(norm(`${l.name} ${l.phone} ${l.level || ''}`))}">
    <div class="crm-top"><div><b>${esc(l.name)}</b><span>${esc([l.level, l.source, nice(l.at)].filter(Boolean).join(' · '))}</span></div>${due(l.followUp) && !['Enrolled', 'Lost'].includes(l.stage) ? '<em class="fee-pill unpaid">Follow up</em>' : ''}</div>
    ${l.messages.map((m) => `<p class="crm-msg">${esc(m)}</p>`).join('')}
    <div class="crm-fields"><label>Stage<select onchange="crmStage(${i},this.value)">${STAGES.map((s) => `<option ${s === l.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Follow up on<input type="date" value="${esc(l.followUp)}" onchange="crmDate(${i},this.value)"></label></div>
    <div class="crm-acts">${contactButtons(l.phone, `Hello ${l.name}, this is ${S.u.biz}. Thank you for your enquiry.`)}<button class="btn o s" onclick="crmNote(${i})">Add note</button></div>
    ${(l.rec.notes || []).length ? notesHtml(l.rec) : ''}</article>`;
  const familyCard = (f, i) => `<article class="crm-card" data-s="${esc(norm(`${f.phone} ${f.children.map((c) => `${c.name} ${c.cls}`).join(' ')}`))}">
    <div class="crm-top"><div><b>${esc(f.phone || 'No phone number')}</b><span>${f.children.map((c) => `${esc(c.name)} (${esc(c.cls)})`).join(', ')}</span></div></div>
    <div class="crm-acts">${contactButtons(f.phone, `Hello, this is ${S.u.biz}.`)}<button class="btn o s" onclick="crmNote(${i})">Add note</button></div>
    ${((book().track || {})[f.key]?.notes || []).length ? notesHtml(book().track[f.key]) : ''}</article>`;

  R.crm = () => {
    const no = ownerOnly('CRM'); if (no) return no;
    const slot = fetched('enq', '/enquiries', ['crm', 'analytics']);
    const leads = allLeads((slot.data && slot.data.enquiries) || []), fams = families();
    const list = UI.tab === 'leads' ? leads.filter((l) => UI.stage === 'all' || l.stage === UI.stage) : fams;
    shown = list;
    return head('CRM', 'Follow every admission enquiry and keep in touch with parents.', `<button class="btn" onclick="crmAdd()">Add lead</button><button class="btn o" onclick="crmExport()">Export CSV</button>`)
      + nav('crm')
      + kpis([[leads.length, 'Leads'], [leads.filter((l) => l.stage === 'New').length, 'Not yet contacted'], [leads.filter((l) => due(l.followUp) && !['Enrolled', 'Lost'].includes(l.stage)).length, 'Follow-ups due', true], [leads.filter((l) => l.stage === 'Enrolled').length, 'Enrolled']])
      + `<section class="pn">${chips([['leads', `Leads (${leads.length})`], ['parents', `Parents (${fams.length})`]], UI.tab, 'crmTab')}
      ${UI.tab === 'leads' ? chips([['all', 'All'], ...STAGES.map((s) => [s, `${s} (${leads.filter((l) => l.stage === s).length})`])], UI.stage, 'crmFilter') : ''}
      <input class="crm-search" type="search" placeholder="Search name, phone or class" aria-label="Search" oninput="crmSearch(this)">
      ${UI.tab === 'leads' && !slot.data && !slot.err ? '<p class="mut">Loading website enquiries…</p>' : ''}${problem(slot)}
      <div class="crm-list">${list.map(UI.tab === 'leads' ? leadCard : familyCard).join('') || (UI.tab === 'leads' ? none('No leads here', 'Website enquiries appear here on their own. You can also add a walk-in or phone enquiry.') : none('No parents yet', 'Add students and their parent phone numbers to a class.'))}</div></section>`;
  };
  window.crmTab = (t) => { UI.tab = t; redraw(); };
  window.crmFilter = (s) => { UI.stage = s; redraw(); };
  window.crmStage = (i, stage) => { write('track', shown[i].key, (r) => { r.stage = stage; }); redraw(); };
  window.crmDate = (i, d) => { write('track', shown[i].key, (r) => { r.followUp = d; }); redraw(); };
  let noting = null;
  window.crmNote = (i) => { noting = { area: 'track', key: shown[i].key }; noteSheet(shown[i].name || shown[i].phone || 'Parent'); };
  const noteSheet = (who) => sheet(`<h2>Add note</h2><p class="mut">${esc(who)}</p><label for="crmText">What happened?</label><textarea id="crmText" rows="3" maxlength="300"></textarea><button class="btn f" onclick="crmSaveNote()">Save note</button><button class="btn o f" onclick="closeS()">Cancel</button>`);
  window.crmSaveNote = () => {
    const text = g('crmText').value.trim(); if (!text || !noting) return;
    write(noting.area, noting.key, (r) => { r.notes = [{ at: today(), text }, ...(r.notes || [])]; }); closeS(); redraw();
  };
  window.crmAdd = () => sheet(`<h2>Add lead</h2><label for="ldName">Parent name</label><input id="ldName" maxlength="80"><label for="ldPhone">Phone</label><input id="ldPhone" type="tel" maxlength="20"><label for="ldLevel">Class wanted</label><input id="ldLevel" maxlength="40"><label for="ldMsg">Note</label><input id="ldMsg" maxlength="200"><p class="mut" id="ldErr" role="alert"></p><button class="btn f" onclick="crmSaveLead()">Save lead</button><button class="btn o f" onclick="closeS()">Cancel</button>`);
  window.crmSaveLead = () => {
    const name = g('ldName').value.trim(), phone = g('ldPhone').value.trim();
    if (!name || digits(phone).length < 7) { g('ldErr').textContent = 'Enter a name and a phone number.'; return; }
    S.crm = S.crm || {}; S.crm.leads = [{ name, phone, level: g('ldLevel').value.trim(), message: g('ldMsg').value.trim(), at: new Date().toISOString() }, ...(S.crm.leads || [])].slice(0, 500);
    UI.tab = 'leads'; UI.stage = 'all'; save(); closeS(); redraw();
  };
  window.crmExport = () => {
    const slot = cache.enq;
    if (UI.tab === 'parents') return csv('parents.csv', [['Phone', 'Children'], ...families().map((f) => [f.phone, f.children.map((c) => `${c.name} (${c.cls})`).join('; ')])]);
    csv('leads.csv', [['Name', 'Phone', 'Class', 'Source', 'Stage', 'Follow up', 'Received'], ...allLeads((slot && slot.data && slot.data.enquiries) || []).map((l) => [l.name, l.phone, l.level, l.source, l.stage, l.followUp, String(l.at || '').slice(0, 10)])]);
  };

  /* =========================================================
     Fee follow-up
     ========================================================= */
  const feeRows = (online) => {
    const f = S.fees || {}, pays = [...(f.payments || []).filter((p) => !p.voided).map((p) => ({ invoiceId: p.invoiceId, amount: Number(p.amount || 0), date: p.date || String(p.createdAt || '').slice(0, 10) })),
      ...online.map((p) => ({ invoiceId: p.invoiceId, amount: Number(p.amount || 0), date: String(p.paidAt || '').slice(0, 10) }))];
    const invoices = (f.invoices || []).map((i) => {
      const total = (i.items || []).reduce((n, x) => n + Number(x.amount || 0), 0), paid = pays.filter((p) => p.invoiceId === i.id).reduce((n, p) => n + p.amount, 0);
      return { ...i, total, paid, owed: Math.max(0, total - paid) };
    });
    const phoneOf = (name, cls) => {
      for (const c of [...(S.classes || []), ...(S.archives || [])]) { if (c.n !== cls) continue; const k = (c.stu || []).findIndex((s) => norm(s) === norm(name)); if (k >= 0 && (c.parent || {})[k]) return c.parent[k]; }
      return '';
    };
    const by = new Map();
    for (const i of invoices) {
      const key = `${norm(i.student)}|${norm(i.className)}`, r = by.get(key) || { key, student: i.student, cls: i.className, total: 0, paid: 0, owed: 0, since: '', terms: [] };
      r.total += i.total; r.paid += Math.min(i.paid, i.total); r.owed += i.owed;
      if (i.owed) { r.terms.push(`${i.term} ${i.session}`); const d = String(i.createdAt || '').slice(0, 10); if (d && (!r.since || d < r.since)) r.since = d; }
      by.set(key, r);
    }
    const rows = [...by.values()].map((r) => {
      const rec = (book().fee || {})[r.key] || {}, promise = rec.promise;
      return { ...r, rec, phone: phoneOf(r.student, r.cls), days: r.since ? Math.max(0, Math.round((Date.parse(today()) - Date.parse(r.since)) / 864e5)) : 0,
        broken: !!(r.owed && promise && promise.date < today()), promised: !!(r.owed && promise && promise.date >= today()), due: !!(r.owed && due(rec.followUp)) };
    });
    return { rows, pays, billed: invoices.reduce((n, i) => n + i.total, 0), collected: pays.reduce((n, p) => n + p.amount, 0), outstanding: invoices.reduce((n, i) => n + i.owed, 0) };
  };
  const FEE = { filter: 'owing' };
  const FILTERS = [['owing', 'All owing', (r) => r.owed], ['due', 'Follow-up due', (r) => r.due], ['promised', 'Promised', (r) => r.promised], ['broken', 'Promise missed', (r) => r.broken], ['silent', 'Never contacted', (r) => r.owed && !(r.rec.notes || []).length], ['paid', 'Fully paid', (r) => !r.owed]];
  let debtors = [];
  const debtorCard = (r, i) => `<article class="crm-card" data-s="${esc(norm(`${r.student} ${r.cls} ${r.phone}`))}">
    <div class="crm-top"><div><b>${esc(r.student)}</b><span>${esc(r.cls)}${r.owed ? ` · ${esc(r.terms.join(', '))}${r.days ? ` · billed ${r.days} day${r.days === 1 ? '' : 's'} ago` : ''}` : ''}</span></div><strong>${r.owed ? money(r.owed) : 'Paid'}</strong></div>
    <div class="crm-bar" role="img" aria-label="${money(r.paid)} paid of ${money(r.total)}"><i style="width:${r.total ? Math.round(r.paid / r.total * 100) : 0}%"></i></div><p class="mut">${money(r.paid)} paid of ${money(r.total)}</p>
    ${r.rec.promise && r.owed ? `<p><em class="fee-pill ${r.broken ? 'unpaid' : 'partly-paid'}">${r.broken ? 'Missed' : 'Promised'} ${money(r.rec.promise.amount)} by ${nice(r.rec.promise.date)}</em></p>` : ''}
    ${r.rec.followUp && r.owed ? `<p class="mut">Follow up on ${nice(r.rec.followUp)}</p>` : ''}
    ${r.owed ? `<div class="crm-acts">${contactButtons(r.phone, `Hello, this is ${S.u.biz}. A balance of ${money(r.owed)} is outstanding on school fees for ${r.student} (${r.cls}). Kindly pay or contact the school office. Thank you.`)}<button class="btn s" onclick="feeLog(${i})">Log follow-up</button></div>` : ''}
    ${(r.rec.notes || []).length ? notesHtml(r.rec) : ''}</article>`;

  R.feecrm = () => {
    const no = ownerOnly('Fee follow-up'); if (no) return no;
    const slot = fetched('online', '/fees/online', ['feecrm', 'analytics']);
    const d = feeRows((slot.data && slot.data.payments) || []), test = FILTERS.find((x) => x[0] === FEE.filter)[2];
    debtors = d.rows.filter(test).sort((a, b) => b.owed - a.owed || a.student.localeCompare(b.student));
    return head('Fee follow-up', 'See who owes, send reminders and record promises to pay.', `<a class="btn" href="#fees">Invoices &amp; payments</a><button class="btn o" onclick="feeExport()">Export CSV</button>`)
      + nav('feecrm')
      + kpis([[money(d.outstanding), 'Outstanding', d.outstanding > 0], [d.rows.filter((r) => r.owed).length, 'Students owing'], [d.billed ? `${Math.round(Math.min(d.collected, d.billed) / d.billed * 100)}%` : '—', 'Collection rate'], [money(d.rows.filter((r) => r.promised).reduce((n, r) => n + Math.min(r.rec.promise.amount, r.owed), 0)), 'Promised']])
      + `<section class="pn">${chips(FILTERS.map(([v, l, t]) => [v, `${l} (${d.rows.filter(t).length})`]), FEE.filter, 'feeFilter')}
      <input class="crm-search" type="search" placeholder="Search student, class or phone" aria-label="Search" oninput="crmSearch(this)">
      ${!slot.data && !slot.err ? '<p class="mut">Checking online payments…</p>' : ''}${problem(slot)}
      <div class="crm-list">${debtors.map(debtorCard).join('') || (d.rows.length ? none('Nothing in this list', 'Choose another filter.') : none('No invoices yet', 'Set fee structures and generate term invoices on the Fees page first.'))}</div></section>`;
  };
  window.feeFilter = (f) => { FEE.filter = f; redraw(); };
  window.feeLog = (i) => {
    const r = debtors[i]; noting = { area: 'fee', key: r.key, owed: r.owed };
    sheet(`<h2>Log follow-up</h2><p class="mut">${esc(r.student)} · owes ${money(r.owed)}</p><label for="crmText">What was said?</label><textarea id="crmText" rows="3" maxlength="300"></textarea>
      <label for="prAmt">Amount promised (₦, optional)</label><input id="prAmt" type="number" min="0" inputmode="numeric" value="${r.rec.promise ? r.rec.promise.amount : ''}"><label for="prDate">Promised by</label><input id="prDate" type="date" value="${r.rec.promise ? esc(r.rec.promise.date) : ''}">
      <label for="prNext">Follow up again on</label><input id="prNext" type="date" value="${esc(r.rec.followUp || '')}"><p class="mut" id="prErr" role="alert"></p><button class="btn f" onclick="feeSaveLog()">Save</button><button class="btn o f" onclick="closeS()">Cancel</button>`);
  };
  window.feeSaveLog = () => {
    const text = g('crmText').value.trim(), amount = Number(g('prAmt').value || 0), date = g('prDate').value, next = g('prNext').value;
    if ((amount > 0) !== !!date) { g('prErr').textContent = 'A promise needs both an amount and a date.'; return; }
    if (amount > noting.owed) { g('prErr').textContent = `The promise cannot be more than ${money(noting.owed)}.`; return; }
    write('fee', noting.key, (r) => {
      r.followUp = next; r.promise = amount > 0 ? { amount, date } : null;
      const said = text || (amount > 0 ? `Promised ${money(amount)} by ${nice(date)}` : 'Contacted');
      r.notes = [{ at: today(), text: said }, ...(r.notes || [])];
    });
    closeS(); redraw();
  };
  window.feeExport = () => csv('fee-follow-up.csv', [['Student', 'Class', 'Parent phone', 'Billed', 'Paid', 'Owed', 'Promised', 'Promise date', 'Follow up', 'Last note'],
    ...debtors.map((r) => [r.student, r.cls, r.phone, r.total, r.paid, r.owed, r.rec.promise?.amount || '', r.rec.promise?.date || '', r.rec.followUp || '', r.rec.notes?.[0]?.text || ''])]);

  /* =========================================================
     Analytics
     ========================================================= */
  const PAGE_NAMES = { landing: 'GOV home page', portal: 'Result lookup', site: 'Home', about: 'About', academics: 'Academics', admissions: 'Admissions', life: 'Student life', news: 'News', contact: 'Contact', results: 'Check result', student: 'Student portal' };
  const RANGE = { days: 30 };
  const lastDays = (end, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(end) - (n - 1 - i) * 864e5).toISOString().slice(0, 10));
  const sum = (list, f) => list.reduce((n, x) => n + Number(f(x) || 0), 0);
  const tally = (list, field) => { const out = {}; for (const d of list) for (const [k, v] of Object.entries(d[field] || {})) out[k] = (out[k] || 0) + v; return Object.entries(out).sort((a, b) => b[1] - a[1]); };
  // Horizontal bars: one measure, one colour, the value written beside each bar.
  const hbars = (rows, fmt = (v) => v, max) => { const top = max || Math.max(1, ...rows.map((r) => r[1])); return `<ul class="an-h">${rows.map(([l, v]) => `<li><span>${esc(l)}</span><b>${fmt(v)}</b><div><i style="width:${Math.min(100, v / top * 100)}%"></i></div></li>`).join('')}</ul>`; };
  // Daily columns from zero, with the exact figure on tap and a table underneath.
  const columns = (days, values, label) => {
    const max = Math.max(...values), top = max <= 5 ? 5 : Math.ceil(max / 10) * 10;
    return `<p class="an-read mut" aria-live="polite">Tap a bar to see that day.</p><div class="an-chart"><span class="an-max">${top}</span><div class="an-cols${days.length > 45 ? ' tight' : ''}">${days.map((d, i) => { const t = `${nice(d)}: ${values[i]} ${label}`; return `<button type="button" title="${t}" aria-label="${t}" onclick="anRead(this)" onmouseenter="anRead(this)"><i style="height:${values[i] / top * 100}%"></i></button>`; }).join('')}</div></div>
      <div class="an-axis"><span>${nice(days[0])}</span><span>${nice(days[days.length - 1])}</span></div>
      <details class="an-table"><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>${label}</th></tr></thead><tbody>${days.map((d, i) => `<tr><td>${nice(d)}</td><td>${values[i]}</td></tr>`).reverse().join('')}</tbody></table></details>`;
  };
  window.anRead = (b) => { const p = b.closest('.pn').querySelector('.an-read'); if (p) p.textContent = b.title; };
  window.anRange = (n) => { RANGE.days = Number(n); redraw(); };
  const visitBlock = (slot, byPage = true) => {
    if (!slot.data) return slot.err ? problem(slot) : '<p class="mut">Loading visits…</p>';
    const days = lastDays(slot.data.today, RANGE.days), rows = slot.data.days.filter((d) => d.day >= days[0]);
    const perDay = days.map((d) => sum(rows.filter((r) => r.day === d), (r) => r.views));
    const views = sum(rows, (r) => r.views), uniques = sum(rows, (r) => r.uniques), phones = sum(rows, (r) => (r.devices || {}).mobile);
    return chips([['7', '7 days'], ['30', '30 days'], ['90', '90 days']], String(RANGE.days), 'anRange')
      + kpis([[views, 'Page visits'], [uniques, 'Visitors (daily estimate)'], [perDay[perDay.length - 1], 'Visits today'], [views ? `${Math.round(phones / views * 100)}%` : '—', 'On phones']])
      + (views ? columns(days, perDay, 'visits') + (byPage ? `<h3>Most visited pages</h3>${hbars(tally(rows, 'pages').map(([k, v]) => [PAGE_NAMES[k] || k, v]))}` : '')
        : '<p class="mut">No visits recorded in this period. Counting starts when the public website is published and this update is live.</p>');
  };

  R.analytics = () => {
    const no = ownerOnly('Analytics'); if (no) return no;
    const visits = fetched('visits', '/analytics/visits', ['analytics']), online = fetched('online', '/fees/online', ['feecrm', 'analytics']), enq = fetched('enq', '/enquiries', ['crm', 'analytics']);
    const d = feeRows((online.data && online.data.payments) || []), C = S.classes || [];
    const months = {}; for (const p of d.pays) if (p.date) months[p.date.slice(0, 7)] = (months[p.date.slice(0, 7)] || 0) + p.amount;
    const monthRows = Object.entries(months).sort().slice(-6).map(([m, v]) => [new Date(`${m}-15`).toLocaleDateString('en-NG', { month: 'short', year: 'numeric' }), v]);
    const owedBy = {}; for (const r of d.rows) if (r.owed) owedBy[r.cls] = (owedBy[r.cls] || 0) + r.owed;
    const classAvg = C.map((c) => { const a = c.stu.map((_, k) => (done(c, k) ? avg(c, k) : null)).filter((x) => x !== null); return a.length ? [c.n, Math.round(sum(a, (x) => x) / a.length)] : null; }).filter(Boolean);
    const leads = enq.data ? allLeads(enq.data.enquiries || []) : null;
    return head('Analytics', 'Visitors, fees and results at a glance.', S.u.sitePublished === 1 ? '' : '<a class="btn" href="#webed">Publish your website</a>')
      + nav('analytics')
      + `<section class="pn"><h2>Public website visits</h2>${visitBlock(visits)}</section>`
      + `<section class="pn"><h2>Admissions pipeline</h2>${!leads ? (problem(enq) || '<p class="mut">Loading…</p>') : leads.length ? hbars(STAGES.map((s) => [s, leads.filter((l) => l.stage === s).length])) : '<p class="mut">No enquiries yet.</p>'}</section>`
      + `<section class="pn"><h2>Fees</h2>${d.rows.length ? kpis([[money(d.billed), 'Billed'], [money(d.collected), 'Collected'], [money(d.outstanding), 'Outstanding', d.outstanding > 0]])
        + (monthRows.length ? `<h3>Collected by month</h3>${hbars(monthRows, money)}` : '') + (Object.keys(owedBy).length ? `<h3>Outstanding by class</h3>${hbars(Object.entries(owedBy).sort((a, b) => b[1] - a[1]), money)}` : '') : '<p class="mut">No invoices yet.</p>'}</section>`
      + `<section class="pn"><h2>Results</h2>${kpis([[C.length, 'Classes'], [sum(C, (c) => c.stu.length), 'Students'], [C.filter((c) => c.st === 'Submitted').length, 'Awaiting signature'], [C.filter((c) => c.pub).length, 'Published']])}${classAvg.length ? `<h3>Average score by class</h3>${hbars(classAvg, (v) => `${v}%`, 100)}` : ''}</section>`;
  };

  // GOV staff see visits across the whole platform.
  const basePlatform = R.platform;
  if (basePlatform) R.platform = () => {
    const html = basePlatform();
    if (!S.isOwner) return html;
    const slot = fetched('plat', '/platform/visits', ['platform', 'admin']);
    let per = '';
    if (slot.data) {
      const first = lastDays(slot.data.today, RANGE.days)[0], totals = {};
      for (const d of slot.data.days) if (d.day >= first) totals[d.school] = (totals[d.school] || 0) + d.views;
      const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 15);
      if (rows.length) per = `<h3>Visits by website</h3>${hbars(rows)}`;
    }
    return `${html}<section class="pn"><h2>Website visits, all of GOV</h2>${visitBlock(slot, false)}${per}</section>`;
  };

  /* =========================================================
     Counting visits to public pages
     ========================================================= */
  const pageFor = (r) => (r === '' || r === 'landing' ? 'landing' : r === 'portal' || r === 'site' || r === 'student' ? r : r === 'school-result' ? 'results' : r.startsWith('sch-') ? r.slice(4) : null);
  const signedIn = () => { try { return !!(S.sess || (window.firebase && window.firebase.apps.length && window.firebase.auth().currentUser)); } catch { return !!S.sess; } };
  let pending = null, waiting = '';
  const track = () => {
    const r = route(), page = pageFor(r), schoolId = new URLSearchParams(location.search).get('school') || '';
    const key = `govSeen:${schoolId}:${page}`;
    if (key === waiting) return;
    clearTimeout(pending); waiting = '';
    if (!page || /bot|crawl|spider|preview/i.test(navigator.userAgent)) return;
    waiting = key;
    // Wait a moment: a signed-in owner or teacher checking their own pages is not a visitor.
    pending = setTimeout(() => {
      waiting = '';
      if (route() !== r || signedIn()) return;
      try { if (Date.now() - Number(sessionStorage.getItem(key) || 0) < 1800000) return; sessionStorage.setItem(key, String(Date.now())); } catch { /* private mode */ }
      window.GOVApi('/public/visit', { method: 'POST', body: JSON.stringify({ schoolId, page, device: matchMedia('(max-width: 899px)').matches ? 'mobile' : 'desktop' }) }).catch(() => {});
    }, 2500);
  };
  const baseDraw = draw;
  let drawn = route();
  // Arriving on a different page drops the cached server data before that page is built.
  draw = function () { if (route() !== drawn) { drawn = route(); cache = {}; } const out = baseDraw.apply(this, arguments); track(); return out; };
  track();

  const css = document.createElement('style');
  css.textContent = `
#app .crm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:0 0 16px}
#app .crm-kpis>div{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px;min-width:0}
#app .crm-kpis b{display:block;font-size:22px;line-height:1.2;overflow-wrap:anywhere}#app .crm-kpis span{font-size:12px;color:var(--mut)}
#app .crm-kpis .warn b{color:var(--red)}
#app .crm-search{margin:8px 0}
#app .crm-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:10px;align-items:start}
#app .crm-card{border:1px solid var(--line);border-radius:14px;padding:14px;min-width:0}#app .crm-card[hidden]{display:none}
#app .crm-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}#app .crm-top>div{min-width:0;overflow-wrap:anywhere}#app .crm-top b{display:block}#app .crm-top span{display:block;font-size:12px;color:var(--mut)}#app .crm-top strong,#app .crm-top em{white-space:nowrap}
#app .crm-msg{margin:8px 0 0;font-size:13px;overflow-wrap:anywhere}
#app .crm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#app .crm-fields input,#app .crm-fields select{margin-top:4px;min-width:0}
#app .crm-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center}
#app .crm-acts .btn{min-height:40px;display:inline-flex;align-items:center;margin:0}
#app .crm-notes{list-style:none;margin:10px 0 0;padding:8px 0 0;border-top:1px solid var(--line);font-size:13px}#app .crm-notes li{margin:4px 0;overflow-wrap:anywhere}#app .crm-notes time{color:var(--mut);margin-right:8px}
#app .crm-bar,#app .an-h div{height:8px;border-radius:4px;background:var(--grs);overflow:hidden}
#app .crm-bar{margin-top:10px}#app .crm-bar i,#app .an-h i{display:block;height:100%;background:var(--gr);border-radius:0 4px 4px 0}
#app .an-h{list-style:none;margin:8px 0;padding:0}#app .an-h li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;margin:10px 0;font-size:13px}#app .an-h div{grid-column:1/-1}
#app .an-read{margin:4px 0}
#app .an-chart{position:relative;padding-top:16px;border-bottom:1px solid var(--line)}
#app .an-max{position:absolute;top:0;left:0;font-size:11px;color:var(--mut)}
#app .an-cols{display:flex;gap:2px;height:150px;border-top:1px dashed var(--line)}#app .an-cols.tight{gap:1px}
#app .an-cols button{flex:1;min-width:0;display:flex;align-items:flex-end;justify-content:center;padding:0;border:0;background:none;cursor:pointer}
#app .an-cols i{display:block;width:100%;max-width:24px;background:var(--gr);border-radius:4px 4px 0 0}
#app .an-cols button:hover i,#app .an-cols button:focus-visible i{filter:brightness(1.35)}
#app .an-axis{display:flex;justify-content:space-between;font-size:11px;color:var(--mut);margin:4px 0 8px}
#app .an-table table{width:100%;border-collapse:collapse;font-size:13px}#app .an-table td,#app .an-table th{text-align:left;padding:4px;border-bottom:1px solid var(--line)}
#app .pgnav{overflow-x:auto;max-width:100%}#app .pgnav a{white-space:nowrap}
`;
  document.head.appendChild(css);
  if (['crm', 'feecrm', 'analytics', 'platform'].includes(route())) draw();
})();
