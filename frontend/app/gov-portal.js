/* Redesigned student portal and platform console. Loads after the other GOV scripts. */
(() => {
  const card = (title, body) => `<section class="sp-card"><h3>${title}</h3>${body}</section>`;
  const stat = (label, value) => `<div class="sp-card"><small>${label}</small><b>${esc(value === 0 || value ? value : '—')}</b></div>`;
  const rows = (list) => list.map(([k, v]) => `<div class="sp-row"><small>${k}</small><span>${esc(v || 'Not recorded')}</span></div>`).join('');

  window.spTab = (id) => document.querySelectorAll('.sp [data-tab]').forEach((el) => {
    if (el.role === 'tab') {
      const selected = el.dataset.tab === id;
      el.setAttribute('aria-selected', String(selected));
      el.tabIndex = selected ? 0 : -1;
    }
    else el.hidden = el.dataset.tab !== id;
  });
  window.spTabKey = (event) => {
    const tabs = [...document.querySelectorAll('.sp-nav [role="tab"]')];
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length : -1;
    if (next < 0) return;
    event.preventDefault();
    tabs[next].focus();
    spTab(tabs[next].dataset.tab);
  };

  const P = { user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-6 12-6 12 0M16 5a3 3 0 0 1 0 6m2 3c2 1 3 3 3 6"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', cal: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4m8-4v4"/>', cup: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 4 2 5 4 5m8-5h4c0 4-2 5-4 5m-4 3v4m-4 2h8"/>', book: '<path d="M5 4h14v16H7a2 2 0 0 1-2-2zM9 8h6"/>', leaf: '<path d="M5 19C4 9 11 4 20 4c0 10-5 16-13 14l6-6"/>', doc: '<path d="M6 3h9l4 4v14H6zM9 11h7m-7 4h7"/>', cash: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M15 13h6M5 6l11-3v3"/>', pen: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>', down: '<path d="M12 4v11m-5-4 5 5 5-5M5 20h14"/>', share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4m-6 6 6 4"/>', logout: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>', cap: '<path d="m2 9 10-5 10 5-10 5zM6 11v6c3 2 9 2 12 0v-6"/>', flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>', home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', bell: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>' };
  const ic = (n) => `<svg class="sp-ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
  const head = (title, action) => `<div class="sp-head"><h3>${title}</h3>${action}</div>`;
  const link = (label, fn) => `<button class="sp-link" onclick="${fn}">${label}</button>`;

  window.GOVPortalShow = (box, stProfile, token) => {
    current = { profile: stProfile, token };
    const { student: s, school, results = [], courses = {} } = stProfile, me = stProfile.about || {}, last = results[0] || {}, subjects = courses.subjects || [];
    const view = (id, html) => `<section class="sp-view" id="sp-view-${id.toLowerCase()}" data-tab="${id}" role="tabpanel" aria-labelledby="sp-tab-${id.toLowerCase()}" ${id === 'Home' ? '' : 'hidden'}>${html}</section>`;
    const stat = (label, value) => `<div class="sp-stat"><span>${label}</span><b>${esc(value === 0 || value ? value : '—')}</b></div>`;
    const info = (icon, tone, label, value) => `<div class="sp-info"><i class="${tone}">${ic(icon)}</i><span>${label}</span><b>${esc(value || '—')}</b></div>`;
    const high = (icon, tone, label, key) => `<div class="sp-high"><i class="${tone}">${ic(icon)}</i><span>${label}<b>${esc(me[key] || 'Add a highlight to your profile')}</b></span><button type="button" onclick="spEdit('${key}')">${me[key] ? 'Edit' : 'Add'}</button></div>`;
    const reports = results.map((r, i) => `<article class="sp-result"><div class="sp-result-mark">${ic('doc')}</div><div class="sp-result-info"><b>${esc(r.term)} · ${esc(r.session)}</b><span>${esc(r.className || s.className)} · ${r.average == null ? 'Average pending' : `${esc(r.average)}% average`}</span><small>Position ${esc(r.position)} of ${esc(r.size)}${r.promoted ? ` · Promoted to ${esc(r.promoted)}` : ''}</small>${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</div><button class="sp-btn" type="button" onclick="stReport(${i})">Open report <span aria-hidden="true">→</span></button></article>`).join('') || '<div class="sp-empty"><span class="sp-empty-icon">↗</span><b>Your first report will appear here</b><p>Published results from your school will show up in this space.</p></div>';
    const tabs = [['Home', 'home'], ['Results', 'doc'], ['Subjects', 'book'], ['Timetable', 'cal'], ['Notices', 'bell'], ['Fees', 'cash'], ['Profile', 'user']];
    const nav = `<nav class="sp-nav" role="tablist" aria-label="Student portal pages" onkeydown="spTabKey(event)">${tabs.map(([name, icon], i) => `<button type="button" role="tab" id="sp-tab-${name.toLowerCase()}" data-tab="${name}" aria-controls="sp-view-${name.toLowerCase()}" aria-selected="${i === 0}" tabindex="${i === 0 ? '0' : '-1'}" onclick="spTab('${name}')">${ic(icon)}<span>${name}</span><span class="sp-nav-arrow" aria-hidden="true">›</span></button>`).join('')}<div class="sp-nav-footer"><span class="sp-lock">${ic('user')}</span><span><b>Private student space</b><small>Your details stay protected.</small></span></div></nav>`;
    const latest = last ? `<div class="sp-latest-row"><span class="sp-latest-icon">${ic('doc')}</span><div><small>Most recent report</small><b>${esc(last.term)} · ${esc(last.session)}</b><span>${esc(last.className || s.className)}</span></div><button class="sp-btn" type="button" onclick="spTab('Results')">View all</button></div><div class="sp-latest-stats"><div><span>Average</span><b>${last.average == null ? '—' : `${esc(last.average)}%`}</b></div><div><span>Position</span><b>${last.position ? `${esc(last.position)}<small> / ${esc(last.size)}</small>` : '—'}</b></div><div><span>Attendance</span><b>${last.attendance != null && last.daysOpen ? `${Math.round(last.attendance / last.daysOpen * 100)}%` : '—'}</b></div></div>` : '<div class="sp-empty"><b>Results are on their way</b><p>Signed and published term reports will appear here.</p></div>';
    const shortSubjects = subjects.slice(0, 4).map((name) => `<span class="sp-subject-chip">${ic('book')}${esc(name)}</span>`).join('') || '<p class="sp-muted">Your school has not added a subject list yet.</p>';
    const attendance = last.attendance != null && last.daysOpen ? Math.round(last.attendance / last.daysOpen * 100) : null;
    box.innerHTML = `<div class="sp sp-me">
      <header class="sp-top"><button class="sp-round" type="button" aria-label="Back to school website" onclick="spBack()">←</button><div><span class="sp-top-kicker">STUDENT PORTAL</span><h2>${esc(school.biz)}</h2><small>Learning, progress and school updates</small></div><div class="sp-top-actions"><button class="sp-btn sp-share" type="button" aria-label="Share student profile" onclick="spShare()">${ic('share')}<span>Share</span></button><button class="sp-btn sp-logout" type="button" aria-label="Sign out" onclick="stSignOut()">${ic('logout')}<span>Sign out</span></button></div></header>
      ${nav}
      ${view('Home', `<div id="stPayNote" role="status"></div>
        <section class="sp-hero">
          <div class="sp-hero-copy"><span class="sp-eyebrow">YOUR LEARNING SPACE <span class="sp-safe">${ic('user')} Secure portal</span></span><h1>Welcome back,<br><em>${esc((s.name || 'Student').trim().split(/\s+/)[0])}.</em></h1><p>Your school life, progress and important updates — all together.</p><div class="sp-hero-tags"><span>${ic('cap')}${esc(s.className)}</span>${s.admissionNo ? `<span>${ic('doc')} ${esc(s.admissionNo)}</span>` : ''}</div></div>
          <div class="sp-hero-profile"><div class="sp-photo"><span id="spAvatar">${esc((s.name || '?').trim().charAt(0).toUpperCase())}</span><label aria-label="Update profile photo">${ic('pen')}<input type="file" accept="image/*" hidden onchange="spAddPhoto(this)"></label></div><div><span class="sp-hero-student-label">STUDENT</span><b>${esc(s.name)}</b><span>${esc(s.className)}${s.classTeacher ? ` · ${esc(s.classTeacher)}` : ''}</span></div></div>
          <span class="sp-orbit sp-orbit-one" aria-hidden="true"></span><span class="sp-orbit sp-orbit-two" aria-hidden="true"></span>
        </section>
        <section class="sp-stats" aria-label="Academic summary">${stat('Latest average', last.average == null ? '—' : `${last.average}%`)}${stat('Class position', last.position ? `${last.position} / ${last.size}` : '—')}${stat('Attendance', attendance == null ? '—' : `${attendance}%`)}${stat('Subjects', subjects.length)}</section>
        <div class="sp-home-grid"><section class="sp-card sp-latest">${head('Your progress', link(ic('doc') + ' All results', "spTab('Results')"))}${latest}</section>
        <section class="sp-card sp-study"><div class="sp-card-heading"><span class="sp-feature-icon">${ic('book')}</span><div><span class="sp-card-kicker">IN THE CLASSROOM</span><h3>My subjects</h3></div><button class="sp-link" type="button" onclick="spTab('Subjects')">Explore ›</button></div><div class="sp-subjects">${shortSubjects}</div><p class="sp-study-note">${esc(courses.className || s.className)}${courses.term ? ` · ${esc(courses.term)}` : ''}${courses.session ? ` · ${esc(courses.session)}` : ''}</p></section>
        <section class="sp-card sp-notice-preview"><div class="sp-card-heading"><span class="sp-feature-icon gold">${ic('bell')}</span><div><span class="sp-card-kicker">FROM YOUR SCHOOL</span><h3>Latest notice</h3></div><button class="sp-link" type="button" onclick="spTab('Notices')">All notices ›</button></div><p>${esc(courses.notices || 'No new notices from your school.')}</p></section></div>
        `)}
      ${view('Results', `<div class="sp-page-heading"><span class="sp-card-kicker">ACADEMIC RECORD</span><h1>Results & reports</h1><p>Your published term reports, signed and shared by your school.</p></div><section class="sp-card sp-report-list">${reports}<div id="stReport" class="sp-scroll"></div></section>`)}
      ${view('Subjects', `<div class="sp-page-heading"><span class="sp-card-kicker">LEARNING</span><h1>My subjects</h1><p>What you are learning this term.</p></div><section class="sp-card"><div class="sp-term-line">${ic('cal')}<span>${esc(courses.className || s.className)}${courses.term ? ` · ${esc(courses.term)}` : ''}${courses.session ? ` · ${esc(courses.session)}` : ''}</span></div>${subjects.length ? `<div class="sp-subject-grid">${subjects.map((name, i) => `<div class="sp-subject"><span class="sp-subject-number">${String(i + 1).padStart(2, '0')}</span><span>${esc(name)}</span>${ic('book')}</div>`).join('')}</div>` : '<div class="sp-empty"><b>No subjects listed yet</b><p>Your school will add your learning subjects here.</p></div>'}</section>`)}
      ${view('Timetable', `<div class="sp-page-heading"><span class="sp-card-kicker">PLAN YOUR DAY</span><h1>Class timetable</h1><p>Your weekly class schedule.</p></div>${timetable(courses.timetable)}`)}
      ${view('Notices', `<div class="sp-page-heading"><span class="sp-card-kicker">SCHOOL UPDATES</span><h1>Notices</h1><p>Important information shared by your school.</p></div><section class="sp-card sp-notice-full"><span class="sp-feature-icon gold">${ic('bell')}</span><div><span class="sp-card-kicker">SCHOOL ANNOUNCEMENT</span><p>${esc(courses.notices || 'There are no new notices right now. Check back here for updates from your school.')}</p></div></section>`)}
      ${view('Fees', `<div class="sp-page-heading"><span class="sp-card-kicker">SCHOOL ACCOUNT</span><h1>Fees & payments</h1><p>Review your fee statements and payment history.</p></div><section class="sp-card sp-fees"><div id="stFees"><div class="st-loading"><span class="st-spinner" aria-hidden="true"></span><span>Loading fee statement…</span></div></div></section>`)}
      ${view('Profile', `<div class="sp-page-heading"><span class="sp-card-kicker">YOUR INFORMATION</span><h1>My profile</h1><p>Manage the details and personal highlights shared with your school.</p></div><div class="sp-profile-grid">
        <section class="sp-card">${head('About me', link(ic('pen') + ' Edit', "spEdit('about')"))}<p class="sp-bio">${esc(me.about || '')}</p><button class="sp-quote" type="button" onclick="spEdit('about')">${me.about ? 'Update your introduction' : 'Add a short introduction about your interests and goals'}</button></section>
        <section class="sp-card">${head('Personal information', link(ic('pen') + ' Edit', "spEdit('phone,email,address,guardian,state,dob')"))}<div class="sp-two">${info('user', 'b', 'Full name', s.name)}${info('phone', 'p', 'Phone number', me.phone)}${info('mail', 'g', 'Email address', me.email)}${info('pin', 'o', 'Home address', me.address)}${info('users', 'r', 'Parent / guardian', me.guardian)}${info('cal', 't', 'Date of birth', me.dob)}</div></section>
        <section class="sp-card">${head('Personal highlights', '')}${high('cup', 'b', 'Achievements', 'achievements')}${high('book', 'p', 'Favourite subjects', 'favourite')}${high('leaf', 'g', 'Hobbies &amp; interests', 'hobbies')}</section>
        <section class="sp-card">${head('My photo gallery', link('Show all ›', "$('spPhotos').classList.toggle('all')"))}<p id="spPhotoNote" class="sp-muted" role="status"></p><div class="sp-gallery" id="spPhotos"></div></section>
        <section class="sp-card sp-profile-actions"><div><span class="sp-card-kicker">TAKE IT WITH YOU</span><h3>Download your student CV</h3><p class="sp-muted">Create a simple copy of your profile and academic highlights.</p></div><button class="sp-btn" type="button" onclick="spCV()">${ic('down')} Download CV</button></section>
        </div>`)}
      <dialog id="spDialog"></dialog></div>`;
    setTimeout(() => photos('photos'), 0);
  };
  window.spBack = () => {
    const active = document.querySelector('.sp-view:not([hidden])')?.dataset.tab;
    if (active && active !== 'Home') return spTab('Home');
    location.hash = '#site';
  };
  const NAMES = { about: 'About me', phone: 'Phone number', email: 'Email address', address: 'Home address', guardian: 'Parent / guardian name', state: 'State / LGA', dob: 'Date of birth', achievements: 'Achievements', favourite: 'Favourite subjects', hobbies: 'Hobbies and interests' };
  window.spEdit = (keys) => {
    const me = current.profile.about || {}, d = $('spDialog');
    d.innerHTML = keys.split(',').map((k) => `<label>${NAMES[k]}${k === 'about' ? `<textarea data-k="${k}" rows="4" maxlength="500">${esc(me[k] || '')}</textarea>` : `<input data-k="${k}" type="${k === 'dob' ? 'date' : 'text'}" maxlength="200" value="${esc(me[k] || '')}">`}</label>`).join('') + '<p><small>Your school staff can see this.</small></p><p id="spSaved" role="status"></p><button class="sp-btn" onclick="spSaveAbout()">Save</button> <button class="sp-btn" onclick="$(\'spDialog\').close()">Cancel</button>';
    d.showModal();
  };

  R.notices = () => {
    if (!(S.u && S.u.biz) || S.sess === 'teacher') return '<div class="sp"><p>Sign in as the school owner to edit notices.</p></div>';
    return `<div class="sp"><a href="#classes">‹ Classes</a><h2>Notices and timetables</h2>${card('Notice for all students', `<textarea id="spNotice" rows="4" style="width:100%">${esc(S.u.notices || '')}</textarea>`)}${(S.classes || []).map((c, i) => card(esc(c.n) + ' timetable', `<textarea id="spTt${i}" rows="6" style="width:100%" placeholder="Monday: 8:00 Mathematics, 9:00 English">${esc(c.timetable || '')}</textarea>`)).join('')}<button class="sp-btn" onclick="spPublish()">Publish to student portal</button></div>`;
  };
  window.spPublish = () => {
    S.u.notices = $('spNotice').value.trim();
    S.classes.forEach((c, i) => { c.timetable = $('spTt' + i).value.trim(); });
    save(); alertT('Published to the student portal.');
  };
  const classes = R.classes;
  if (classes) R.classes = () => '<p><a class="sp-btn" href="#notices">Edit notices and timetables</a></p>' + classes();

  let current;
  function timetable(text) {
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
      const tiles = list.map((x) => `<div class="sp-tile">${x.status === 'approved' ? `<img src="${esc(x.data)}" alt="My photo">` : 'Waiting for review'}<button aria-label="Remove photo" onclick="spRemovePhoto('${esc(x.id)}')">×</button></div>`);
      const add = (label) => `<label class="sp-tile">${label}<input type="file" accept="image/*" hidden onchange="spAddPhoto(this)"></label>`;
      while (tiles.length < 3) tiles.push(add('Add Photo'));
      $('spPhotos').innerHTML = tiles.map((t, i) => i < 3 ? t : t.replace('sp-tile', 'sp-tile sp-extra')).join('') + (list.length < 6 ? add('+<br>Add More') : '');
      const face = list.find((x) => x.status === 'approved'); if (face) $('spAvatar').innerHTML = `<img src="${esc(face.data)}" alt="Student profile photo">`;
    } catch (e) { note.textContent = e.message; }
  }
  window.spRemovePhoto = (id) => photos('photo-remove', { id });
  window.spAddPhoto = async (input) => {
    const file = input.files[0]; if (!file) return;
    try {
      const img = await createImageBitmap(file), scale = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      await photos('photo', { data: c.toDataURL('image/jpeg', 0.7) });
    } catch { $('spPhotoNote').textContent = 'That file could not be read as a photo.'; }
    input.value = '';
  };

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
  for (const name of ['classes', 'tdash']) { const view = R[name]; if (view) R[name] = () => '<p><a class="sp-btn" href="#review">Review student photos and profiles</a></p>' + view(); }

  window.spSaveAbout = async () => {
    const body = { ...(current.profile.about || {}) };
    const activeTab = document.querySelector('.sp-view:not([hidden])')?.dataset.tab || 'Home';
    $('spDialog').querySelectorAll('[data-k]').forEach((el) => { body[el.dataset.k] = el.value; });
    try {
      current.profile.about = (await stApi('about', body)).about;
      window.GOVPortalShow($('stBox'), current.profile, current.token);
      spTab(activeTab);
      setTimeout(() => window.stFees && stFees(), 0);
    } catch (e) { $('spSaved').textContent = e.message; }
  };
  const cvLines = () => {
    const { student: s, school, about = {}, results = [] } = current.profile;
    return [['Name', s.name], ['School', school.biz], ['Class', s.className], ['About me', about.about], ['Hobbies and interests', about.hobbies], ['Favourite subjects', about.favourite]].filter((x) => x[1]).concat(results.map((r) => [`${r.term} ${r.session}`, `${r.className}, average ${r.average ?? '—'}%`]));
  };
  window.spCV = () => {
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>CV</title><body style="font:16px/1.5 sans-serif;max-width:700px;margin:32px auto;padding:0 16px"><h1>${esc(current.profile.student.name)}</h1>${cvLines().slice(1).map(([k, v]) => `<h3>${esc(k)}</h3><p style="white-space:pre-wrap">${esc(v)}</p>`).join('')}</body>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = 'student-cv.html'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  window.spShare = async () => {
    const text = cvLines().slice(0, 6).map(([k, v]) => `${k}: ${v}`).join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Student profile', text });
      else { await navigator.clipboard.writeText(text); alertT('Profile copied. Paste it where you want to share it.'); }
    } catch (e) { if (e.name !== 'AbortError') alertT('Sharing is not available on this device.'); }
  };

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
        <section class="sp-card"><h3>Recent activity</h3><div id="spLog">Loading…</div></section>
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
