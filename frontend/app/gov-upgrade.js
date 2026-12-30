(() => {
  const css = document.createElement('style');
  css.textContent = `
@media(min-width:900px){body main{max-width:1440px!important}.st-shell{max-width:1240px!important;width:100%}}
.sp{max-width:1200px;width:100%}
@media(max-width:600px){.st-shell{padding-left:8px!important;padding-right:8px!important}.sp-card{padding:14px}}
@media(min-width:960px){.sp-view[data-tab=Home]:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.sp-view[data-tab=Home]>:is(#stPayNote,.sp-card:first-of-type,h3,.sp-quick){grid-column:1/-1}}
.g-tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 0;margin:8px 0}
.g-tabs button{flex:none;min-height:44px;padding:8px 16px;border-radius:22px;border:1px solid #cdd6ea;background:#fff;color:#0f1f4b;font-weight:600;cursor:pointer}
.g-tabs button[aria-pressed=true]{background:#0f1f4b;border-color:#0f1f4b;color:#fff}
.g-tools{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.g-tools>*{flex:1 1 200px}
.sp-me .sp-card:has(.sp-who){background:linear-gradient(135deg,#e9f0ff,#fff 60%)}
.sp-me .sp-stats>*{background:#fff;border:1px solid #e6eaf3;border-radius:12px;padding:10px}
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
      if (!document.querySelector('.g-st')) top.insertAdjacentHTML('afterend', `<nav class="g-tabs g-st">${['Home', 'Results', 'Subjects', 'Timetable', 'Notices', 'Fees'].map((t) => `<button onclick="spTab('${t}')" data-s="${t}">${t}</button>`).join('')}</nav>`);
      const open = document.querySelector('.sp-view:not([hidden])')?.dataset.tab;
      document.querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === open));
      const note = portal?.courses?.notices || '';
      const key = 'gov-note-' + portal?.student?.admissionNo;
      try {
        if (open === 'Notices') localStorage.setItem(key, note);
        badge(document.querySelector('[data-s=Notices]'), note && localStorage.getItem(key) !== note ? 1 : 0);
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
.sp-top>div{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;column-gap:10px}
.sp-top>div>.g-logo{margin:0}.sp-top>div>small{flex-basis:100%}
.sp-bio:not(:empty)~.sp-quote{display:none}.sp-bio:empty{display:none}
@media(max-width:600px){.sp-me .sp-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}}`;
  document.head.append(css);
})();

/* Student portal: one-row header, clear pencil button, compact footer */
(() => {
  const css = document.createElement('style');
  css.textContent = `
.sp-me>.sp-top{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:12px;text-align:left;background:#fff;border:1px solid #e6eaf3;border-radius:16px;padding:10px 12px}
.sp-me>.sp-top>div{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:10px;justify-content:start;align-items:center}
.sp-me>.sp-top>div>.g-logo{grid-column:1;grid-row:1/3;align-self:center;display:grid;place-items:center;width:44px;height:44px;margin:0}.sp-me>.sp-top>div>.g-logo svg{display:block;width:44px;height:44px;margin:0}
.sp-me>.sp-top>div>h2{grid-column:2;grid-row:1;font-size:18px;line-height:1.2;align-self:end}
.sp-me>.sp-top>div>small{grid-column:2;grid-row:2;align-self:start;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-me>.sp-top .sp-round{display:grid;place-items:center;padding:0;line-height:1;margin:0}
.sp-me>.sp-top>.sp-btn{margin:0;width:auto}
@media(max-width:420px){.sp-me>.sp-top>.sp-btn{width:44px;padding:0;gap:0;font-size:0}}
.sp-me .sp-photo label{display:grid;place-items:center;width:36px;height:36px;margin:0;padding:0;box-sizing:border-box;background:#fff;color:#0f1f4b;border:1px solid #cdd6ea;box-shadow:0 2px 8px #0f1f4b33}
.sp-me .sp-photo label .sp-ic{display:block;width:20px;height:20px;stroke:#0f1f4b!important;fill:none!important;stroke-width:1.8}
body:has(.sp-me) #app{min-height:0!important;padding-bottom:0!important}
body:has(.sp-me) main{padding-bottom:8px!important}
body:has(.sp-me) #foot{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:2px 20px;margin:0!important;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px))!important;border-top:1px solid #e6eaf3;line-height:1.4;font-size:13px;text-align:center}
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
