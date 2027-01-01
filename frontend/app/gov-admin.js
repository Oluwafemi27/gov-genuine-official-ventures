/* GOV admin layer (v8). Loaded last, after gov-ui.js.
   Recomposes four screens and splits the heavy ones into their own pages. Every action still calls the original handlers.
   - Owner admin:      #admin (overview), #enquiries, #platform (GOV staff only)
   - Website template: #templates (the website editor keeps a single "change" row)
   - Class page:       #klass (roster, next step, settings)
   - Student page:     #pupil (report, details, conduct and skills, scores) */
(() => {
  'use strict';
  const g = (id) => document.getElementById(id);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const hue = (n) => { let h = 0; for (const c of String(n || '?')) h = (h * 31 + c.charCodeAt(0)) % 70; return 135 + h; };
  const avt = (n, pic, cls = '') => `<span class="avt ${cls}" style="--h:${hue(n)}" aria-hidden="true">${pic ? `<img src="${esc(pic)}" alt="">` : esc(initials(n))}</span>`;
  const STAGES = ['Scoring', 'Submitted', 'Signed', 'Published'];
  const stageOf = (c) => (c.pub ? 3 : c.st === 'Approved' ? 2 : c.st === 'Submitted' ? 1 : 0);
  const rail = (i) => `<div class="rail" role="img" aria-label="${STAGES[i]}, step ${i + 1} of 4">${STAGES.map((s, k) => `<span class="rs ${k <= i ? 'on' : ''} ${k === i ? 'now' : ''} ${k === 3 && i === 3 ? 'done' : ''}">${s}</span>`).join('')}</div>`;
  const crumb = (href, text) => `<a class="crumb" href="${href}">${I('back', 14)}${text}</a>`;
  const PH = (title, o = {}) => `<header class="ph2"><div>${o.crumb || ''}<h1>${title}</h1>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}</div><div class="acts">${o.acts || ''}</div></header>`;
  const empty = (icon, title, text, btn = '') => `<div class="empty"><span class="ei">${I(icon, 22)}</span><b>${title}</b><p>${text}</p>${btn}</div>`;
  const pnav = (items, cur) => `<nav class="pgnav" aria-label="Sections">${items.map(([id, label, href]) => `<a href="${href}"${cur === id ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
  const stay = (fn) => { const y = scrollY; fn(); scrollTo(0, y); };
  const isTeacher = () => S.sess === 'teacher';

  // Fee ledger: invoice snapshots are immutable in the UI; payments are appended, never edited.
  const feeData = () => (S.fees = S.fees || { structures: {}, invoices: [], payments: [], bursars: [] });
  const money = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');
  const feeKey = (c) => `${c.n}|${c.term || S.u.term || 'Current term'}|${c.sess || S.u.sess || 'Current session'}`;
  const totalFee = (i) => (i.items || []).reduce((n, x) => n + Number(x.amount || 0), 0);
  const PSX = { ps: null, online: [], loading: false, loaded: false }; // kept outside S so it is never saved into the school record
  const onlinePays = () => PSX.online || [];
  const feePaid = (f, id) => f.payments.filter(p => p.invoiceId === id && !p.voided).reduce((n, p) => n + Number(p.amount || 0), 0) + onlinePays().filter(p => p.invoiceId === id).reduce((n, p) => n + Number(p.amount || 0), 0);
  const feeStatus = (f, i) => feePaid(f, i.id) >= totalFee(i) ? 'Paid' : feePaid(f, i.id) ? 'Partly paid' : 'Unpaid';
  const feeInvoices = (f) => f.invoices.slice().reverse().map(i => { const paid = feePaid(f, i.id), total = totalFee(i), remaining = Math.max(0, total - paid); return `<article class="fee-invoice"><div class="fee-inv-top"><div><b>${esc(i.student)}</b><span>${esc(i.className)} · ${esc(i.term)} · ${esc(i.session)}</span></div><em class="fee-pill ${feeStatus(f, i).toLowerCase().replace(' ', '-')}">${feeStatus(f, i)}</em></div><div class="fee-numbers"><span>Total <b>${money(total)}</b></span><span>Paid <b>${money(paid)}</b></span><span>Remaining <b>${money(remaining)}</b></span></div><details><summary>Invoice breakdown & payment history</summary><div class="fee-breakdown">${i.items.map(x => `<div><span>${esc(x.name)}</span><b>${money(x.amount)}</b></div>`).join('')}<hr>${f.payments.filter(p => p.invoiceId === i.id).map(p => `<div class="fee-payment"><span>${esc(p.date)} · ${esc(p.method)}${p.voided ? ` · VOID: ${esc(p.voidReason)}` : ''}<small>Receipt ${esc(p.receipt)}${p.reference ? ` · Ref ${esc(p.reference)}` : ''}</small></span><b>${p.voided ? 'Voided' : money(p.amount)}</b></div>`).join('') || '<p class="mut">No payments recorded yet.</p>'}</div></details><button class="btn o s" ${remaining ? '' : 'disabled'} onclick="govRecordFeePayment('${esc(i.id)}')">Record payment</button></article>`; }).join('');

  // Online fee payments: the school connects its OWN Paystack account. Parents pay from the student portal and GOV records it automatically.
  const apiBase = () => ((window.GOV_CONFIG || {}).apiBase || '/api').replace(/\/$/, '');
  const hookUrl = () => { const base = apiBase(), abs = /^https?:/.test(base) ? base : location.origin + (base.startsWith('/') ? '' : '/') + base; return `${abs}/paystack/webhook/${(S.u && S.u.schoolId) || S.schoolId || ''}`; };
  const paystackPanel = () => {
    const ps = PSX.ps;
    if (!ps) return `<section class="pn"><h2>Online fee payments</h2><p class="mut">Loading…</p></section>`;
    if (ps.error) return `<section class="pn"><h2>Online fee payments</h2><p class="mut">${esc(ps.error)}</p></section>`;
    return `<section class="pn"><h2>Online fee payments</h2><p class="mut">Connect your school’s own Paystack account. Parents pay from the student portal, the money goes straight to your Paystack, and every payment is recorded against the right invoice automatically. You do not need a bursar to record online payments.</p>`
      + (ps.connected
        ? `<div class="fee-invoice fee-inv-top"><div><b>Paystack connected</b><span>${esc(ps.mode)} key ending ${esc(ps.last4)}</span></div><em class="fee-pill paid">Active</em></div>`
        : `<label for="psKey">Paystack secret key</label><input id="psKey" type="password" autocomplete="off" placeholder="sk_live_…"><button class="btn f" onclick="govConnectPaystack()">Connect Paystack</button>`)
      + `<h3>Last step: tell Paystack where to send payments</h3><p class="mut">In Paystack, open Settings, then API Keys &amp; Webhooks, and paste this address into both webhook URL boxes (live and test), then save.</p><input id="psHook" readonly value="${esc(hookUrl())}" onclick="this.select()"><button class="btn o s" onclick="govCopyHook()">Copy webhook address</button>`
      + (ps.connected ? `<button class="btn o s" style="margin-top:10px" onclick="govDisconnectPaystack()">Disconnect Paystack</button>` : '') + `</section>`;
  };
  async function govLoadOnline() {
    if (isTeacher() || PSX.loading || PSX.loaded) return; PSX.loading = true;
    try { PSX.ps = await window.GOVApi('/payments/paystack'); PSX.online = (await window.GOVApi('/fees/online')).payments || []; }
    catch (e) { PSX.ps = { error: (e && e.message) || 'Could not load payment settings.' }; }
    PSX.loading = false; PSX.loaded = true; if (location.hash === '#fees') draw();
  }
  addEventListener('hashchange', () => { if (location.hash !== '#fees') { PSX.loaded = false; BUR.list = null; BUR.error = ''; } });
  window.govConnectPaystack = async () => {
    const key = (g('psKey') || {}).value || '';
    try { PSX.ps = await window.GOVApi('/payments/paystack', { method: 'PUT', body: JSON.stringify({ secretKey: key.trim() }) }); alertT('Paystack connected. Now add the webhook address in Paystack.'); draw(); }
    catch (e) { alertT((e && e.message) || 'Could not connect Paystack.'); }
  };
  window.govDisconnectPaystack = async () => { if (!confirm('Disconnect Paystack? Parents will no longer be able to pay online.')) return; try { PSX.ps = await window.GOVApi('/payments/paystack', { method: 'DELETE' }); draw(); } catch (e) { alertT((e && e.message) || 'Could not disconnect.'); } };
  window.govCopyHook = () => { const v = (g('psHook') || {}).value || ''; (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => alertT('Webhook address copied.'), () => { const i = g('psHook'); if (i) { i.select(); } alertT('Press and hold the address to copy it.'); }); };

  const DEFAULT_FEES = [{ name: 'Tuition', amount: 0 }, { name: 'PTA', amount: 0 }, { name: 'Exam', amount: 0 }];
  const FEEUI = { wrap: false, open: new Set() };   // which fee sections are open (everything starts closed)
  window.govFeeOpen = (key, on) => { if (!key) FEEUI.wrap = on; else on ? FEEUI.open.add(key) : FEEUI.open.delete(key); };
  const rowsFor = (key) => { const f = feeData(); return f.structures[key] || (f.structures[key] = DEFAULT_FEES.map(x => ({ ...x }))); };
  window.govRenameFee = (key, ix, name) => {
    name = String(name || '').trim().slice(0, 60); const rows = rowsFor(key);
    if (!rows[ix]) return;
    if (!name) { alertT('A fee item needs a name.'); return draw(); }
    if (rows.some((x, i) => i !== ix && x.name.toLowerCase() === name.toLowerCase())) { alertT('Another fee item in this class already has that name.'); return draw(); }
    rows[ix].name = name; save(); draw();
  };
  window.govDeleteFee = (key, ix) => {
    const rows = rowsFor(key); if (!rows[ix]) return;
    if (!confirm(`Delete “${rows[ix].name}” from this class? Invoices that were already created keep their amounts.`)) return;
    rows.splice(ix, 1); save(); draw();
  };

  // Recent payments: office-recorded plus Paystack and bursar payments that GOV recorded automatically.
  const recentPayments = () => {
    const f = feeData(), inv = new Map(f.invoices.map(i => [i.id, i]));
    const rows = [...f.payments.filter(p => !p.voided).map(p => ({ student: (inv.get(p.invoiceId) || {}).student || '', amount: Number(p.amount || 0), method: p.method || 'Office', date: p.date || String(p.createdAt || '').slice(0, 10), receipt: p.receipt || '', by: p.recordedBy || 'School office' })),
      ...onlinePays().map(p => ({ student: (inv.get(p.invoiceId) || {}).student || p.student || '', amount: Number(p.amount || 0), method: p.method || 'Paystack', date: String(p.paidAt || '').slice(0, 10), receipt: p.receipt || '', by: p.by || 'Paystack' }))]
      .sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);
    return `<section class="pn"><h2>Recent payments</h2><p class="mut">Paystack and bursar payments appear here automatically as they are confirmed.</p>${rows.map(r => `<div class="fee-invoice fee-inv-top"><div><b>${esc(r.student)}</b><span>${esc(r.method)} · ${esc(r.receipt)} · ${esc(r.by)} · ${esc(r.date)}</span></div><b>${money(r.amount)}</b></div>`).join('') || '<p class="mut">No payments yet.</p>'}</section>`;
  };

  // Bursars: separate sign-in, can see invoices and record payments, cannot see results or change anything else.
  const BUR = { list: null, error: '' };
  const burLink = (token) => `${location.origin}/?school=${encodeURIComponent((S.u && S.u.schoolId) || '')}&bursar=${token}#bursar`;
  const bursarPanel = () => {
    const list = BUR.list;
    return `<section class="pn"><h2>Bursars</h2><p class="mut">A bursar signs in with their own account, sees fee invoices and records payments received at the school. They cannot see results, classes or settings. Never share your own login.</p>`
      + (BUR.error ? `<p class="mut">${esc(BUR.error)}</p>` : list === null ? '<p class="mut">Loading…</p>' : `<div class="fee-invoices">${list.map(b => `<div class="fee-invoice fee-inv-top"><div><b>${esc(b.name)}</b><span>${esc(b.email)} · ${b.status === 'active' ? 'Active since ' + esc(String(b.joinedAt || '').slice(0, 10)) : 'Invitation not accepted yet'}</span></div><div class="fee-acts">${b.status === 'invited' ? `<button class="btn o s" onclick="govShareBursar('${esc(b.token)}','${esc(b.name)}')">Share link</button>` : '<em class="fee-pill paid">Active</em>'}<button class="btn o s" onclick="govRemoveBursar('${esc(b.id)}')">${b.status === 'invited' ? 'Cancel' : 'Remove'}</button></div></div>`).join('') || '<p class="mut">No bursars yet.</p>'}</div>`)
      + `<div class="fee-invite-form"><input id="bursarName" placeholder="Bursar full name" autocomplete="off"><input id="bursarEmail" type="email" placeholder="Bursar email address" autocomplete="off"><button class="btn" onclick="govInviteBursar()">Create invite link</button></div></section>`;
  };
  async function govLoadBursars() { try { BUR.list = (await window.GOVApi('/bursars')).bursars; BUR.error = ''; } catch (e) { BUR.error = (e && e.message) || 'Could not load bursars.'; } if (location.hash === '#fees') draw(); }
  window.govInviteBursar = async () => {
    const name = (g('bursarName') || {}).value || '', email = (g('bursarEmail') || {}).value || '';
    try { const r = await window.GOVApi('/bursars/invite', { method: 'POST', body: JSON.stringify({ name: name.trim(), email: email.trim() }) }); await govLoadBursars(); window.govShareBursar(r.token, r.name); }
    catch (e) { alertT((e && e.message) || 'Could not create the invite.'); }
  };
  window.govShareBursar = (token, name) => {
    const link = burLink(token), text = `You are invited to record fee payments for ${S.u.biz} on GOV. Open this link and sign in: ${link}`;
    if (navigator.share) navigator.share({ title: 'GOV bursar invitation', text }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(link).then(() => alertT(`Invite link for ${name} copied. Send it to them.`), () => alertT(link));
    else alertT(link);
  };
  window.govRemoveBursar = async (id) => { if (!confirm('Remove this bursar? They will lose access immediately.')) return; try { await window.GOVApi('/bursars/remove', { method: 'POST', body: JSON.stringify({ id }) }); await govLoadBursars(); } catch (e) { alertT((e && e.message) || 'Could not remove the bursar.'); } };
  const feeCss = document.createElement('style');
  feeCss.textContent = '.fee-wrap>summary,.fee-class>summary{cursor:pointer;list-style:none}.fee-wrap>summary h2{display:inline-block;margin:0 10px 0 0}.fee-wrap>summary::after{content:"▾";float:right;opacity:.6}.fee-wrap[open]>summary::after{content:"▴"}.fee-item{display:grid;grid-template-columns:1fr 110px auto;gap:8px;margin:8px 0;align-items:center}.fee-item input{min-width:0}.fee-acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap}@media(max-width:520px){.fee-item{grid-template-columns:1fr 92px}.fee-item .fee-del{grid-column:1/-1}}';
  document.head.appendChild(feeCss);
  R.fees = () => {
    const f = feeData(), classes = S.classes || [], students = classes.reduce((n, c) => n + c.stu.length, 0), outstanding = f.invoices.reduce((n, i) => n + Math.max(0, totalFee(i) - feePaid(f, i.id)), 0), collected = f.payments.filter(p => !p.voided).reduce((n, p) => n + Number(p.amount || 0), 0) + onlinePays().reduce((n, p) => n + Number(p.amount || 0), 0);
    if (isTeacher()) return PH('Fees', { sub: 'Fee records are managed by the school office.' }) + `<section class="pn">${empty('lock', 'Owner access required', 'Ask your school administrator for fee information.')}</section>`;
    setTimeout(govLoadOnline, 0); if (BUR.list === null && !BUR.error) setTimeout(govLoadBursars, 0);
    return PH('Fees & payments', { sub: 'Fixed term invoices, append-only payments, and a clear balance for every student.', acts: '<button class="btn" onclick="govGenerateInvoices()">Generate term invoices</button>' })
      + `<nav class="pgnav" aria-label="School administration"><a href="#admin">Overview</a><a href="#team">Teachers</a><a href="#fees" aria-current="page">Fees</a><a href="#feecrm">Fee follow-up</a></nav>`
      + `<section class="fee-summary"><div><span>Invoices</span><b>${f.invoices.length}</b></div><div><span>Collected</span><b>${money(collected)}</b></div><div><span>Outstanding</span><b>${money(outstanding)}</b></div><div><span>Students</span><b>${students}</b></div></section>`
      + paystackPanel()
      + `<details class="pn fee-wrap" ${FEEUI.wrap ? 'open' : ''} ontoggle="govFeeOpen('',this.open)"><summary><h2>Fee structures</h2><span class="mut">Tap to set, rename or delete the fee items for each class and term.</span></summary>${classes.map(c => { const key = feeKey(c), rows = f.structures[key] || DEFAULT_FEES.map(x => ({ ...x })); return `<details class="fee-class" ${FEEUI.open.has(key) ? 'open' : ''} ontoggle="govFeeOpen('${esc(key)}',this.open)"><summary><b>${esc(c.n)}</b><span>${esc(c.term || S.u.term || 'Current term')} · ${esc(c.sess || S.u.sess || 'Current session')} · ${money(rows.reduce((n, x) => n + Number(x.amount || 0), 0))}</span></summary><div class="fee-line-items">${rows.map((x, ix) => `<div class="fee-item"><input class="fee-name" value="${esc(x.name)}" maxlength="60" aria-label="Fee name" onchange="govRenameFee('${esc(key)}',${ix},this.value)"><input type="number" min="0" step="100" inputmode="numeric" value="${Number(x.amount || 0)}" aria-label="${esc(x.name)} amount" onchange="govSetFee('${esc(key)}',${ix},this.value)"><button class="btn o s fee-del" aria-label="Delete ${esc(x.name)}" onclick="govDeleteFee('${esc(key)}',${ix})">Delete</button></div>`).join('') || '<p class="mut">No fee items. Add one below.</p>'}</div><div class="fee-add"><input id="feeNew${classes.indexOf(c)}" placeholder="Add fee item, e.g. Uniform"><button class="btn o s" onclick="govAddFeeItem('${esc(key)}','feeNew${classes.indexOf(c)}')">Add item</button><b>Total ${money(rows.reduce((n, x) => n + Number(x.amount || 0), 0))}</b></div><p class="mut">Changing a fee here does not change invoices already created. Generate invoices again for new terms.</p></details>`; }).join('') || empty('school', 'Add classes first', 'Create classes and register students before setting up fees.', '<a class="btn o" href="#classes">Manage classes</a>')}</details>`
      + recentPayments()
      + `<section class="pn"><div class="pn-h"><h2>Invoices & payment ledger</h2><input class="fee-search" placeholder="Search student or admission number" aria-label="Search invoices" oninput="govFilterFees(this.value)"></div><div class="fee-invoices">${feeInvoices(f) || empty('doc', 'No invoices yet', 'Set a fee structure, then generate invoices for the term.')}</div></section>`
      + bursarPanel()
  };
  window.govSetFee = (key, ix, value) => { const f = feeData(), rows = f.structures[key] || (f.structures[key] = [{ name: 'Tuition', amount: 0 }, { name: 'PTA', amount: 0 }, { name: 'Exam', amount: 0 }]); rows[ix].amount = Math.max(0, Number(value || 0)); save(); };
  window.govAddFeeItem = (key, inputId) => { const name = document.getElementById(inputId)?.value.trim(); if (!name) return alertT('Enter a fee item name.'); const f = feeData(), rows = f.structures[key] || (f.structures[key] = [{ name: 'Tuition', amount: 0 }, { name: 'PTA', amount: 0 }, { name: 'Exam', amount: 0 }]); if (rows.some(x => x.name.toLowerCase() === name.toLowerCase())) return alertT('That fee item already exists.'); rows.push({ name, amount: 0 }); save(); draw(); };
  window.govGenerateInvoices = () => { const f = feeData(), created = []; for (const c of S.classes || []) { const key = feeKey(c), items = (f.structures[key] || []).filter(x => x.name && Number(x.amount) > 0).map(x => ({ name: x.name, amount: Number(x.amount) })); if (!items.length) continue; for (let k = 0; k < c.stu.length; k++) { const student = c.stu[k], term = c.term || S.u.term || 'Current term', session = c.sess || S.u.sess || 'Current session'; if (f.invoices.some(i => i.student === student && i.className === c.n && i.term === term && i.session === session)) continue; f.invoices.push({ id: `INV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`, student, admissionNo: (c.adm || {})[k] || '', className: c.n, term, session, items, createdAt: new Date().toISOString() }); created.push(student); } } if (!created.length) return alertT('No invoices generated. Add fee amounts, or invoices already exist for this term.'); save(); draw(); alertT(`${created.length} invoice${created.length === 1 ? '' : 's'} created. Existing invoices were left unchanged.`); };
  window.govRecordFeePayment = (id) => { const f = feeData(), i = f.invoices.find(x => x.id === id); if (!i) return; const due = Math.max(0, totalFee(i) - feePaid(f, id)); sheet(`<h2>Record payment</h2><p class="mut">${esc(i.student)} · ${esc(i.className)} · Remaining ${money(due)}</p><label for="feeAmt">Amount received (₦)</label><input id="feeAmt" type="number" min="1" max="${due}" step="1" inputmode="numeric"><label for="feeMethod">Payment method</label><select id="feeMethod"><option>Transfer</option><option>Cash</option><option>POS</option></select><label for="feeRef">Reference or receipt note</label><input id="feeRef" placeholder="Bank transfer reference"><label for="feeDate">Payment date</label><input id="feeDate" type="date" value="${new Date().toISOString().slice(0,10)}"><p class="mut">Payments are added to the ledger and cannot be edited here.</p><button class="btn f" onclick="govSaveFeePayment('${esc(id)}')">Save payment</button><button class="btn o f" onclick="closeS()">Cancel</button>`); };
  window.govSaveFeePayment = (id) => { const f = feeData(), i = f.invoices.find(x => x.id === id), amount = Number(document.getElementById('feeAmt')?.value), due = Math.max(0, totalFee(i) - feePaid(f, id)); if (!Number.isFinite(amount) || amount <= 0 || amount > due) return alertT(`Enter an amount greater than zero and no more than ${money(due)}.`); const receipt = `GOV/${new Date().getFullYear()}/${String(f.payments.length + 1).padStart(4,'0')}`; f.payments.push({ id: `PAY-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, invoiceId: id, amount, method: document.getElementById('feeMethod').value, reference: document.getElementById('feeRef').value.trim(), date: document.getElementById('feeDate').value, receipt, recordedBy: S.u.own || 'School office', createdAt: new Date().toISOString() }); closeS(); save(); draw(); alertT(`Payment recorded. Receipt ${receipt}`); };
  window.govFilterFees = (query) => { query = String(query || '').toLowerCase(); document.querySelectorAll('.fee-invoice').forEach(el => { el.hidden = !!query && !el.textContent.toLowerCase().includes(query); }); };

  /* =========================================================
     Owner admin
     ========================================================= */
  const adminNav = (cur) => pnav([['admin', 'Overview', '#admin'], ['crm', 'CRM', '#crm'], ['feecrm', 'Fee follow-up', '#feecrm'], ['feetrack', 'Fee tracking', '#feetrack'], ['analytics', 'Analytics', '#analytics'], ['enquiries', 'Enquiries', '#enquiries'], ['cbt', 'CBT', '#cbt']], cur);

  R.admin = () => {
    if (!(S.u && S.u.biz)) return R.platform();
    const u = S.u, C = S.classes, stu = C.reduce((a, c) => a + c.stu.length, 0), T = S.team, joined = T.filter((m) => m.joined).length;
    const noPhone = C.map((c, i) => [i, c.stu.filter((_, k) => !(c.parent || {})[k]).length]).filter((x) => x[1]);
    const missing = noPhone.reduce((a, x) => a + x[1], 0);
    const need = [];
    if (u.kyc === 'Pending') need.push(['GOV is reviewing your verification documents.', '', '']);
    else if (u.kyc !== 'Verified') need.push(['Verify your school to sign and publish results.', '#kyc', 'Verify']);
    C.forEach((c, i) => {
      if (c.st === 'Submitted') need.push([`${esc(c.n)} is waiting for your signature.`, '#klass', 'Review', i]);
      else if (c.st === 'Approved' && !c.pub) need.push([`${esc(c.n)} is signed but not published.`, '#klass', 'Publish', i]);
    });
    if (noPhone.length) need.push([`${plural(missing, 'student has', 'students have')} no parent phone, so parents cannot check ${missing === 1 ? 'their result' : 'results'}.`, '#klass', 'Add phones', noPhone[0][0]]);
    const row = (n) => `<${n[1] ? 'a' : 'div'} class="at"${n[1] ? ` href="${n[1]}"${n[3] != null ? ` onclick="S.kc=${n[3]}"` : ''}` : ''}><i></i><span>${n[0]}</span>${n[2] ? `<em>${n[2]}</em>` : '<em></em>'}</${n[1] ? 'a' : 'div'}>`;
    const mg = [
      ['team', 'CRM', 'Enquiries, parents and follow-ups', '#crm'],
      ['money', 'Fee follow-up', 'Who owes, reminders and promises', '#feecrm'],
      ['chart', 'Analytics', 'Website visits, fees and results', '#analytics'],
      ['school', 'Classes and results', `${plural(C.length, 'class', 'classes')}, ${plural(stu, 'student', 'students')}`, '#classes'],
      ['team', 'Teachers', `${joined} joined${T.length - joined ? `, ${T.length - joined} invited` : ''}`, '#team'],
      ['money', 'Bursars', 'Invite and manage fee staff in Fees & payments', '#fees'],
      ['doc', 'CBT workspace', 'Create exams and review student submissions', '#cbt'],
      ['chart', 'Fee tracking', 'View billed, paid and outstanding fees', '#feetrack'],
      ['globe', 'Public website', u.sitePublished === 1 ? 'Published' : 'Draft, not public yet', '#webed'],
      ['grade', 'Website template', `${esc(u.tpl || 'Classic')}`, '#templates'],
      ['doc', 'Result design', `${esc(u.rt || 'Auto')} layout`, '#rdesign'],
      ['pen', 'Signature and stamp', u.sig && u.stampImg ? 'Both added' : u.sig ? 'Stamp not added' : 'Not set up', '#brand'],
      ['profile', 'School details', esc(u.city || 'Name, address and contact'), '#business']
    ];
    setTimeout(async () => { try { const x = await window.GOVBackend.api('/analytics/visits'), e = g('ownVisits'); if (e) e.textContent = (x.days || x.rows || []).reduce((n, d) => n + (d.views || 0), 0); } catch {} }, 0);
    return PH('Owner admin', { sub: `${esc(u.biz)}. Only you can see and manage these records.`, acts: u.kyc === 'Verified' ? `<span class="pill">${I('check', 14)} GOV Verified</span>` : '' })
      + adminNav('admin')
      + `<div class="kstrip"><div><b id="ownVisits">…</b><span>Website visits (90 days)</span></div><div><b>${C.length}</b><span>Classes</span></div><div><b>${stu}</b><span>Students</span></div><div><b>${C.filter((c) => c.pub).length}</b><span>Published</span></div><div class="${missing ? 'warn' : ''}"><b>${missing}</b><span>Missing parent phone</span></div></div>`
      + `<section class="pn"><h2>Needs attention</h2>${need.length ? `<div class="atl">${need.slice(0, 5).map(row).join('')}</div>` : `<p class="calm2">${I('check', 18)}<span>Nothing needs your attention right now.</span></p>`}</section>`
      + `<section class="pn"><h2>Manage your school</h2><div class="mg">${mg.map((m) => `<a class="mgr" href="${m[3]}"><i>${I(m[0], 20)}</i><div><b>${m[1]}</b><span>${m[2]}</span></div>${I('fwd', 16)}</a>`).join('')}</div></section>`
      + `<section class="pn share"><div><h2>Parents’ result link</h2><p class="mut">Share it so parents can open published results.</p></div><button class="btn o" onclick="shP()">${I('link', 16)} Share link</button></section>`;
  };

  R.enquiries = () => {
    setTimeout(loadEnquiries, 0);
    return PH('Enquiries', { sub: 'Messages from parents who used the form on your school website.' }) + adminNav('enquiries')
      + `<section class="pn" id="enqBox"><p class="mut">Loading…</p></section>`;
  };
  async function loadEnquiries() {
    const el = g('enqBox'); if (!el) return;
    try {
      const list = (await window.GOVApi('/enquiries')).enquiries || [];
      el.innerHTML = list.length
        ? `<ul class="enq">${list.map((e) => `<li><div class="eh"><b>${esc(e.name)}</b><time>${esc(String(e.createdAt || '').slice(0, 10))}</time></div><a href="tel:${esc(e.phone)}">${esc(e.phone)}</a><p>${esc([e.level, e.message].filter(Boolean).join(' · '))}</p></li>`).join('')}</ul>`
        : empty('mail', 'No enquiries yet', 'When a parent uses the enquiry form on your website, their message appears here.', `<a class="btn o" href="#site">Open website</a>`);
    } catch (e) { el.innerHTML = `<p class="mut" style="color:var(--red)">${esc(e.message || 'Could not load enquiries.')}</p><button class="btn o s" onclick="draw()">Try again</button>`; }
  }

  R.platform = () => {
    if (!S.isOwner) return PH('GOV review') + `<section class="pn">${empty('lock', 'For GOV staff only', 'This page reviews verification applications across every school on the platform.', `<a class="btn o" href="#admin">Back to owner admin</a>`)}</section>`;
    setTimeout(loadPlatform, 0);
    return PH('GOV review', { sub: 'Verification applications and every school on the platform.' })
      + `<div id="platBox"><section class="pn"><p class="mut">Loading…</p></section></div>`;
  };
  async function loadPlatform() {
    const el = g('platBox'); if (!el) return;
    try {
      const [v, all] = [await window.GOVApi('/platform/verifications'), await window.GOVApi('/platform/overview')];
      const link = (u, t) => u ? `<a class="btn o s" target="_blank" rel="noopener" href="${esc(u)}">${t}</a>` : '';
      const apps = v.schools || [], schools = all.schools || [];
      el.innerHTML = `<section class="pn"><div class="pn-h"><h2>Badge applications</h2><span class="mut">${apps.length} waiting</span></div>${apps.length ? apps.map((s) => `<details class="fold app"><summary><b>${esc(s.name)}</b><em>${esc(s.owner)}</em></summary><dl><dt>Address</dt><dd>${esc(s.address)}</dd><dt>Owner</dt><dd>${esc(s.owner)}</dd><dt>CAC</dt><dd>${esc(s.rc)}</dd><dt>NIN or BVN</dt><dd>${esc(s.nin)}</dd>${s.reason ? `<dt>Note</dt><dd>${esc(s.reason)}</dd>` : ''}</dl><div class="hc">${link(s.certificate, 'Certificate')}${link(s.selfie, 'Selfie')}${link(s.signature, 'Signature')}${s.loc ? link('https://www.google.com/maps?q=' + encodeURIComponent(s.loc.lat + ',' + s.loc.lng), 'Map') : ''}</div><label class="fl"><span>Reason (needed to reject)</span><input id="why-${esc(s.id)}"></label><div class="duo"><button class="btn" onclick="decide('${esc(s.id)}','approved')">Approve badge</button><button class="btn o" onclick="decide('${esc(s.id)}','rejected')">Reject</button></div></details>`).join('') : empty('check', 'No applications waiting', 'New verification requests show up here.')}</section>`
        + `<section class="pn"><div class="pn-h"><h2>All schools</h2><span class="mut">${schools.length}</span></div>${schools.map((s) => `<div class="row"><div><b>${esc(s.school)}</b><div class="mut">${plural(s.classes || 0, 'class', 'classes')}</div></div>${pill(s.status === 'approved' ? 'Verified' : s.status)}</div>`).join('') || '<p class="mut">No schools yet.</p>'}</section>`;
    } catch (e) { el.innerHTML = `<section class="pn"><p style="color:var(--red)">${esc(e.message || 'Could not load.')}</p><button class="btn o s" onclick="draw()">Try again</button></section>`; }
  }

  /* =========================================================
     Website templates
     ========================================================= */
  const miniSite = (t) => {
    const u = S.u || {}, logo = u.logo ? `<img src="${esc(u.logo)}" alt="">` : '';
    return `<div class="tpm tpm-${t}" aria-hidden="true"><div class="tpm-nav"><span class="lg">${logo}</span><i></i><i></i><i></i></div><div class="tpm-hero"><b>${esc(u.biz || 'Your school')}</b><span>${esc(u.tag || 'Your motto goes here')}</span><u></u></div><div class="tpm-body"><i></i><i></i><i></i></div></div>`;
  };
  R.templates = () => {
    const cur = (S.u && S.u.tpl) || 'Classic';
    return PH('Website template', { crumb: crumb('#webed', 'Public website'), sub: 'Choose how your public school website looks. Your text and photos stay the same.', acts: `<a class="btn o" href="#site">${I('eye', 16)} Preview website</a>` })
      + `<div class="tpg">${WT.map((t) => `<button type="button" class="tpc ${cur === t[0] ? 'on' : ''}" aria-pressed="${cur === t[0]}" onclick="govPickTpl('${t[0]}')">${miniSite(t[0])}<span class="tpc-t"><b>${t[0]}</b><span>${esc(t[1])}</span></span>${cur === t[0] ? `<em class="tpc-on">${I('check', 14)} In use</em>` : ''}</button>`).join('')}</div>`;
  };
  window.govPickTpl = (t) => {
    if ((S.u.tpl || 'Classic') === t) return;
    S.u.tpl = t; save(); stay(draw); if (window.govToast) govToast(`${t} template applied`);
  };
  // The website editor keeps one row instead of the full list.
  const baseWebed = R.webed;
  R.webed = () => {
    const html = baseWebed(), cur = (S.u && S.u.tpl) || 'Classic', d = (WT.find((t) => t[0] === cur) || [])[1] || '';
    const row = `<h2>Template</h2><a class="tplrow" href="#templates"><span class="sw sw-${cur}"></span><div><b>${esc(cur)}</b><span>${esc(d)}</span></div><em>Change</em></a>`;
    return html.replace(/<h2>Template<\/h2><div class="tpl">[\s\S]*?(?=<h2>Photos<\/h2>)/, row);
  };

  /* =========================================================
     Class page
     ========================================================= */
  const fold = {};
  window.govFold = (k, o) => { fold[k] = o; };
  window.govRosterFilter = (inp) => {
    const q = inp.value.trim().toLowerCase();
    document.querySelectorAll('#app .ros .pr').forEach((a) => { a.hidden = !!q && !a.dataset.n.includes(q); });
  };
  window.govOpenPupil = (k) => { const c = S.classes[S.kc]; if (!c) return; c.sel = k; ptab = isTeacher() && c.st !== 'Approved' ? 'scores' : 'report'; };

  const prow = (c, k) => {
    const n = done(c, k), all = c.subs.length && n === c.subs.length, a = avg(c, k);
    return `<a class="pr ${all ? 'ok' : ''}" href="#pupil" data-n="${esc(c.stu[k].toLowerCase())}" onclick="govOpenPupil(${k})">${avt(c.stu[k])}<div><b>${esc(c.stu[k])}</b><span class="s">${n} of ${c.subs.length} scored</span></div><span class="av2">${n ? Math.round(a) + '%' : '—'}</span>${I('fwd', 16)}</a>`;
  };

  R.klass = () => {
    const T = isTeacher(), c = S.classes[S.kc];
    if (!c) return T ? PH('My class', { sub: `No class is assigned to you yet. Ask the school owner at ${esc(S.u.biz)} to assign one.` }) : R.classes();
    window.govClassSync && window.govClassSync();
    const n = c.stu.length, locked = c.st === 'Approved', A = c.stu.map((_, k) => avg(c, k));
    const unscored = c.stu.filter((_, k) => done(c, k) < c.subs.length).length;
    // what happens next
    let next;
    if (T) {
      next = locked ? `<h2>Signed by the school</h2><p class="mut">Signed on ${esc(c.ad)}. ${c.pub ? 'Published to parents.' : 'Waiting to be published.'}</p>`
        : `<h2>${c.st === 'Submitted' ? 'Submitted' : 'Submit your results'}</h2><p class="mut">${c.st === 'Submitted' ? 'The school owner will review it.' : !n ? 'Add your students first.' : unscored ? `${plural(unscored, 'student still needs', 'students still need')} scores.` : 'All scores are in.'}</p><p class="mut" id="er"></p><button class="btn f" onclick="submitRep()">${c.st === 'Submitted' ? 'Resubmit' : 'Submit'} to school owner</button>`;
    } else {
      next = c.st === 'Submitted' ? `<h2>Ready for your signature</h2><p class="mut">Open any student to check their report, then sign all ${n} at once.</p><button class="btn f" onclick="approve()">Approve and sign ${n} results</button><button class="btn o f" onclick="retT()">Return to teacher</button>`
        : locked ? (c.pub ? `<h2>Published</h2><p class="mut">Parents have been able to see these results since ${esc(c.pd)}.</p><button class="btn o f" onclick="pubC(0)">Unpublish</button>` : `<h2>Signed, not published</h2><p class="mut">Signed on ${esc(c.ad)}. Parents cannot see these results yet.</p><button class="btn f" onclick="pubC(1)">Publish to school portal</button>`)
          : `<h2>Waiting for the teacher</h2><p class="mut">The class teacher has not submitted scores yet.</p>`;
    }
    const top = A.indexOf(Math.max(...A)), scored = A.some((a) => a > 0);
    const summary = n && scored ? `<section class="pn"><h2>Class summary</h2><div class="fig3"><div><b>${(A.reduce((a, b) => a + b, 0) / n).toFixed(1)}%</b><span>Average</span></div><div><b>${A.filter((a) => a >= 40).length}/${n}</b><span>Passed</span></div><div><b class="nm">${A[top] > 0 ? esc(c.stu[top].split(' ')[0]) : '—'}</b><span>Top student</span></div></div></section>` : '';
    const addForm = locked ? '' : `<details class="fold inner" ${fold.add ? 'open' : ''} ontoggle="govFold('add',this.open)"><summary>Add a student</summary><div class="addform"><label class="fl"><span>Student full name</span><input id="nst" autocomplete="off" placeholder="Full name"></label><label class="fl"><span>Parent or guardian phone</span><input id="nph" inputmode="tel" autocomplete="off" placeholder="0803 123 4567"></label><label class="fl"><span>Age (optional)</span><input id="nage" inputmode="numeric" placeholder="11"></label><label class="fl"><span>Sex (optional)</span><select id="nsex"><option value="">Not recorded</option><option>Female</option><option>Male</option><option>Other</option></select></label><button class="btn" onclick="addStudent()">Add to class register</button></div>${bulkUI()}</details>`;
    const roster = `<section class="pn"><div class="pn-h"><h2>Students</h2><span class="mut">${n}</span></div>${n > 7 ? `<input class="rsearch" type="search" placeholder="Search students" aria-label="Search students" oninput="govRosterFilter(this)">` : ''}${n ? `<div class="ros">${c.stu.map((_, k) => prow(c, k)).join('')}</div>` : empty('team', 'No students yet', 'Add each student with a parent phone so their parents can check results.')}${addForm}</section>`;
    const owner = T ? '' : `<details class="pn fold" ${fold.subs ? 'open' : ''} ontoggle="govFold('subs',this.open)"><summary>Subjects <em>${c.subs.length}</em></summary><ul class="chipl">${c.subs.map((s, j) => `<li><span>${esc(s)}</span><button type="button" aria-label="Remove ${esc(s)}" onclick="c_(c=>c.subs.splice(${j},1))">${I('x', 14)}</button></li>`).join('')}</ul><div class="addr"><input id="ns" placeholder="Add a subject" aria-label="New subject"><button class="btn" onclick="const v=$('ns').value.trim();v&&c_(c=>c.subs.push(v))">Add</button></div></details>`
      + `<details class="pn fold" ${fold.set ? 'open' : ''} ontoggle="govFold('set',this.open)"><summary>Class settings</summary><label class="fl"><span>Class teacher</span><select id="ct" onchange="setT(this.value)"><option value="">Not assigned</option>${S.team.map((m, i) => m.joined ? `<option value="${i}" ${c.t == i ? 'selected' : ''}>${esc(m.n)}</option>` : '').join('')}</select></label>${S.team.some((m) => m.joined) ? '' : `<p class="mut">No teacher has joined yet. <a href="#team">Invite one</a>.</p>`}<label class="fl"><span>Principal’s remark, shown on every result</span><textarea rows="2" onchange="c_(c=>c.prm=this.value,1)">${esc(c.prm)}</textarea></label><button class="btn o s danger" onclick="confirmT('Delete this class and all its results?','delC()')">Delete class</button></details>`;
    const sub = `${plural(c.subs.length, 'subject', 'subjects')}, ${plural(n, 'student', 'students')} · ${esc(TERM(c))}`;
    return (T ? `<div class="pickr">${teacherClassPicker()}</div>` : '')
      + PH(esc(c.n), { crumb: T ? '' : crumb('#classes', 'Classes'), sub })
      + (T && c.returnNote ? `<div class="banner"><span>Correction requested: ${esc(c.returnNote)}</span></div>` : '')
      + `<section class="pn railbox">${rail(stageOf(c))}</section>`
      + `<div class="cols"><div>${roster}</div><div><section class="pn next">${next}</section>${summary}${owner}</div></div>`;
  };

  /* =========================================================
     Student page
     ========================================================= */
  let ptab = 'report';
  window.govPupilTab = (t) => { ptab = t; stay(draw); };
  window.govStep = (d) => { const c = S.classes[S.kc], n = c.stu.length; c.sel = Math.max(0, Math.min(n - 1, (c.sel || 0) + d)); draw(); scrollTo(0, 0); };
  window.govRate = (btn, kind, k, name, i) => {
    const row = btn.closest('.rt'), was = btn.classList.contains('on'), val = was ? '' : String(i);
    (kind === 'aff' ? svAff : svSkill)(k, name, val);
    row.querySelectorAll('button').forEach((b) => { const on = !was && b === btn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    row.querySelector('em').textContent = val ? ratingName(val) : 'Not rated';
  };
  window.ppTot = (el) => {
    const tr = el.closest('tr'), v = [...tr.querySelectorAll('input')].map((x) => x.value.trim());
    tr.querySelector('.tot').textContent = v[0] !== '' && v[1] !== '' ? (+v[0] || 0) + (+v[1] || 0) : '—';
  };

  const ratings = (c, si, items, store, kind) => items.map((x) => {
    const cur = (store || {})[x] || '';
    return `<div class="rt" role="group" aria-label="${esc(x)}"><span>${esc(x)}</span><div class="rt-s">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="${cur == i ? 'on' : ''}" aria-pressed="${cur == i}" aria-label="${i}, ${ratingName(i)}" title="${ratingName(i)}" onclick="govRate(this,'${kind}',${si},'${x}',${i})">${i}</button>`).join('')}</div><em>${cur ? ratingName(cur) : 'Not rated'}</em></div>`;
  }).join('');

  const tabReport = (c, si) => {
    const html = resultSheet(c, si), m = html.match(/^<div class="report-tools">[\s\S]*?<\/div>/), tools = m ? m[0] : '', rest = m ? html.slice(tools.length) : html;
    const cap = c.pub ? 'Published to parents.' : c.st === 'Approved' ? 'Signed. Not published yet.' : 'Preview. It updates as scores change.';
    return `<section class="pp-report"><div class="pp-bar"><span class="mut">${cap}</span>${tools}</div><div class="pp-stage"><div class="pp-fit">${rest}</div></div></section>`;
  };
  const tabDetails = (c, si) => {
    const v = (m) => esc((c[m] || {})[si] || '');
    const f = (id, label, m, o = {}) => `<label class="fl ${o.wide ? 'wide' : ''}"><span>${label}</span><input id="${id}" ${o.mode ? `inputmode="${o.mode}"` : ''} value="${o.raw != null ? o.raw : v(m)}" ${o.ph ? `placeholder="${o.ph}"` : ''} onchange="${o.fn || `sv('${m}',${si},this.value)`}">${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
    return `<div class="pp-form"><section class="pn"><h2>Student</h2><div class="fg">${f('par_', 'Parent or guardian phone', 'parent', { wide: 1, mode: 'tel', fn: `saveParentPhone(${si},this.value)`, hint: 'Parents use this number to look up results.' })}${f('ad_', 'Admission number', 'adm')}${f('age_', 'Age', 'age', { mode: 'numeric' })}<label class="fl"><span>Sex</span><select id="sex_" onchange="sv('sex',${si},this.value)"><option value="">Not recorded</option>${['Female', 'Male', 'Other'].map((x) => `<option ${((c.sex || {})[si] || '') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div></section>`
      + `<section class="pn"><h2>Attendance and health</h2><div class="fg">${f('at_', `Days present${S.u.opened ? ` of ${esc(S.u.opened)}` : ''}`, 'att', { mode: 'numeric' })}${f('height_', 'Height', 'height', { ph: '120 cm' })}${f('weight_', 'Weight', 'weight', { ph: '24 kg' })}</div></section>`
      + `<section class="pn"><h2>Next term</h2><div class="fg">${f('promoted_', 'Promoted to', 'promoted', { ph: 'Primary 1' })}${f('readiness_', 'Readiness', 'readiness', { ph: 'Ready for next class' })}${f('bill_', 'Bill for next term', 'bill', { wide: 1, ph: 'Amount or note' })}</div></section>`
      + `<button class="btn o s danger" onclick="confirmT('Remove this student and their scores?','rmS(${si})')">Remove student</button></div>`;
  };
  const tabConduct = (c, si) => `<div class="pp-form two"><section class="pn"><div class="pn-h"><h2>Behaviour</h2><span class="mut">1 needs support, 5 excellent</span></div>${ratings(c, si, AFF, (c.aff || {})[si], 'aff')}</section><section class="pn"><div class="pn-h"><h2>Skills</h2></div>${ratings(c, si, SKILLS, (c.skill || {})[si], 'skill')}</section></div>`;
  const tabScores = (c, si) => {
    const sc = c.sc[si] || {};
    return `<div class="pp-form"><section class="pn"><div class="tw"><table class="pp-sc"><thead><tr><th>Subject</th><th>CA <small>40</small></th><th>Exam <small>60</small></th><th>Total</th></tr></thead><tbody>${c.subs.map((s, j) => {
      const x = sc[s] || ['', ''], ok = x[0] !== '' && x[1] !== '';
      return `<tr><td>${esc(s)}</td><td><input inputmode="numeric" aria-label="${esc(s)} CA" value="${x[0]}" onchange="setSc(${si},${j},0,this.value,40);ppTot(this)"></td><td><input inputmode="numeric" aria-label="${esc(s)} exam" value="${x[1]}" onchange="setSc(${si},${j},1,this.value,60);ppTot(this)"></td><td class="tot">${ok ? (+x[0] || 0) + (+x[1] || 0) : '—'}</td></tr>`;
    }).join('')}</tbody></table></div></section><section class="pn"><label class="fl"><span>Class teacher’s comment</span><textarea id="cm" rows="3" onchange="c_(c=>((c.cm=c.cm||{})[${si}]=this.value),1)">${esc((c.cm || {})[si] || '')}</textarea></label></section>${si < c.stu.length - 1 ? `<button class="btn f" onclick="govStep(1)">Next student</button>` : ''}</div>`;
  };

  R.pupil = () => {
    const T = isTeacher(), c = S.classes[S.kc];
    if (!c || !c.stu.length) return R.klass();
    window.govClassSync && window.govClassSync();
    const n = c.stu.length, si = Math.max(0, Math.min(c.sel || 0, n - 1)), locked = c.st === 'Approved'; c.sel = si;
    const tabs = locked ? [['report', 'Report']] : T ? [['scores', 'Scores'], ['details', 'Details'], ['conduct', 'Conduct and skills'], ['report', 'Report']] : [['report', 'Report'], ['details', 'Details'], ['conduct', 'Conduct and skills']];
    if (!tabs.some((t) => t[0] === ptab)) ptab = tabs[0][0];
    const a = avg(c, si), dn = done(c, si);
    const body = ptab === 'details' ? tabDetails(c, si) : ptab === 'conduct' ? tabConduct(c, si) : ptab === 'scores' ? tabScores(c, si) : tabReport(c, si);
    return PH(esc(c.stu[si]), {
      crumb: crumb('#klass', esc(c.n)),
      sub: `${dn} of ${c.subs.length} subjects scored${dn ? `, average ${a.toFixed(1)}%` : ''}`,
      acts: `<div class="pstep"><button class="btn o s" aria-label="Previous student" ${si === 0 ? 'disabled' : ''} onclick="govStep(-1)">${I('back', 18)}</button><span>${si + 1} of ${n}</span><button class="btn o s" aria-label="Next student" ${si === n - 1 ? 'disabled' : ''} onclick="govStep(1)">${I('fwd', 18)}</button></div>`
    })
      + (tabs.length > 1 ? `<div class="pgnav" role="tablist">${tabs.map((t) => `<button type="button" role="tab" aria-selected="${ptab === t[0]}" onclick="govPupilTab('${t[0]}')">${t[1]}</button>`).join('')}</div>` : '')
      + body;
  };

  // Print and image download look for the card next to the toolbar; the report now sits inside a stage.
  const baseCard = transcriptCard;
  transcriptCard = function (btn) {
    const r = btn && btn.closest && btn.closest('.pp-report');
    return r ? r.querySelector('.rc-tpl, .rc-result') : baseCard(btn);
  };

  // Scale the paper to the width of its stage so a full A4 report is readable on a phone.
  function fit() {
    document.querySelectorAll('#app .pp-stage').forEach((st) => {
      const wrap = st.firstElementChild, card = wrap && wrap.querySelector('.rc-result'); if (!card) return;
      wrap.style.zoom = 1;
      const cs = getComputedStyle(st), avail = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), w = wrap.offsetWidth || 733;
      wrap.style.zoom = Math.min(1, avail / w).toFixed(3);
    });
  }
  const baseDraw = draw;
  draw = function () { const r = baseDraw.apply(this, arguments); requestAnimationFrame(fit); return r; };
  addEventListener('resize', fit);
  draw();
})();
