(() => {
  const css = document.createElement('style');
  css.textContent = `
@media(min-width:900px){body main{max-width:1440px!important}.st-shell{max-width:1240px!important;width:100%}}
.sp{max-width:1200px;width:100%}
@media(max-width:600px){.st-shell{padding-left:8px!important;padding-right:8px!important}.sp-card{padding:14px}}
@media(min-width:960px){.sp-view[data-view=Home]:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.sp-view[data-view=Home]>:is(#stPayNote,.sp-stats){grid-column:1/-1}}
.g-tabs{display:flex;gap:5px;overflow-x:auto;padding:5px;margin:8px 0;border:1px solid var(--line);border-radius:14px;background:var(--card)}
.g-tabs button{flex:none;min-height:42px;padding:8px 16px;border:0;border-radius:10px;background:none;color:var(--mut);font:650 13.5px "Public Sans",sans-serif;cursor:pointer}
.g-tabs button[aria-pressed=true]{background:var(--role-action,var(--gr));color:var(--role-on,#fff)}
.g-tools{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.g-tools>*{flex:1 1 200px}
.sp-me .sp-stats>*{background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px}
.g-logo{width:56px;height:56px;object-fit:contain;display:block;margin:8px 0}
.g-n{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:var(--role-deep,#092B25);color:#fff;font:700 11px system-ui}
#gBell{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;width:48px;height:48px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--role-action,var(--gr));display:grid;place-items:center;box-shadow:var(--ds-elevation-2,0 10px 26px -14px rgba(15,61,46,.32))}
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
      // The portal draws its own tab strip, so this layer only keeps the
      // unread mark on the notices tab in step with the panel that is open.
      const open = document.querySelector('.sp-view:not([hidden])')?.dataset.view;
      const note = portal?.courses?.notices || '';
      const key = 'gov-note-' + portal?.student?.admissionNo;
      try {
        if (open === 'Notices') localStorage.setItem(key, note);
        badge(document.querySelector('.sp-tabs [data-tab=Notices]'), note && localStorage.getItem(key) !== note ? 1 : 0);
      } catch (e) { /* storage blocked: no badge */ }
    }
    const head = document.querySelector('.st-header');
    if (head && !head.querySelector('.g-logo')) head.insertAdjacentHTML('afterbegin', `<span class="g-logo">${LOGO}</span>`);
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

/* Student portal: the last touches the design system does not own. */
(() => {
  const css = document.createElement('style');
  css.textContent = `
.st-header .g-logo{width:44px;height:44px}
.st-header .g-logo svg{display:block;width:44px;height:44px}
.sp-bio:not(:empty)~.sp-quote{display:none}.sp-bio:empty{display:none}
@media(max-width:420px){.sp-me>.sp-top>.sp-btn{width:44px;padding:0;gap:0;font-size:0}.sp-me>.sp-top>.sp-btn .sp-ic{margin:0}}`;
  document.head.append(css);
})();

/* Student portal: the compact footer and the page padding. */
(() => {
  const css = document.createElement('style');
  css.textContent = `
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
    const share = document.querySelector('.sp-top > .sp-btn');
    if (share && !share.ariaLabel) share.ariaLabel = 'Share';
  };
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true });
})();
