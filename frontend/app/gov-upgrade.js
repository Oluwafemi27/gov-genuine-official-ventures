(() => {
  const css = document.createElement('style');
  css.textContent = `
@media(min-width:900px){body main{max-width:1440px!important}.st-shell{max-width:1240px!important;width:100%}}
.sp{max-width:1200px;width:100%}
@media(max-width:600px){.st-shell{padding-left:8px!important;padding-right:8px!important}.sp-card{padding:14px}}
@media(min-width:960px){.sp-view[data-tab=Home]:not([hidden]){display:block}}
.g-tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 0;margin:8px 0}
.g-tabs button{flex:none;min-height:44px;padding:8px 16px;border-radius:22px;border:1px solid #cdd6ea;background:#fff;color:#0f1f4b;font-weight:600;cursor:pointer}
.g-tabs button[aria-pressed=true]{background:#0f1f4b;border-color:#0f1f4b;color:#fff}
.g-tools{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.g-tools>*{flex:1 1 200px}
.g-logo{width:56px;height:56px;object-fit:contain;display:block;margin:8px 0}.sp-top .g-logo{margin:0 auto 4px}.sp-top span.g-logo svg{width:100%;height:100%}
.g-n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:#c62828;color:#fff;font:700 11px system-ui}
#gBell{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;width:48px;height:48px;border-radius:50%;border:1px solid #cdd6ea;background:#fff;color:#0f1f4b;display:grid;place-items:center}
#gBell .g-n{position:absolute;top:-4px;right:-4px;margin:0}
.g-dash{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:12px 0}
.g-dash a{border:1px solid #8884;border-radius:14px;padding:16px;text-decoration:none;color:inherit}.g-dash b{display:block;font-size:26px}`;
  document.head.append(css);

  const admin = R.admin;
  R.admin = () => {
    if (!S.u || !S.u.biz) return admin();
    const c = S.classes || [], steps = steps_();
    const tile = (href, n, label) => `<a href="#${href}"><b>${n}</b>${label}</a>`;
    const overview = `<nav class="g-dash">${
      
      
      tile('team', (S.team || []).filter((m) => m.joined).length, 'Teachers') +
      tile('classes', c.filter((x) => x.st === 'Submitted').length, 'Awaiting signature') +
      
      tile('rdesign', esc(S.u.rt || 'Not set'), 'Result template') +
      tile('webed', 'Edit', 'School website') +
      tile('dashboard', `${steps.filter((x) => x[1]).length}/${steps.length}`, 'Setup steps')
    }</nav>` + admin();
    const panel = (id, html) => `<div data-p="${id}" ${id === tab ? '' : 'hidden'}>${html}</div>`;
    setTimeout(restore, 0);
    return `<h1>School control dashboard</h1><div class="g-tabs">${[['overview', 'Overview'], ['review', 'Student review'], ['notices', 'Notices & timetables']].map(([id, l]) => `<button data-t="${id}" aria-pressed="${id === tab}" onclick="gTab('${id}')">${l}</button>`).join('')}</div>`
      + panel('overview', overview)
      + panel('review', `<div class="g-tools"><input id="gFind" type="search" placeholder="Search name or class" aria-label="Search name or class" oninput="gFilter()"><button class="sp-btn" onclick="gApproveAll(this)">Approve all shown photos</button></div>` + R.review())
      + panel('notices', (c.length > 1 ? `<div class="g-tools"><select id="gFrom" aria-label="Copy from">${opt(c)}</select><select id="gTo" aria-label="Copy to">${opt(c).replace('value="1"', 'value="1" selected')}</select><button class="sp-btn" onclick="gCopy()">Copy timetable</button></div>` : '') + R.notices().replace(/<a href="#classes">[^<]*<\/a>/, ''));
  };

  let tab = 'overview';
  const drafts = {};
  const opt = (c) => c.map((x, i) => `<option value="${i}">${esc(x.n)}</option>`).join('');
  const restore = () => Object.entries(drafts).forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.value = v; });
  document.addEventListener('input', (e) => { if (/^sp(Notice|Tt\d+)$/.test(e.target.id)) drafts[e.target.id] = e.target.value; });
  const publish = window.spPublish;
  window.spPublish = () => { publish(); Object.keys(drafts).forEach((k) => delete drafts[k]); window.flushGovChanges?.(); };
  window.gTab = (id) => {
    tab = id;
    document.querySelectorAll('[data-p]').forEach((p) => { p.hidden = p.dataset.p !== id; });
    document.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === id));
  };
  window.gFilter = () => {
    const q = document.getElementById('gFind').value.toLowerCase();
    document.querySelectorAll('#spReview figure, #spReview .sp-row').forEach((x) => { x.style.display = x.textContent.toLowerCase().includes(q) ? '' : 'none'; });
  };
  window.gApproveAll = async (btn) => {
    const list = [...document.querySelectorAll('#spReview figure:not([style*="none"]) [data-action=approve]')];
    if (!list.length) return alertT('No photos are waiting.');
    if (btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = `Tap again to approve ${list.length}`; return; }
    btn.disabled = true;
    try {
      for (const b of list) await GOVApi('/review', { method: 'POST', body: JSON.stringify({ kind: 'photo', id: b.dataset.id, action: 'approve' }) });
    } catch (e) { alertT(e.message); }
    draw();
  };
  window.gCopy = () => {
    const from = document.getElementById('spTt' + document.getElementById('gFrom').value);
    const to = document.getElementById('spTt' + document.getElementById('gTo').value);
    if (to === from) return alertT('Pick two different classes.');
    if (to.value.trim()) return alertT('Clear that class timetable first.');
    to.value = drafts[to.id] = from.value;
  };
  const classes = R.classes;
  R.classes = () => classes().replace(/<p><a class="sp-btn" href="#(notices|review)">[^<]*<\/a><\/p>/g, '');

  let portal = null;
  const show = window.GOVPortalShow;
  window.GOVPortalShow = (box, profile, token) => { portal = profile; return show(box, profile, token); };

  const unread = () => {
    if (!S.u) return null;
    if (S.sess === 'owner') return ['alerts', (S.notifs || []).filter((n) => !n.r).length];
    if (S.sess !== 'teacher') return null;
    const m = (S.team || [])[S.as] || {};
    const total = (S.tnotes || []).filter((x) => (x.teacherId ? x.teacherId === m.id : x.i === S.as)).length;
    const key = 'gov-seen-' + m.id;
    try {
      if (location.hash === '#tnotifs') localStorage.setItem(key, total);
      return ['tnotifs', Math.max(0, total - Number(localStorage.getItem(key) || 0))];
    } catch (e) { return ['tnotifs', total]; }
  };
  const badge = (el, n) => {
    const old = el.querySelector(':scope > .g-n');
    if (old && old.textContent === String(n)) return;
    old?.remove();
    if (n) el.insertAdjacentHTML('beforeend', `<span class="g-n" aria-label="${n} unread">${n}</span>`);
  };
  const paint = () => {
    const u = unread();
    let bell = document.getElementById('gBell');
    if (!u) bell?.remove();
    else {
      if (!bell) {
        document.body.insertAdjacentHTML('beforeend', `<a id="gBell" aria-label="Notifications">${I('bell', 22)}</a>`);
        bell = document.getElementById('gBell');
      }
      bell.href = '#' + u[0];
      badge(bell, u[1]);
      document.querySelectorAll(`a[href="#${u[0]}"]:not(#gBell)`).forEach((a) => badge(a, u[1]));
    }
    const top = document.querySelector('.sp-me > .sp-top');
    if (top) {
      if (!document.querySelector('.sp-nav') && !document.querySelector('.g-st')) top.insertAdjacentHTML('afterend', `<nav class="g-tabs g-st">${['Home', 'Results', 'Subjects', 'Timetable', 'Notices', 'Fees'].map((t) => `<button onclick="spTab('${t}')" data-s="${t}">${t}</button>`).join('')}</nav>`);
      const open = document.querySelector('.sp-view:not([hidden])')?.dataset.tab;
      document.querySelectorAll('.sp-nav [role="tab"]').forEach((b) => {
        const selected = b.dataset.tab === open;
        b.setAttribute('aria-selected', String(selected));
        b.tabIndex = selected ? 0 : -1;
      });
      const note = portal?.courses?.notices || '';
      const key = 'gov-note-' + portal?.student?.admissionNo;
      try {
        if (open === 'Notices') localStorage.setItem(key, note);
        badge(document.querySelector('.sp-nav [data-tab="Notices"]'), note && localStorage.getItem(key) !== note ? 1 : 0);
      } catch (e) { /* storage blocked: no badge */ }
    }
    const head = document.querySelector('.sp-me > .sp-top > div') || document.querySelector('.st-header');
    if (head && !head.querySelector('.g-logo')) {
      const src = (top && portal?.school?.logo) || S.u?.logo;
      head.insertAdjacentHTML('afterbegin', src ? `<img class="g-logo" alt="School logo" src="${esc(src)}">` : `<span class="g-logo">${LOGO}</span>`);
    }
  };
  addEventListener('gov:notifications', paint);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  paint();
})();

