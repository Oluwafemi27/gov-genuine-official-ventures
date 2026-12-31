/* GOV bursar account. A bursar signs in with their own account (from an invite link), sees fee invoices for the school and
   records payments received at the school. The server limits a bursar to fees: no results, classes or settings. */
(() => {
  'use strict';
  if (!PUB.includes('bursar')) PUB.push('bursar');
  const B = window.GOVBursarState = { phase: 'init', data: null, err: '', note: '', tab: 'pay', q: '', filter: 'all' };
  const money = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');
  const api = (p, o) => window.GOVApi(p, o), post = (p, body) => api(p, { method: 'POST', body: JSON.stringify(body) });
  const say = (e) => (e && e.message) || 'Something went wrong. Please try again.';
  const params = () => new URLSearchParams(location.search);

  async function boot() {
    B.phase = 'loading'; B.err = ''; draw();
    let acct = null; try { acct = await window.GOVAuth.start(); } catch { /* not signed in */ }
    if (!acct) { B.phase = 'signin'; return draw(); }
    try {
      const token = params().get('bursar'), sid = params().get('school');
      if (token && sid) {
        const r = await post('/bursars/accept', { schoolId: sid, token });
        B.note = `You can now record fee payments for ${r.school || 'this school'}.`;
        history.replaceState(null, '', location.pathname + '#bursar');
      }
      B.data = await api('/bursar/overview'); B.phase = 'ready';
    } catch (e) { B.phase = 'error'; B.err = say(e); }
    draw();
  }
  async function refresh() { try { B.data = await api('/bursar/overview'); } catch (e) { B.err = say(e); } draw(); }

  const card = (l, v) => `<div class="bur-card"><span>${l}</span><b>${v}</b></div>`;
  const matches = (i) => {
    const q = B.q.trim().toLowerCase();
    if (q && !`${i.student} ${i.admissionNo} ${i.className}`.toLowerCase().includes(q)) return false;
    return B.filter === 'all' || i.status === B.filter;
  };
  const invRow = (i, action) => `<div class="bur-row"><div class="bur-main"><b>${esc(i.student)}</b><span>${esc(i.className)} · ${esc(i.term)} ${esc(i.session)}${i.admissionNo ? ' · ' + esc(i.admissionNo) : ''}</span><div class="bur-bar" aria-hidden="true"><i style="width:${i.total ? Math.min(100, Math.round(i.paid / i.total * 100)) : 0}%"></i></div></div><div class="bur-amt"><b>${i.remaining ? money(i.remaining) : 'Paid'}</b><span class="bur-pill ${i.status === 'Paid' ? 'ok' : i.status === 'Partly paid' ? 'part' : ''}">${i.status}</span>${action && i.remaining ? `<button class="btn s" onclick="bursarRecord('${esc(i.id)}')">Record payment</button>` : ''}</div></div>`;

  const tabs = () => `<div class="bur-tabs" role="tablist">${[['pay', 'Record payment'], ['inv', 'Invoices'], ['hist', 'Payments']].map(([k, l]) => `<button role="tab" aria-selected="${B.tab === k}" class="${B.tab === k ? 'on' : ''}" onclick="bursarTab('${k}')">${l}</button>`).join('')}</div>`;
  const search = () => `<input class="bur-search" id="burQ" placeholder="Search student, class or admission number" value="${esc(B.q)}" oninput="bursarSearch(this.value)" aria-label="Search">`;
  const body = () => {
    const d = B.data;
    if (B.tab === 'pay') {
      const q = B.q.trim().toLowerCase(), list = q ? d.invoices.filter((i) => i.remaining && `${i.student} ${i.admissionNo} ${i.className}`.toLowerCase().includes(q)).slice(0, 12) : [];
      return `<p class="mut">Find the student, then record what the parent paid at the school.</p>${search()}<div id="burList">${B.q.trim() ? (list.map((i) => invRow(i, true)).join('') || '<p class="mut">No unpaid invoice matches that search.</p>') : '<p class="mut">Start typing a name or admission number.</p>'}</div>`;
    }
    if (B.tab === 'inv') {
      const list = d.invoices.filter(matches);
      return `${search()}<div class="chips">${['all', 'Unpaid', 'Partly paid', 'Paid'].map((k) => `<button class="chip ${B.filter === k ? 'on' : ''}" onclick="bursarFilter('${k}')">${k === 'all' ? 'All' : k}</button>`).join('')}</div><div id="burList">${list.slice(0, 80).map((i) => invRow(i, true)).join('') || '<p class="mut">No invoices to show.</p>'}${list.length > 80 ? `<p class="mut">Showing 80 of ${list.length}. Search to narrow the list.</p>` : ''}</div>`;
    }
    const q = B.q.trim().toLowerCase(), pays = d.payments.filter((p) => !q || `${p.student} ${p.receipt} ${p.method}`.toLowerCase().includes(q));
    return `${search()}<button class="btn o s" onclick="bursarCsv()">Download payments (CSV)</button><div id="burList">${pays.map((p, ix) => `<div class="bur-row"><div class="bur-main"><b>${esc(p.student)}</b><span>${esc(p.className)} · ${esc(p.method)} · ${esc(p.date)} · ${esc(p.receipt)}</span><span>Recorded by ${esc(p.by)}</span></div><div class="bur-amt"><b>${money(p.amount)}</b><button class="btn o s" onclick="bursarReceipt(${d.payments.indexOf(p)})">Receipt</button></div></div>`).join('') || '<p class="mut">No payments recorded yet.</p>'}</div>`;
  };

  R.bursar = () => {
    if (B.phase === 'init') setTimeout(boot, 0);
    const head = '<a href="#landing">‹ GOV home</a><h1>Bursar</h1>';
    if (B.phase === 'init' || B.phase === 'loading') return `${head}<p class="mut">Loading…</p>`;
    if (B.phase === 'signin') return `${head}<div class="box" style="padding:16px 18px"><p><b>Sign in to record fee payments.</b></p><p class="mut">Use the account the school owner invited. Open the invite link from the owner if you have not joined yet.</p><button class="btn f" onclick="bursarSignIn()">Sign in</button></div>`;
    if (B.phase === 'error') return `${head}<div class="box" style="padding:16px 18px"><p><b>${esc(B.err)}</b></p><p class="mut">If you were invited, open the invite link again. If your access was removed, ask the school owner.</p><button class="btn o" onclick="bursarRetry()">Try again</button> <button class="btn o" onclick="bursarSignOut()">Sign out</button></div>`;
    const d = B.data;
    return `<h1>${esc(d.school.biz)}</h1><p class="mut">Bursar: ${esc(d.bursar.name)} · <a href="#feetrack">Fee tracking</a> · <a href="#bursar" onclick="bursarSignOut();return false">Sign out</a></p>${B.note ? `<div class="banner"><span>${esc(B.note)}</span></div>` : ''}${B.err ? `<div class="banner"><span>${esc(B.err)}</span></div>` : ''}
<div class="bur-cards">${card('Collected today', money(d.totals.today))}${card('Total collected', money(d.totals.collected))}${card('Outstanding', money(d.totals.outstanding))}${card('Invoices', d.totals.invoices)}</div>${tabs()}<div class="bur-body">${body()}</div>`;
  };

  // Keep the search box focused while the list below it updates.
  const relist = () => { const box = document.getElementById('burList'); if (!box || !B.data) return draw(); const keep = document.getElementById('burQ'); const pos = keep ? keep.selectionStart : 0; const tmp = document.createElement('div'); tmp.innerHTML = body(); const nl = tmp.querySelector('#burList'); if (nl) box.innerHTML = nl.innerHTML; if (keep) { keep.focus(); try { keep.setSelectionRange(pos, pos); } catch { /* ignore */ } } };
  window.bursarSearch = (v) => { B.q = v; relist(); };
  window.bursarFilter = (k) => { B.filter = k; draw(); };
  window.bursarTab = (k) => { B.tab = k; B.q = ''; B.note = ''; draw(); };
  window.bursarSignIn = async () => { try { await window.GOVAuth.signIn(); B.phase = 'init'; draw(); } catch (e) { alertT(say(e)); } };
  window.bursarRetry = () => { B.phase = 'init'; draw(); };
  window.bursarSignOut = async () => { try { await window.GOVAuth.signOut(); } catch { /* already out */ } B.phase = 'signin'; B.data = null; draw(); };

  window.bursarRecord = (id) => {
    const i = B.data.invoices.find((x) => x.id === id); if (!i) return;
    sheet(`<h2>Record payment</h2><p class="mut">${esc(i.student)} · ${esc(i.className)} · Balance ${money(i.remaining)}</p><label for="burAmt">Amount received (₦)</label><input id="burAmt" type="number" min="1" max="${i.remaining}" step="1" inputmode="numeric" value="${i.remaining}"><label for="burMethod">Payment method</label><select id="burMethod"><option>Transfer</option><option>Cash</option><option>POS</option></select><label for="burRef">Reference or receipt note</label><input id="burRef" placeholder="Bank transfer reference or receipt book number"><label for="burDate">Payment date</label><input id="burDate" type="date" value="${new Date().toISOString().slice(0, 10)}"><p class="mut" id="burErr" role="alert"></p><button class="btn f" id="burSave" onclick="bursarSave('${esc(id)}')">Save payment</button><button class="btn o f" onclick="closeS()">Cancel</button>`);
  };
  window.bursarSave = async (id) => {
    const btn = document.getElementById('burSave'), err = document.getElementById('burErr'); if (btn) btn.disabled = true;
    try {
      const r = await post('/bursar/payments', { invoiceId: id, amount: Number(document.getElementById('burAmt').value), method: document.getElementById('burMethod').value, reference: document.getElementById('burRef').value.trim(), date: document.getElementById('burDate').value });
      closeS(); B.note = `Payment saved. Receipt ${r.receipt}. Balance left: ${money(r.remaining)}.`; await refresh();
    } catch (e) { if (err) err.textContent = say(e); if (btn) btn.disabled = false; }
  };

  const csv = (rows) => rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  window.bursarCsv = () => {
    const d = B.data, rows = [['Date', 'Receipt', 'Student', 'Class', 'Method', 'Amount (NGN)', 'Reference', 'Recorded by'], ...d.payments.map((p) => [p.date, p.receipt, p.student, p.className, p.method, p.amount, p.reference, p.by])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv' })); a.download = `fee-payments-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  window.bursarReceipt = (ix) => {
    const p = B.data.payments[ix]; if (!p) return;
    const el = document.createElement('div'); el.className = 'print-target bur-receipt';
    el.innerHTML = `<h2>${esc(B.data.school.biz)}</h2><p>Official fee receipt</p><table><tr><td>Receipt no.</td><td><b>${esc(p.receipt)}</b></td></tr><tr><td>Date</td><td>${esc(p.date)}</td></tr><tr><td>Student</td><td>${esc(p.student)}</td></tr><tr><td>Class</td><td>${esc(p.className)}</td></tr><tr><td>Amount paid</td><td><b>${money(p.amount)}</b></td></tr><tr><td>Method</td><td>${esc(p.method)}${p.reference ? ' · ' + esc(p.reference) : ''}</td></tr><tr><td>Received by</td><td>${esc(p.by)}</td></tr></table><p class="bur-rnote">Keep this receipt as proof of payment.</p>`;
    document.body.appendChild(el); document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); el.remove(); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done, { once: true }); window.print(); setTimeout(done, 2500);
  };

  // A direct link to #bursar was drawn before this file loaded, so draw it again now.
  if (location.hash === '#bursar') setTimeout(() => draw(), 0);

  const css = document.createElement('style');
  css.textContent = `.bur-cards{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin:12px 0}@media(min-width:700px){.bur-cards{grid-template-columns:repeat(4,1fr)}}
.bur-card{border:1px solid var(--line,#2a3a33);border-radius:12px;padding:12px 14px}.bur-card span{display:block;font-size:12px;opacity:.7}.bur-card b{font-size:19px}
.bur-tabs{display:flex;gap:6px;margin:10px 0;border-bottom:1px solid var(--line,#2a3a33)}.bur-tabs button{background:none;border:0;color:inherit;padding:10px 12px;font:inherit;font-weight:600;opacity:.65;border-bottom:3px solid transparent;cursor:pointer}.bur-tabs button.on{opacity:1;border-bottom-color:#52c28d}
.bur-search{width:100%;margin:6px 0 10px}.bur-row{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--line,#2a3a33);align-items:center}.bur-main{min-width:0;flex:1}.bur-main b{display:block}.bur-main span{display:block;font-size:12px;opacity:.7}
.bur-amt{text-align:right;display:flex;flex-direction:column;gap:6px;align-items:flex-end}.bur-bar{height:5px;border-radius:3px;background:rgba(127,127,127,.25);margin-top:6px;overflow:hidden}.bur-bar i{display:block;height:100%;background:#52c28d}
.bur-pill{font-size:11px;padding:2px 8px;border-radius:99px;background:rgba(127,127,127,.2)}.bur-pill.ok{background:rgba(82,194,141,.25)}.bur-pill.part{background:rgba(232,163,61,.25)}
.bur-receipt{display:none}body.printing .bur-receipt{display:block!important;padding:24px;font:14px/1.5 Arial,sans-serif;color:#000;background:#fff}.bur-receipt table{width:100%;border-collapse:collapse;margin:14px 0}.bur-receipt td{border:1px solid #888;padding:8px}.bur-rnote{font-size:12px;color:#444}`;
  document.head.appendChild(css);
})();
