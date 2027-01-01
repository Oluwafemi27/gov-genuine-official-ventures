/* Per-student fee tracking for the school owner and the bursar. */
(() => {
  if (!PUB.includes('feetrack')) PUB.push('feetrack');
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const naira = (n) => '₦' + Number(n || 0).toLocaleString('en-NG');
  let rows = [];
  const card = (s) => `<details class="box" style="padding:12px 16px;margin:10px 0"><summary><b>${h(s.student)}</b> · ${h(s.className)}<br>Billed ${naira(s.billed)} · Paid ${naira(s.paid)} · <b>Balance ${naira(s.balance)}</b></summary>${s.invoices.map((i) =>
    `<p><b>${h(i.term)} ${h(i.session)}</b>: ${naira(i.paid)} of ${naira(i.total)}</p><ul>${i.payments.map((p) => `<li>${h(String(p.date).slice(0, 10))}: ${naira(p.amount)}, ${h(p.method)} ${h(p.receipt)}</li>`).join('') || '<li>No payment yet</li>'}</ul>`).join('')}</details>`;
  window.feeFilter = (q) => {
    const list = rows.filter((s) => `${s.student} ${s.className}`.toLowerCase().includes(q.toLowerCase()));
    const sum = (k) => naira(list.reduce((n, s) => n + s[k], 0));
    document.getElementById('feeList').innerHTML = `<p><b>Billed ${sum('billed')} · Paid ${sum('paid')} · Owing ${sum('balance')}</b></p>` + (list.map(card).join('') || '<p>No invoices found.</p>');
  };
  async function load() {
    const api = window.GOVBackend.api;
    try {
      const d = await api('/fees/tracking').catch(() => api('/bursar/tracking'));
      rows = d.students; window.feeFilter('');
    } catch (e) { document.getElementById('feeList').textContent = e.message || 'Could not load fees.'; }
  }
  R.feetrack = () => { setTimeout(load, 0); return '<h1>Fee tracking</h1><p><a href="#admin">Owner admin</a> · <a href="#bursar">Bursar desk</a></p><input placeholder="Search student or class" oninput="feeFilter(this.value)"><div id="feeList">Loading…</div>'; };
})();
