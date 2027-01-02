/* Redesigned student portal and platform console. Loads after the other GOV scripts. */
(() => {
  const card = (title, body) => `<section class="sp-card"><h3>${title}</h3>${body}</section>`;
  const stat = (label, value) => `<div class="sp-card"><small>${label}</small><b>${esc(value === 0 || value ? value : '—')}</b></div>`;
  const rows = (list) => list.map(([k, v]) => `<div class="sp-row"><small>${k}</small><span>${esc(v || 'Not recorded')}</span></div>`).join('');

  const P = { user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-6 12-6 12 0M16 5a3 3 0 0 1 0 6m2 3c2 1 3 3 3 6"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4m8-4v4"/>', cup: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5m8-5h4c0 4-2 5-4 5m-4 3v4m-4 2h8"/>', book: '<path d="M5 4h14v16H7a2 2 0 0 1-2-2zM9 8h6"/>', leaf: '<path d="M5 19C4 9 11 4 20 4c0 10-5 16-13 14l6-6"/>', doc: '<path d="M6 3h9l4 4v14H6zM9 11h7m-7 4h7"/>', cash: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M15 13h6M5 6l11-3v3"/>', pen: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>', down: '<path d="M12 4v11m-5-4 5 5 5-5M5 20h14"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4m-6 6 6 4"/>', cap: '<path d="m2 9 10-5 10 5-10 5zM6 11v6c3 2 9 2 12 0v-6"/>', flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>', home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>', check: '<path d="M5 12l5 5 9-10"/>' };
  const ic = (n) => `<svg class="sp-ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
  const head = (title, action = '') => `<div class="sp-head"><h3>${title}</h3>${action}</div>`;
  const link = (label, fn) => `<button class="sp-link" onclick="${fn}">${label}</button>`;

  /* The portal's six views. The tab strip and the panels are driven by the
     same names, so a tab can never open a panel that is not there. */
  const TABS = [['Home', 'home', 'Home'], ['Results', 'doc', 'Results'], ['Subjects', 'book', 'Subjects'], ['Timetable', 'cal', 'Timetable'], ['Notices', 'bell', 'Notices'], ['Fees', 'cash', 'Fees']];

  /**
   * Switches the portal to one view.
   *
   * The panels carry data-view and the buttons carry data-tab, so the strip and
   * the panel it shows can never drift apart.
   */
  window.spTab = (id) => {
    const root = document.querySelector('.sp');
    if (!root) return;
    root.querySelectorAll('[data-view]').forEach((el) => { el.hidden = el.dataset.view !== id; });
    root.querySelectorAll('[role="tab"]').forEach((el) => {
      const on = el.dataset.tab === id;
      el.setAttribute('aria-selected', String(on));
      el.setAttribute('tabindex', on ? '0' : '-1');
    });
  };

  /**
   * Moves along the tab strip with the arrow keys.
   *
   * The strip is one tab list, so it behaves like one: the focused tab moves,
   * and the panel it points at opens with it.
   */
  window.spTabKey = (event) => {
    const tabs = [...document.querySelectorAll('.sp-tabs [role="tab"]')];
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
        : event.key === 'ArrowRight' ? (index + 1) % tabs.length
          : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : -1;
    if (next < 0) return;
    event.preventDefault();
    tabs[next].focus();
    spTab(tabs[next].dataset.tab);
  };

  window.GOVPortalShow = (box, stProfile, token) => {
    current = { profile: stProfile, token };
    const { student: s, school, results = [], courses = {} } = stProfile, me = stProfile.about || {}, last = results[0] || {}, subjects = courses.subjects || [];
    const view = (id, html) => `<section class="sp-view" data-view="${id}" id="spv-${id}" role="tabpanel" aria-labelledby="spt-${id}" tabindex="0" ${id === 'Home' ? '' : 'hidden'}>${html}</section>`;
    const tab = (id, icon, label) => `<button type="button" role="tab" id="spt-${id}" data-tab="${id}" aria-controls="spv-${id}" aria-selected="${id === 'Home'}" tabindex="${id === 'Home' ? '0' : '-1'}" onclick="spTab('${id}')">${ic(icon)}<span>${label}</span></button>`;
    const stat = (label, value, unit) => `<div><span>${label}</span><b>${esc(value === 0 || value ? value : '—')}<em>${unit}</em></b></div>`;
    const info = (icon, tone, label, value) => `<div class="sp-info"><i class="${tone}">${ic(icon)}</i><span>${label}</span><b>${esc(value || '—')}</b></div>`;
    const high = (icon, tone, label, key) => `<div class="sp-high"><i class="${tone}">${ic(icon)}</i><span>${label}<b>${esc(me[key] || 'Not recorded')}</b></span></div>`;
    const reports = results.map((r, i) => `<div class="sp-row"><div><b>${esc(r.term)} · ${esc(r.session)}</b><br><small>Average ${esc(r.average ?? '—')}% · Position ${esc(r.position)} of ${esc(r.size)}</small><p>${esc(r.comment || '')}</p></div><button class="sp-btn" onclick="stReport(${i})">View report</button></div>`).join('') || '<p>No published results yet.</p>';
    /* Faces are handled the way the rest of the product handles them: the
       school shows its own logo, the pupil shows their own picture or their
       initials. Nothing is borrowed from a stock library. */
    const schoolLogo = school.logo ? `<img class="sp-school-logo" src="${esc(school.logo)}" alt="">` : `<span class="sp-school-logo" aria-hidden="true">${esc((school.biz || 'S')[0].toUpperCase())}</span>`;
    const record = [['cap', 'b', 'Class', s.className], ['users', 'p', 'Class teacher', s.classTeacher], ['cal', 't', 'Term', [s.term, s.session].filter(Boolean).join(' · ')], ['user', 'g', 'Admission number', s.admissionNo], ['phone', 'o', 'Registered parent phone', s.guardianPhone]].filter((r) => r[3]);
    box.innerHTML = `<div class="sp sp-me">
      <header class="sp-top"><button class="sp-round" aria-label="Back" onclick="spBack()">←</button><div class="sp-school">${schoolLogo}<div><h2>Student profile</h2><small>${esc(school.biz)}</small></div></div><button class="sp-btn" onclick="spShare()">${ic('share')}<span>Share</span></button></header>
      <header class="sp-hero">
        <div class="sp-who"><div class="sp-photo"><span id="spAvatar">${ic('user')}</span></div>
          <div><span class="st-kicker">Student portal</span><h1>${esc(s.name)}</h1><p><span class="sp-chip on">${ic('cap')}${esc(s.className)}</span>${s.admissionNo ? `<span class="sp-chip">${ic('user')}${esc(s.admissionNo)}</span>` : ''}${school.kyc === 'Verified' ? `<span class="sp-chip on">${ic('check')}Verified school</span>` : ''}</p>
          <p class="sp-meta"><span>${ic('pin')}${esc(me.state || 'State / LGA')}</span><span>${ic('cal')}${esc(me.dob || 'Date of Birth')}</span><span>${ic('flag')}Nigeria</span></p></div></div>
        <div class="sp-actions"><button class="sp-btn f" onclick="spCV()">${ic('down')}<span>Download profile PDF</span></button><details><summary aria-label="More">•••</summary><div><button onclick="spTab('Notices')">School notices</button><button onclick="stSignOut()">Sign out</button></div></details></div>
      </header>
      <nav class="sp-tabs" role="tablist" aria-label="Portal sections" onkeydown="spTabKey(event)">${TABS.map((t) => tab(t[0], t[1], t[2])).join('')}</nav>
      ${view('Home', `<div id="stPayNote" role="status"></div>
        <div class="sp-stats">${stat('Current Average', last.average, ' / 100')}${stat('Attendance', last.attendance && last.daysOpen ? Math.round(last.attendance / last.daysOpen * 100) : '', ' %')}${stat('Subjects', subjects.length, '')}${stat('Position', last.position, ' / Class')}</div>
      <section class="sp-card">${head('About Me')}<p class="sp-bio">${esc(me.about || 'No profile note has been added by school staff.')}</p></section>
      <section class="sp-card">${head('Personal Information')}<div class="sp-two">
        ${info('user', 'b', 'Full Name', s.name)}${info('phone', 'p', 'Phone Number', me.phone)}${info('mail', 'g', 'Email Address', me.email)}${info('pin', 'o', 'Home Address', me.address)}${info('users', 'r', 'Parent / Guardian', me.guardian)}${info('cal', 't', 'Date of Birth', me.dob)}</div></section>
      <section class="sp-card">${head('My record')}<div class="sp-two">${record.map((r) => info(r[0], r[1], r[2], r[3])).join('')}</div></section>
      <section class="sp-card">${head('Academic Highlights', link('View All ›', "spTab('Results')"))}${high('cup', 'b', 'Achievements', 'achievements')}${high('book', 'p', 'Favourite Subjects', 'favourite')}${high('leaf', 'g', 'Hobbies &amp; Interests', 'hobbies')}</section>
      <section class="sp-card">${head('Photo Gallery', link('View All ›', "$('spPhotos').classList.toggle('all')"))}<p id="spPhotoNote" role="status"></p><div class="sp-gallery" id="spPhotos"></div></section>`)}
      ${view('Results', card('Results', reports) + '<div id="stReport" class="sp-scroll"></div>')}
      ${view('Subjects', card('My subjects', rows(subjects.map((n) => [esc(n), s.classTeacher || s.className]))))}
      ${view('Timetable', timetable(courses.timetable))}
      ${view('Notices', card('School notices', `<p style="white-space:pre-wrap">${esc(courses.notices || 'No notices right now.')}</p>`))}
      ${view('Fees', card('School fees', '<div id="stFees">Loading…</div>'))}
      <dialog id="spDialog"></dialog></div>`;
    setTimeout(() => photos('photos'), 0);
  };
  window.spBack = () => {
    const active = document.querySelector('.sp-view:not([hidden])')?.dataset.view;
    if (active && active !== 'Home') return spTab('Home');
    location.hash = '#site';
  };
  R.notices = () => {
    if (!(S.u && S.u.biz) || S.sess === 'teacher') return '<div class="sp"><p>Sign in as the school owner to edit notices.</p></div>';
    return `<div class="sp"><a href="#classes">‹ Classes</a><h2>School notice for students</h2>${card('Notice for all students', `<textarea id="spNotice" rows="4" style="width:100%">${esc(S.u.notices || '')}</textarea>`)}<button class="sp-btn f" onclick="spPublish()">Publish notice</button></div>`;
  };
  window.spPublish = () => {
    S.u.notices = $('spNotice').value.trim();
    save(); alertT('Published to the student portal.');
  };
  const classes = R.classes;
  if (classes) R.classes = () => '<p><a class="sp-btn" href="#notices">Edit school notice</a></p>' + classes();

  const classView = R.klass;
  if (classView) R.klass = () => {
    const html = classView();
    const c = S.classes && S.classes[S.kc];
    const roster = '<section class="pn"><div class="pn-h"><h2>Students</h2>';
    if (!c || !html.includes(roster)) return html;
    const file = c.timetable && typeof c.timetable === 'object' ? c.timetable : null;
    const current = file ? `<p>Current timetable: <a href="${esc(file.url)}" target="_blank" rel="noopener">${esc(file.name || 'Open timetable')}</a></p>` : '<p>No timetable uploaded yet.</p>';
    return html.replace(roster, `<section class="sp-timetable-edit"><h2>Class timetable</h2><p>Upload the school-approved timetable as an image or PDF. The student portal displays this file as read-only.</p>${current}<label for="classTimetableFile">Upload or replace timetable</label><input id="classTimetableFile" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onchange="govUploadTimetable(this)"></section>${roster}`);
  };
  window.govUploadTimetable = async (input) => {
    const file = input.files && input.files[0], c = S.classes && S.classes[S.kc];
    if (!file || !c) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { alertT('Choose a PDF, JPG, PNG or WEBP timetable.'); input.value = ''; return; }
    if (file.size > 10 * 1024 * 1024) { alertT('The timetable must be 10 MB or smaller.'); input.value = ''; return; }
    try {
      const uploaded = await window.GOVBackend.upload(file, { purpose: 'transcript', schoolId: S.u.schoolId, returnMeta: true });
      c.timetable = { url: uploaded.url, name: file.name.slice(0, 120), type: file.type };
      save();
      if (!await window.flushGovChanges()) throw new Error('The timetable could not be saved. Check your connection and try again.');
      alertT('Timetable uploaded and saved.');
      draw();
    } catch (e) { alertT(e.message || 'The timetable could not be uploaded.'); }
    finally { input.value = ''; }
  };

  let current;
  function timetable(text) {
    if (text && typeof text === 'object' && typeof text.url === 'string') {
      if (text.type === 'application/pdf') return card('Class timetable', `<p>${esc(text.name || 'School timetable')}</p><a class="sp-btn" href="${esc(text.url)}" target="_blank" rel="noopener">Open timetable PDF</a>`);
      if (/^image\/(jpeg|png|webp)$/.test(text.type || '')) return card('Class timetable', `<p>${esc(text.name || 'School timetable')}</p><img class="sp-timetable-image" src="${esc(text.url)}" alt="Class timetable">`);
    }
    const days = String(text || '').split('\n').filter((l) => l.trim());
    if (!days.length) return card('Class timetable', '<p>Your school has not added a timetable yet.</p>');
    return `<div class="sp-grid">${days.map((line) => { const m = line.match(/^\s*([A-Za-z]+)\s*:\s*(.*)$/); return card(m ? esc(m[1]) : 'Note', (m ? m[2] : line).split(',').map((x) => `<div class="sp-row">${esc(x.trim())}</div>`).join('')); }).join('')}</div>`;
  }
  const stApi = async (path, body = {}) => {
    const res = await fetch(`${window.GOV_CONFIG.apiBase}/public/student/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: current.token, ...body }) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || 'Request failed');
    return out;
  };
  async function photos(path, body) {
    const note = $('spPhotoNote'); if (!note) return;
    try {
      const list = (await stApi(path, body)).photos; note.textContent = '';
      const tiles = list.map((x) => `<div class="sp-tile">${x.status === 'approved' ? `<img src="${esc(x.data)}" alt="Student photo">` : 'Photo awaiting school review'}</div>`);
      while (tiles.length < 3) tiles.push('<div class="sp-tile">No photo</div>');
      $('spPhotos').innerHTML = tiles.map((t, i) => i < 3 ? t : t.replace('sp-tile', 'sp-tile sp-extra')).join('');
      const face = list.find((x) => x.status === 'approved'); if (face) $('spAvatar').innerHTML = `<img src="${esc(face.data)}" alt="Student profile photo">`;
    } catch (e) { note.textContent = e.message; }
  }
  async function review(body) {
    const el = $('spReview'); if (!el) return;
    try {
      const d = await window.GOVApi('/review', body ? { method: 'POST', body: JSON.stringify(body) } : {});
      const btn = (kind, x, action, label) => `<button class="sp-btn" data-kind="${kind}" data-id="${esc(x.id)}" data-action="${action}" onclick="spDecide(this)">${label}</button>`;
      const who = (x) => `<b>${esc(x.name)}</b> <small>${esc(x.className)}</small>`;
      el.innerHTML = card('Photos', `<div class="sp-grid">${d.photos.sort((a, b) => a.status.localeCompare(b.status) * -1).map((x) => `<figure style="margin:0"><img src="${esc(x.data)}" alt="Photo from ${esc(x.name)}" style="width:100%;border-radius:10px"><p>${who(x)}<br><small>${x.status === 'approved' ? 'Approved' : 'Waiting for review'}</small></p>${x.status === 'approved' ? '' : btn('photo', x, 'approve', 'Approve')}${btn('photo', x, 'remove', 'Remove')}</figure>`).join('') || '<p>No photos to review.</p>'}</div>`)
        + card('About me entries', d.abouts.map((x) => `<div class="sp-row"><div>${who(x)}<p>${esc([x.about, x.hobbies, x.favourite, x.achievements, x.phone, x.email, x.address, x.guardian, x.state, x.dob].filter(Boolean).join(' · '))}</p></div>${btn('about', x, 'remove', 'Remove')}</div>`).join('') || '<p>Nothing written yet.</p>');
    } catch (e) { el.textContent = e.message; }
  }
  window.spDecide = (b) => {
    if (b.dataset.action === 'remove' && b.textContent !== 'Tap again to remove') { b.textContent = 'Tap again to remove'; return; }
    review({ kind: b.dataset.kind, id: b.dataset.id, action: b.dataset.action });
  };
  R.review = () => { setTimeout(() => review(), 0); return '<div class="sp"><h2>Student content review</h2><div class="sp" id="spReview">Loading…</div></div>'; };
  for (const name of ['classes', 'tdash']) { const view = R[name]; if (view) R[name] = () => '<p><a class="sp-btn" href="#review">Review student content</a></p>' + view(); }
  const cvLines = () => {
    const { student: s, school, about = {}, results = [] } = current.profile;
    return [['Name', s.name], ['School', school.biz], ['Class', s.className], ['About me', about.about], ['Hobbies and interests', about.hobbies], ['Favourite subjects', about.favourite]].filter((x) => x[1]).concat(results.map((r) => [`${r.term} ${r.session}`, `${r.className}, average ${r.average ?? '—'}%`]));
  };
  window.spCV = async () => {
    if (!window.govExport) return alertT('PDF export is not available in this browser. Please try again on a current browser.');
    const p = current.profile, s = p.student, me = p.about || {};
    const lines = [
      ['Full name', s.name], ['School', p.school.biz], ['Class', s.className], ['Class teacher', s.classTeacher],
      ['Admission number', s.admissionNo], ['Date of birth', me.dob], ['Age', s.age], ['Sex', s.sex],
      ['Registered parent phone', s.guardianPhone], ['State / LGA', me.state], ['Home address', me.address],
      ['Parent / guardian', me.guardian], ['Email', me.email], ['Phone', me.phone], ['About', me.about],
      ['Subjects', (p.courses.subjects || []).join(', ')],
    ].filter(([, value]) => value);
    const node = document.createElement('div');
    node.style.cssText = 'position:fixed;left:-10000px;top:0;width:680px;padding:32px;background:#fff;color:#14201a;font:14px/1.5 Arial,sans-serif';
    node.innerHTML = `<h1 style="font-size:25px;margin:0 0 4px">${esc(s.name)}</h1><p style="margin:0 0 18px">${esc(p.school.biz)} · Student profile</p><table style="width:100%;border-collapse:collapse">${lines.map(([label, value]) => `<tr><th style="width:32%;text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #d8e0db">${esc(label)}</th><td style="padding:8px;border-bottom:1px solid #d8e0db;white-space:pre-wrap">${esc(value)}</td></tr>`).join('')}</table><h2 style="margin:22px 0 8px">Published results</h2>${(p.results || []).map((r) => `<p style="border-bottom:1px solid #d8e0db;padding:8px 0;margin:0"><b>${esc(r.term)} · ${esc(r.session)}</b><br>${esc(r.className)} · Average ${esc(r.average ?? '—')}% · Position ${esc(r.position)} of ${esc(r.size)}</p>`).join('') || '<p>No published results.</p>'}`;
    document.body.appendChild(node);
    try { await window.govExport(node, 'student-profile', 'pdf'); }
    catch (e) { alertT(e.message || 'The profile PDF could not be created.'); }
    finally { node.remove(); }
  };
  window.spShare = async () => {
    const text = cvLines().slice(0, 6).map(([k, v]) => `${k}: ${v}`).join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Student profile', text });
      else { await navigator.clipboard.writeText(text); alertT('Profile copied. Paste it where you want to share it.'); }
    } catch (e) { if (e.name !== 'AbortError') alertT('Sharing is not available on this device.'); }
  };

  window.spSeoRebuild = async (btn) => { btn.disabled = true; btn.textContent = 'Rebuilding...'; try { const r = await window.GOVPost('/platform/seo/rebuild', {}); alert(`SEO rebuilt. Schools scanned: ${r.schools}. Eligible pages in sitemap: ${r.eligible}.`); } catch (e) { alert(e.message); } btn.disabled = false; btn.textContent = 'Rebuild SEO files'; };
  let data;
  window.spSearch = (q) => {
    const list = data.schools.filter((x) => `${x.school} ${x.id}`.toLowerCase().includes(q.toLowerCase()));
    $('spRows').innerHTML = list.map((x) => `<tr><td>${esc(x.school || x.id)}</td><td>${x.students}</td><td>${x.staff}</td><td>${x.classes}</td><td>${esc(x.status)}</td><td>${esc(String(x.updatedAt || '').slice(0, 10))}</td></tr>`).join('') || '<tr><td colspan="6">No schools found.</td></tr>';
  };
  async function load() {
    const el = $('spAdmin'); if (!el) return;
    try {
      data = await window.GOVApi('/platform/overview'); const t = data.totals;
      el.innerHTML = `<div class="sp-grid">${stat('Schools registered', t.schools)}${stat('Total users', t.users)}${stat('Students', t.students)}${stat('Staff', t.staff)}${stat('Classes', t.classes)}${stat('Verified schools', t.verified)}${stat('Awaiting verification', t.pending)}${stat('Parent contacts', t.parents)}${stat('Published classes', t.publishedClasses)}${stat('CBT tests', t.cbtTests)}${stat('Page views, 30 days', t.views30)}</div>
        <section class="sp-card"><h3>SEO files</h3><p><small>Regenerates sitemap.xml, robots.txt and every eligible school page.</small></p><button type="button" onclick="spSeoRebuild(this)">Rebuild SEO files</button></section><section class="sp-card"><h3>Recent activity</h3><div id="spLog">Loading…</div></section>
        <section class="sp-card"><h3>Schools</h3><input type="search" aria-label="Search schools" placeholder="Search schools" oninput="spSearch(this.value)"><div class="sp-scroll"><table><thead><tr><th>School</th><th>Students</th><th>Staff</th><th>Classes</th><th>Status</th><th>Updated</th></tr></thead><tbody id="spRows"></tbody></table></div></section>
        <small>Total users counts school owners, staff and students.</small>`;
      spSearch('');
      const { entries } = await window.GOVApi('/platform/audit');
      $('spLog').innerHTML = entries.slice(0, 15).map((x) => `<div class="sp-row"><span>${esc(x.action || x.what || x.type)}</span><small>${esc(String(x.at || '').slice(0, 16).replace('T', ' '))}</small></div>`).join('') || '<p>No activity recorded yet.</p>';
    } catch (e) { el.textContent = e.message; }
  }
  const base = R.platform;
  R.platform = () => {
    if (!S.isOwner) return base();
    setTimeout(load, 0);
    return `<div class="sp"><h2>GOV platform admin</h2><p><small>App owner only. School admin is separate.</small></p><div class="sp" id="spAdmin">Loading platform figures…</div></div>${base()}`;
  };
})();