/* Student portal header and phone layout */
(() => {
  const css = document.createElement('style');
  css.textContent = `
.sp-top .g-logo{width:44px;height:44px}
.sp-top>div{display:grid;grid-template-columns:auto minmax(0,1fr);justify-content:start;align-items:center;column-gap:10px}
.sp-top>div>.g-logo{grid-column:1;grid-row:1/4;margin:0}
.sp-bio:not(:empty)~.sp-quote{display:none}.sp-bio:empty{display:none}
@media(max-width:600px){.sp-top>div>.g-logo{width:38px;height:38px}.sp-top>div>.g-logo svg{width:38px;height:38px}}`;
  document.head.append(css);
})();

/* Student portal: one-row header, clear pencil button, compact footer */
(() => {
  const css = document.createElement('style');
  css.textContent = `
.sp-me>.sp-top .sp-round{display:grid;place-items:center;padding:0;line-height:1;margin:0}
.sp-me .sp-photo label{display:grid;place-items:center;width:28px;height:28px;margin:0;padding:0;box-sizing:border-box;background:var(--role-action,#168d89);color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(15,61,46,.2)}
.sp-me .sp-photo label .sp-ic{display:block;width:14px;height:14px;stroke:#fff!important;fill:none!important;stroke-width:1.8}
body:has(.sp-me) #app{min-height:0!important;padding-bottom:0!important}
body:has(.sp-me) main{padding-bottom:8px!important}
body:has(.sp-me) #foot{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:2px 20px;width:100%;max-width:1320px;margin:0 auto!important;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px))!important;border-top:1px solid var(--line);line-height:1.4;font-size:13px;text-align:center}
body:has(.sp-me) #foot a{margin:0;padding:4px 0;min-height:0}
body:has(.sp-me) #foot span{margin:0}`;
  document.head.append(css);
  const PENCIL = '<path d="M17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Z"/><path d="m15 5 4 4"/>';
  const fix = () => {
    const icon = document.querySelector('.sp-photo label .sp-ic');
    if (icon && !icon.dataset.pencil) { icon.dataset.pencil = '1'; icon.innerHTML = PENCIL; }
    const share = document.querySelector('.sp-top-actions .sp-share');
    if (share && !share.ariaLabel) share.ariaLabel = 'Share';
  };
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true });
})();
