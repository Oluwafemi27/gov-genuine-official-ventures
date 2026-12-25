/* GOV interface layer (v7). Loaded after gov-features.js.
   - Adds shared components (page heading, result rail, avatars, empty states, toasts, live status).
   - Re-composes the main owner, teacher and public pages. Every action still calls the original handlers.
   - Enhances every other page after it is drawn: page heading, panels, stepper, counters.
   Nothing here touches the app header, side drawer, bottom tabs or legal footer. */
(() => {
  'use strict';
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const g = (id) => document.getElementById(id);

  /* ---------- extra icons (same 24px stroke style as the base set) ---------- */
  Object.assign(IC, {
    plus: 'M12 5v14M5 12h14', arrow: 'M5 12h14M13 6l6 6-6 6', back: 'M15 6l-6 6 6 6', fwd: 'M9 6l6 6-6 6',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
    pen: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6'
  });

  /* ---------- helpers ---------- */
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const hue = (n) => { let h = 0; for (const c of String(n || '?')) h = (h * 31 + c.charCodeAt(0)) % 70; return 135 + h; };
  const avt = (n, pic, cls = '') => `<span class="avt ${cls}" style="--h:${hue(n)}" aria-hidden="true">${pic ? `<img src="${esc(pic)}" alt="">` : esc(initials(n))}</span>`;
  const STAGES = ['Scoring', 'Submitted', 'Signed', 'Published'];
  const stageOf = (c) => (c.pub ? 3 : c.st === 'Approved' ? 2 : c.st === 'Submitted' ? 1 : 0);
  const rail = (i, cls = '') => `<div class="rail ${cls}" role="img" aria-label="${STAGES[i]}, step ${i + 1} of 4">${STAGES.map((s, k) => `<span class="rs ${k <= i ? 'on' : ''} ${k === i ? 'now' : ''} ${k === 3 && i === 3 ? 'done' : ''}">${s}</span>`).join('')}</div>`;
  const pct = (c) => { const tot = c.stu.length * c.subs.length; return tot ? Math.round(c.stu.reduce((a, _, k) => a + done(c, k), 0) / tot * 100) : 0; };
  const bucket = (c) => (c.pub ? 'pub' : c.st === 'Submitted' || c.st === 'Approved' ? 'review' : 'draft');
  const crumb = (href, text) => `<a class="crumb" href="${href}">${I('back', 14)}${text}</a>`;
  const liveChip = () => '<span class="live" data-live data-s="ok"><i></i><span>Live</span> <b data-ago>just now</b></span>';
  const LIVE = new Set(['dashboard', 'classes', 'team', 'alerts', 'klass', 'tdash', 'tnotifs', 'admin']);
  const PH = (title, o = {}) => `<header class="ph2"><div>${o.crumb || ''}<h1>${title}</h1>${o.sub ? `<p class="sub">${o.sub}</p>` : ''}</div><div class="acts">${o.live ? liveChip() : ''}${o.acts || ''}</div></header>`;
  const empty = (icon, title, text, btn = '') => `<div class="empty"><span class="ei">${I(icon, 22)}</span><b>${title}</b><p>${text}</p>${btn}</div>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  window.govFocus = (id) => { const e = g(id); if (!e) return; e.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'center' }); setTimeout(() => e.focus({ preventScroll: true }), reduce() ? 0 : 350); };
  window.govClsFilter = (btn, f) => {
    const wrap = btn.closest('.pn') || document; const list = wrap.querySelector('.cls'); if (!list) return;
    list.dataset.f = f; wrap.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b === btn));
    list.classList.toggle('empty-f', !list.querySelector(`.cl${f === 'all' ? '' : `[data-st="${f}"]`},.rr${f === 'all' ? '' : `[data-st="${f}"]`}`));
    placeInd(btn.parentElement);
  };
  function placeInd(tabs) { const on = tabs && tabs.querySelector('button.on'), ind = tabs && tabs.querySelector('.ind'); if (!on || !ind) return; ind.style.width = on.offsetWidth + 'px'; ind.style.transform = `translateX(${on.offsetLeft}px)`; }

  /* ---------- illustrations (original flat artwork, inline SVG, no network) ---------- */
  const INK = '#0F3D2E', GRN = '#0E5A3C', LEAF = '#22A06B', MINT = '#E3F0E8', PAPER = '#FBF7EA', BRASS = '#C79A2B', LINE = '#D5E2D9';
  const kid = (x, y, shirt, skin, bag) => `<g transform="translate(${x} ${y})"><path d="M-4 -5v11M4 -5v11" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><rect x="-7.5" y="-28" width="15" height="24" rx="5.5" fill="${shirt}"/>${bag ? `<rect x="${bag > 0 ? 6 : -12}" y="-25" width="6" height="14" rx="2.5" fill="${INK}"/>` : ''}<circle cy="-36" r="7.5" fill="${skin}"/><path d="M-7.5 -38a7.5 7 0 0 1 15 0c-3-3-11-3-15 0z" fill="${INK}"/></g>`;
  const qrCells = (x, y, s) => { const p = ['11101', '10011', '11110', '01011', '10101']; return p.map((r, j) => [...r].map((c, i) => (c === '1' ? `<rect x="${x + i * s}" y="${y + j * s}" width="${s - 1}" height="${s - 1}" rx="1" fill="${INK}"/>` : '')).join('')).join(''); };
  const ART = {
    school: () => `<svg viewBox="0 0 480 340" role="img" aria-label="A school building with pupils arriving"><rect width="480" height="340" fill="${MINT}"/><circle cx="398" cy="66" r="52" fill="${BRASS}" opacity=".16"/><circle cx="398" cy="66" r="32" fill="${BRASS}"/><g fill="#fff" opacity=".95"><rect x="36" y="58" width="88" height="18" rx="9"/><rect x="58" y="45" width="52" height="18" rx="9"/><rect x="266" y="36" width="72" height="14" rx="7"/></g><path d="M0 236Q92 190 192 226T384 214T480 232V340H0z" fill="#BFDCCB"/><path d="M0 262Q122 226 242 256T480 250V340H0z" fill="#8FC5A6"/><g stroke="${INK}" stroke-width="3" stroke-linejoin="round"><rect x="108" y="172" width="264" height="112" fill="${PAPER}"/><rect x="206" y="110" width="68" height="174" fill="${PAPER}"/><path d="M196 110L240 72l44 38z" fill="${GRN}"/><rect x="102" y="160" width="276" height="14" fill="${GRN}"/><circle cx="240" cy="138" r="15" fill="#fff"/><path d="M240 128v10l7 4" fill="none" stroke-linecap="round"/><path d="M240 72V46" fill="none"/></g><path d="M240 46h28l-6 8 6 8h-28z" fill="${BRASS}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><g fill="#9ACDB3" stroke="${INK}" stroke-width="3"><rect x="124" y="192" width="30" height="42"/><rect x="164" y="192" width="30" height="42"/><rect x="286" y="192" width="30" height="42"/><rect x="326" y="192" width="30" height="42"/><rect x="228" y="166" width="24" height="0"/></g><g stroke="${INK}" stroke-width="2" opacity=".5"><path d="M139 192v42M179 192v42M301 192v42M341 192v42M124 213h30M164 213h30M286 213h30M326 213h30"/></g><path d="M222 284v-46a18 18 0 0 1 36 0v46z" fill="${GRN}" stroke="${INK}" stroke-width="3"/><path d="M240 238v46" stroke="${INK}" stroke-width="2.5"/><rect x="210" y="284" width="60" height="8" fill="${LINE}" stroke="${INK}" stroke-width="2.5"/><rect x="202" y="292" width="76" height="8" fill="${LINE}" stroke="${INK}" stroke-width="2.5"/><rect y="300" width="480" height="40" fill="#5FA37F"/><path d="M200 300h80l34 40H166z" fill="#F2E6BE"/><g><rect x="57" y="252" width="7" height="50" fill="#6B4A2B"/><circle cx="60" cy="236" r="30" fill="#1F7A52"/><circle cx="47" cy="248" r="19" fill="#2A8F61"/><rect x="417" y="258" width="7" height="44" fill="#6B4A2B"/><circle cx="420" cy="242" r="27" fill="#1F7A52"/><circle cx="432" cy="252" r="17" fill="#2A8F61"/></g>${kid(150, 326, BRASS, '#7A4B2A', 1)}${kid(172, 332, '#fff', '#A06A44', -1)}${kid(322, 326, INK, '#5B3720', 1)}${kid(346, 334, LEAF, '#8A5A36', -1)}</svg>`,
    owner: () => `<svg viewBox="0 0 240 150" role="img" aria-label="A report signed and sealed by the school owner"><rect width="240" height="150" fill="${MINT}"/><circle cx="42" cy="34" r="22" fill="#fff" opacity=".6"/><rect x="70" y="18" width="104" height="120" rx="6" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/><rect x="82" y="30" width="30" height="8" rx="3" fill="${GRN}"/><rect x="82" y="46" width="80" height="4" rx="2" fill="${LINE}"/><rect x="82" y="56" width="62" height="4" rx="2" fill="${LINE}"/><g fill="${LINE}"><rect x="82" y="70" width="80" height="6" rx="2"/><rect x="82" y="80" width="80" height="6" rx="2"/><rect x="82" y="90" width="80" height="6" rx="2"/></g><path d="M82 116c8-14 12 6 20-4s8 8 18-2" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M82 124h46" stroke="${INK}" stroke-width="1.5"/><circle cx="154" cy="112" r="19" fill="${BRASS}" stroke="${INK}" stroke-width="2.5"/><circle cx="154" cy="112" r="13" fill="none" stroke="${PAPER}" stroke-width="1.8" stroke-dasharray="3 2.6"/><path d="M147 112l5 5 9-10" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><g transform="rotate(38 192 60)"><rect x="186" y="22" width="12" height="62" rx="3" fill="${GRN}" stroke="${INK}" stroke-width="2.2"/><path d="M186 84h12l-6 14z" fill="${PAPER}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/></g></svg>`,
    teacher: () => `<svg viewBox="0 0 240 150" role="img" aria-label="A teacher's gradebook with a pencil"><rect width="240" height="150" fill="${MINT}"/><circle cx="198" cy="30" r="18" fill="#fff" opacity=".6"/><path d="M28 40l92 8v78l-92-8z" fill="${PAPER}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M212 40l-92 8v78l92-8z" fill="#fff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><g stroke="${LINE}" stroke-width="3" stroke-linecap="round"><path d="M42 62l64 5M42 76l64 5M42 90l64 5M42 104l50 4"/></g><g fill="${LEAF}"><rect x="134" y="62" width="14" height="8" rx="2"/><rect x="154" y="61" width="14" height="8" rx="2"/><rect x="174" y="60" width="14" height="8" rx="2"/><rect x="134" y="78" width="14" height="8" rx="2"/><rect x="154" y="77" width="14" height="8" rx="2" fill="${BRASS}"/><rect x="174" y="76" width="14" height="8" rx="2"/><rect x="134" y="94" width="14" height="8" rx="2"/><rect x="154" y="93" width="14" height="8" rx="2"/></g><path d="M192 112l4 5 9-11" fill="none" stroke="${GRN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><g transform="rotate(-32 70 118)"><rect x="40" y="112" width="86" height="10" rx="2" fill="${BRASS}" stroke="${INK}" stroke-width="2.2"/><path d="M40 112l-14 5 14 5z" fill="${PAPER}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><rect x="118" y="112" width="12" height="10" rx="2" fill="#B4452F" stroke="${INK}" stroke-width="2.2"/></g></svg>`,
    parent: () => `<svg viewBox="0 0 240 150" role="img" aria-label="A parent checking a published result on a phone"><rect width="240" height="150" fill="${MINT}"/><rect x="28" y="52" width="56" height="56" rx="8" fill="#fff" stroke="${INK}" stroke-width="2.5"/>${qrCells(38, 62, 7.2)}<rect x="94" y="10" width="62" height="132" rx="11" fill="${INK}"/><rect x="99" y="20" width="52" height="112" rx="6" fill="${PAPER}"/><rect x="110" y="14" width="30" height="3.5" rx="2" fill="#3C6A58"/><rect x="105" y="28" width="22" height="6" rx="2" fill="${GRN}"/><g fill="${LINE}"><rect x="105" y="42" width="40" height="4" rx="2"/><rect x="105" y="52" width="32" height="4" rx="2"/></g><g fill="${LINE}"><rect x="105" y="66" width="40" height="7" rx="2"/><rect x="105" y="77" width="40" height="7" rx="2"/><rect x="105" y="88" width="40" height="7" rx="2"/></g><circle cx="125" cy="116" r="11" fill="${LEAF}"/><path d="M119.5 116l4 4 7-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="188" cy="52" r="17" fill="${BRASS}" stroke="${INK}" stroke-width="2.5"/><circle cx="188" cy="52" r="11" fill="none" stroke="${PAPER}" stroke-width="1.6" stroke-dasharray="3 2.4"/><path d="M164 100h44M164 112h30" stroke="${LINE}" stroke-width="4" stroke-linecap="round"/></svg>`,
    card: () => `<svg viewBox="0 0 320 240" role="img" aria-label="A signed term report with a QR code"><rect width="320" height="240" fill="${MINT}"/><rect x="62" y="16" width="196" height="212" rx="8" fill="${PAPER}" stroke="${INK}" stroke-width="2.5"/><rect x="62" y="16" width="196" height="38" rx="8" fill="${GRN}"/><rect x="62" y="40" width="196" height="14" fill="${GRN}"/><circle cx="86" cy="35" r="10" fill="${PAPER}"/><path d="M86 28l6 3v5c0 4-3 7-6 8-3-1-6-4-6-8v-5z" fill="${GRN}"/><rect x="104" y="29" width="70" height="6" rx="3" fill="#CFE3D8"/><rect x="104" y="39" width="46" height="4" rx="2" fill="#9ACDB3"/><g fill="${LINE}"><rect x="78" y="66" width="76" height="5" rx="2"/><rect x="78" y="76" width="54" height="5" rx="2"/></g><g><rect x="78" y="94" width="164" height="1.5" fill="${LINE}"/><rect x="78" y="112" width="164" height="1.5" fill="${LINE}"/><rect x="78" y="130" width="164" height="1.5" fill="${LINE}"/><rect x="78" y="148" width="164" height="1.5" fill="${LINE}"/></g><g fill="${LINE}"><rect x="78" y="99" width="60" height="5" rx="2"/><rect x="78" y="117" width="50" height="5" rx="2"/><rect x="78" y="135" width="66" height="5" rx="2"/></g><g fill="${LEAF}"><rect x="170" y="99" width="22" height="6" rx="3"/><rect x="170" y="117" width="34" height="6" rx="3"/><rect x="170" y="135" width="28" height="6" rx="3"/></g><g fill="${GRN}" opacity=".85"><rect x="214" y="99" width="12" height="6" rx="3"/><rect x="214" y="117" width="12" height="6" rx="3"/><rect x="214" y="135" width="12" height="6" rx="3"/></g><path d="M78 196c8-14 12 6 20-4s8 8 18-2" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M78 204h50" stroke="${INK}" stroke-width="1.5"/><rect x="198" y="168" width="48" height="48" rx="5" fill="#fff" stroke="${INK}" stroke-width="2"/>${qrCells(205, 175, 6.6)}<circle cx="170" cy="190" r="17" fill="${BRASS}" stroke="${INK}" stroke-width="2.5"/><circle cx="170" cy="190" r="11" fill="none" stroke="${PAPER}" stroke-width="1.6" stroke-dasharray="3 2.4"/><path d="M164 190l4 4 8-9" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(22 120) rotate(-8)"><rect width="38" height="46" rx="5" fill="#fff" stroke="${INK}" stroke-width="2"/><path d="M8 14h22M8 22h16M8 30h20" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/></g></svg>`
  };

  /* ---------- toasts ---------- */
  function toast(text, kind) {
    let w = g('toasts'); if (!w) { w = document.createElement('div'); w.id = 'toasts'; w.className = 'toastwrap'; w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
    const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.innerHTML = I(kind === 'warn' ? 'bell' : 'check', 18) + `<span>${esc(text)}</span>`;
    w.appendChild(t); while (w.children.length > 3) w.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, 3400);
  }
  window.govToast = toast;

  /* ---------- live status ---------- */
  let lastSync = Date.now(), syncing = false;
  const ago = () => { const s = Math.round((Date.now() - lastSync) / 1000); return s < 8 ? 'just now' : s < 60 ? s + 's ago' : Math.round(s / 60) + ' min ago'; };
  function paintLive(state) {
    document.querySelectorAll('[data-live]').forEach((el) => {
      const s = state || (!navigator.onLine ? 'off' : syncing ? 'sync' : 'ok'); el.dataset.s = s;
      el.querySelector('span').textContent = s === 'off' ? 'Offline' : s === 'sync' ? 'Syncing' : 'Live';
      const b = el.querySelector('[data-ago]'); if (b) b.textContent = s === 'off' ? 'retrying' : s === 'sync' ? '' : ago();
    });
  }
  addEventListener('gov:syncing', () => { syncing = true; paintLive(); });
  addEventListener('gov:sync', () => { syncing = false; lastSync = Date.now(); paintLive(); });
  addEventListener('gov:offline', () => { syncing = false; paintLive('off'); });
  addEventListener('online', () => paintLive()); addEventListener('offline', () => paintLive('off'));
  setInterval(() => paintLive(), 5000);

  /* ---------- counters: animate only when a number is new or has changed ---------- */
  const seen = new Map();
  function counters(route) {
    document.querySelectorAll('#app .kstrip b,#app .ring b,#app .stat b,#app .live-stats b').forEach((el) => {
      const raw = el.textContent.trim(), m = raw.match(/^(₦?)(-?[\d,]+(?:\.\d+)?)(%?)$/); if (!m) return;
      const to = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length;
      const label = el.parentElement.querySelector('span,small')?.textContent || '', key = route + '|' + label + '|' + (el.className || '');
      const from = seen.has(key) ? seen.get(key) : 0; seen.set(key, to);
      if (from === to || reduce()) return;
      const t0 = performance.now(), dur = from ? 600 : 900; if (from) el.classList.add('bump');
      const tick = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e; el.textContent = m[1] + (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-NG')) + m[3]; if (k < 1) requestAnimationFrame(tick); else el.textContent = raw; };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- new pages ---------- */
  const baseClasses = R.classes, baseHelp = R.help;
  const FT = [['shield', 'Get GOV Verified', 'GOV reviews your documents before giving your school a badge.'], ['team', 'Invite your teachers', 'Teachers join only through your invite link and work under your school.'], ['grade', 'Record results', 'Class teachers enter CA and exam scores and submit to you.'], ['fp', 'Approve and sign', 'Review each class, sign and publish.'], ['school', 'Parent portal', 'Parents verify their registered contact and select the student, class and term.'], ['check', 'QR-checkable results', 'Every signed result carries a QR anyone can verify.']];

  /* ---------- slideshow behind the signature card: the school's own photos, or three drawn scenes until it has some ---------- */
  const scene = (sky, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="${sky}"/>${body}</svg>`)}")`;
  const SCENES = [
    scene('#8FC7E8', '<circle cx="330" cy="60" r="28" fill="#FFD266"/><rect y="230" width="400" height="70" fill="#4E9A5B"/><rect x="80" y="120" width="240" height="120" fill="#F4E3C1"/><path d="M65 122 200 62l135 60z" fill="#B5523B"/><g fill="#2F6E8E"><rect x="104" y="145" width="34" height="30"/><rect x="154" y="145" width="34" height="30"/><rect x="212" y="145" width="34" height="30"/><rect x="262" y="145" width="34" height="30"/></g><rect x="178" y="190" width="44" height="50" fill="#6B4226"/>'),
    scene('#F3E6CB', '<rect x="40" y="40" width="320" height="140" rx="6" fill="#1F4D3A" stroke="#8A5A33" stroke-width="10"/><path d="M70 80h120M70 108h170M70 136h90" stroke="#EAF3EE" stroke-width="7" stroke-linecap="round"/><g fill="#A8713F"><rect x="30" y="225" width="100" height="16"/><rect x="150" y="225" width="100" height="16"/><rect x="270" y="225" width="100" height="16"/></g><g fill="#2E3D4F"><circle cx="80" cy="207" r="18"/><circle cx="200" cy="207" r="18"/><circle cx="320" cy="207" r="18"/></g>'),
    scene('#CFE7D8', '<rect x="60" y="50" width="200" height="230" rx="8" fill="#fff"/><path d="M90 95h140M90 125h140M90 155h110M90 185h140" stroke="#B7C9BF" stroke-width="9" stroke-linecap="round"/><path d="M95 240q20-30 32-4t30-8q14-16 34 2" fill="none" stroke="#14503A" stroke-width="6" stroke-linecap="round"/><path d="m250 215 80-130 30 18-80 130-36 22z" fill="#C79A2B"/>')
  ];
  const SHOW = { i: 0, n: 1, hold: 0 };
  const paintSlides = () => document.querySelectorAll('#app .queue.show').forEach((q) => { q.querySelectorAll('.qbg i').forEach((e, k) => e.classList.toggle('on', k === SHOW.i % SHOW.n)); q.querySelectorAll('.qdots button').forEach((e, k) => e.classList.toggle('on', k === SHOW.i % SHOW.n)); });
  window.govSlide = (k) => { SHOW.i = k; SHOW.hold = Date.now() + 20000; paintSlides(); };
  setInterval(() => { if (document.hidden || reduce() || Date.now() < SHOW.hold || !document.querySelector('#app .queue.show')) return; SHOW.i = (SHOW.i + 1) % SHOW.n; paintSlides(); }, 5000);
  const slideshow = () => {
    const u = S.u || {}, photos = [u.cover, ...(u.gal || [])].filter(Boolean).map((p) => `url("${String(p).replace(/["\\\n)]/g, encodeURIComponent)}")`);
    const list = photos.length ? photos : SCENES; SHOW.n = list.length; SHOW.i %= SHOW.n;
    return { bg: `<div class="qbg" aria-hidden="true">${list.map((p, k) => `<i class="${k === SHOW.i ? 'on' : ''}" style="background-image:${esc(p)}"></i>`).join('')}</div>`,
      dots: list.length > 1 ? `<div class="qdots">${list.map((_, k) => `<button type="button" class="${k === SHOW.i ? 'on' : ''}" aria-label="Show picture ${k + 1}" onclick="govSlide(${k})"></button>`).join('')}</div>` : '' };
  };

  R.dashboard = () => {
    const show = slideshow();
    const u = S.u, C = S.classes, T = S.team, J = T.filter((m) => m.joined).length, stu = C.reduce((a, c) => a + c.stu.length, 0);
    const todo = C.map((c, i) => [c, i]).filter(([c]) => c.st === 'Submitted' || (c.st === 'Approved' && !c.pub));
    const L = steps_(), dn = L.filter((x) => x[1]).length, p = Math.round(dn / L.length * 100);
    const today = new Date().toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' });
    const first = String(u.own || u.biz || '').trim().split(/\s+/)[0];
    const status = todo.length ? `${plural(todo.length, 'class is', 'classes are')} waiting on you.` : C.length ? 'Everything is up to date.' : 'Register your first class to get started.';
    return PH(`${hr()}, ${esc(first)}`, { sub: `${today}. ${status}`, live: true, acts: `<a class="btn" href="#team">${I('plus', 18)} Invite a teacher</a>` })
      + (todo.length ? `<section class="queue show">${show.bg}<h2>Needs your signature</h2><p class="qs">Teachers have finished these. Review, sign and publish when you are ready.</p>${todo.map(([c, i]) => `<div class="qi"><div class="qt"><b>${esc(c.n)}</b><span>${c.stu.length} students</span></div>${rail(stageOf(c))}<button class="btn" onclick="S.kc=${i};go('klass')">${c.st === 'Submitted' ? 'Review and sign' : 'Publish results'}</button></div>`).join('')}${show.dots}</section>`
        : `<section class="queue show">${show.bg}<h2>Needs your signature</h2><div class="calm">${I('check', 22)}<span>Nothing is waiting on you. Results appear here as soon as a teacher submits a class.</span></div>${show.dots}</section>`)
      + `<div class="kstrip"><a href="#classes"><b>${C.length}</b><span>Classes</span><small>${plural(stu, 'student', 'students')}</small></a><a href="#team"><b>${J}</b><span>Teachers joined</span><small>${T.length - J ? `${T.length - J} invited` : 'No pending invites'}</small></a><a href="#classes"><b>${C.filter((c) => c.st === 'Submitted').length}</b><span>Awaiting review</span><small>Submitted by teachers</small></a><a href="#classes"><b>${C.filter((c) => c.pub).length}</b><span>Published</span><small>Visible to parents</small></a></div>`
      + (u.kyc !== 'Verified' ? `<div class="banner"><span>${u.kyc === 'Pending' ? 'GOV is reviewing your documents. You can keep drafting meanwhile.' : 'Verify your school to sign and publish results.'}</span>${u.kyc === 'Pending' ? '' : `<a class="btn s" href="#kyc">Verify school</a>`}</div>` : `<p style="margin:0 0 16px"><span class="pill">${I('check', 14)} GOV Verified${u.rc ? ' · ' + esc(u.rc) : ''}</span></p>`)
      + `<div class="cols"><div>`
      + `<section class="pn"><div class="pn-h"><h2>Classes</h2><a href="#classes">All classes</a></div>${C.length ? `<div class="cls">${C.slice(0, 5).map((c, i) => classRow(c, i)).join('')}</div>` : empty('school', 'No classes yet', 'Register a class, then invite its teacher to start entering scores.', `<a class="btn" href="#classes">Register a class</a>`)}</section>`
      + `<section class="pn">${actBlock(S.log.length ? `<ul class="tl2">${S.log.slice(0, 6).map((l, k) => `<li class="${k === 0 && (S.notifs || []).some((n) => !n.r) ? 'new' : ''}"><span>${esc(l.t)}</span><time>${esc(l.d)}</time></li>`).join('')}</ul>` : '<p class="mut" style="margin:6px 0 0">Nothing yet. Activity from you and your teachers shows up here.</p>')}</section>`
      + `</div><div>`
      + (dn < L.length ? `<section class="pn"><div class="setup"><div class="ring" style="--p:${p}"><b>${p}%</b></div><div><h2 style="margin:0 0 4px">Finish setting up ${esc(u.biz)}</h2><p class="mut" style="margin:0 0 12px">${dn} of ${L.length} steps done.</p><div class="chk">${L.map((x) => `<a href="#${x[2]}" class="${x[1] ? 'ok' : ''}"><i>${x[1] ? I('check', 13) : ''}</i>${x[0]}</a>`).join('')}</div></div></div></section>` : '')
      + `<section class="pn"><h2>Quick actions</h2><div class="qa">${[['globe', 'School website', 'Preview what families see', '#site'], ['search', 'Result portal', 'Open the parent checker', '#school-result'], ['doc', 'Result design', 'Choose the report layout', '#rdesign'], ['pen', 'Signature and stamp', 'Used when you sign', '#brand']].map((q) => `<a href="${q[3]}"><i>${I(q[0] === 'search' ? 'cust' : q[0], 20)}</i><div><b>${q[1]}</b><span>${q[2]}</span></div></a>`).join('')}</div></section>`
      + `</div></div>`;
  };

  function classRow(c, i) {
    const t = c.t != null && S.team[c.t] ? S.team[c.t] : null, b = bucket(c), p = pct(c);
    return `<a class="cl" href="#klass" data-st="${b}" onclick="S.kc=${i}">${avt(t ? t.n : '', t && t.pic, t ? '' : 'empty')}<div><h3>${esc(c.n)}</h3><div class="m">${t ? esc(t.n) : 'No class teacher yet'} · ${plural(c.stu.length, 'student', 'students')}${c.stu.length ? ` · ${p}% scored` : ''}</div></div>${rail(stageOf(c), 'mini')}<span class="go">${I('fwd', 18)}</span></a>`;
  }

  const stLabel = (c) => (c.pub ? 'Published' : c.st === 'Approved' ? 'Signed' : c.st === 'Submitted' ? 'Needs review' : c.stu.length ? 'In progress' : 'No students');
  function regRow(c, i) {
    const t = c.t != null && S.team[c.t] ? S.team[c.t] : null, b = bucket(c), p = pct(c);
    return `<a class="rr" href="#klass" data-st="${b}" onclick="S.kc=${i}">${avt(t ? t.n : '', t && t.pic, t ? '' : 'empty')}<div class="nm"><b>${esc(c.n)}</b><span>${t ? esc(t.n) : 'No class teacher yet'}</span></div><span class="cn">${c.stu.length}</span><div class="sc2"><span class="bar"><i class="${c.stu.length && p < 100 ? 'w' : ''}" style="width:${p}%"></i></span><span class="pc">${c.stu.length ? p + '%' : '—'}</span></div><span class="st ${b}"><i></i>${stLabel(c)}</span><span class="go">${I('fwd', 16)}</span></a>`;
  }
  R.classes = () => {
    const C = S.classes, sl_ = S.sales || [], stu = C.reduce((a, c) => a + c.stu.length, 0);
    const n = { review: C.filter((c) => bucket(c) === 'review').length, pub: C.filter((c) => bucket(c) === 'pub').length, draft: C.filter((c) => bucket(c) === 'draft').length };
    return PH('Classes and results', { sub: 'Follow each class from score entry to publication.', live: true, acts: `<button class="btn" onclick="govFocus('cn')">${I('plus', 16)} Add a class</button>` })
      + `<div class="cpage"><div class="main"><div class="kstrip"><div><b>${C.length}</b><span>Classes</span></div><div><b>${stu}</b><span>Students</span></div><div><b>${n.review}</b><span>Need review</span></div><div><b>${n.pub}</b><span>Published</span></div></div>`
      + (C.length ? `<section class="pn"><div class="reg-bar"><div class="tabs" role="tablist"><button class="on" role="tab" onclick="govClsFilter(this,'all')">All <em>${C.length}</em></button><button class="warn" role="tab" onclick="govClsFilter(this,'review')">Needs review <em>${n.review}</em></button><button role="tab" onclick="govClsFilter(this,'draft')">In progress <em>${n.draft}</em></button><button role="tab" onclick="govClsFilter(this,'pub')">Published <em>${n.pub}</em></button><span class="ind"></span></div></div><div class="reg-th"><span>Class and teacher</span><span>Students</span><span>Scores entered</span><span>Status</span><span></span></div><div class="cls reg" data-f="all">${C.map((c, i) => regRow(c, i)).join('')}<p class="none">No classes in this view yet.</p></div></section>`
        : `<section class="pn">${empty('school', 'Add your first class', 'Add a class, assign its teacher, then review and publish their results.', `<button class="btn" onclick="govFocus('cn')">Add a class</button>`)}</section>`)
      + `</div><div class="side"><section class="pn"><div class="sidehead"><i>${I('plus', 16)}</i><h2>Add a class</h2></div><label for="cn">Class name</label><input id="cn" placeholder="Class name" autocomplete="off"><label for="cl">Level</label><select id="cl">${Object.keys(CUR).map((k) => `<option>${k}</option>`).join('')}</select><p class="mut" style="margin:6px 0 0">The level sets the starting subjects. You can edit them later.</p><p class="mut err" id="er"></p><button class="btn f" onclick="addClass()">Register class</button></section>`
      + `<section class="pn"><div class="sidehead"><i>${I('globe', 16)}</i><h2>Parent result portal</h2></div><p class="mut" style="margin:0">Parents open published reports with the guardian phone registered for the student.</p><p class="mut" style="margin:8px 0">Results are free for parents. They open them from your school’s student portal.</p><button class="btn o f" style="margin-top:0" onclick="shP()">Share portal link</button></section>`
      + `<details class="pn"><summary>Terms</summary>${termUI()}</details></div></div>`;
  };

  R.tdash = () => {
    const m = S.team[S.as], c = S.classes[S.kc], u = S.u, tn = (S.tnotes || []).filter((x) => (x.teacherId ? x.teacherId === m.id : x.i === S.as)).slice(0, 3);
    const first = String(m.n || '').trim().split(/\s+/)[0], head = (sub) => PH(`${hr()}, ${esc(first)}`, { sub, live: true });
    if (!c) return head(`${esc(u.biz)}. No class is assigned to you yet.`) + `<section class="pn">${empty('school', 'Waiting for a class', `The owner of ${esc(u.biz)} has not assigned you a class. Once they do, it appears here.`, `<a class="btn o" href="#profile">Complete my profile</a>`)}</section>` + (tn.length ? `<section class="pn"><h2>Messages</h2><ul class="tl2">${tn.map((x) => `<li><span>${esc(x.t)}</span><time>${esc(x.d || '')}</time></li>`).join('')}</ul></section>` : '');
    const n = c.stu.length, tot = n * c.subs.length, dn = c.stu.reduce((a, _, k) => a + done(c, k), 0), p = tot ? Math.round(dn / tot * 100) : 0, A = c.stu.map((_, k) => avg(c, k));
    const all = (f) => n > 0 && c.stu.every((_, k) => f(k));
    const steps = [['Add your students', n > 0], ['Enter all scores', tot > 0 && dn === tot], ['Add attendance and behaviour', all((k) => (c.att || {})[k])], ['Write teacher comments', all((k) => (c.cm || {})[k])], ['Submit to the school owner', c.st !== 'Awaiting scores']];
    const nextStep = steps.find((s) => !s[1]);
    return head(`${esc(u.biz)}. ${nextStep ? 'Next: ' + nextStep[0].toLowerCase() + '.' : 'Everything is submitted.'}`) + teacherClassPicker()
      + `<section class="tcls"><div class="th"><div><h2>${esc(c.n)}</h2><div class="m">${plural(n, 'student', 'students')} · ${plural(c.subs.length, 'subject', 'subjects')}</div></div><div class="ring" style="--p:${p}"><b>${p}%</b></div></div>${rail(stageOf(c))}<a class="btn" href="#klass" style="justify-self:start">${c.st === 'Approved' ? 'View signed results' : 'Enter grades'}</a></section>`
      + tn.map((x) => `<div class="banner"><span>${esc(x.t)}</span><span class="mut">${esc(x.d || '')}</span></div>`).join('') + ((S.tnotes || []).length > 3 ? `<p style="margin:-4px 0 14px"><a href="#tnotifs">View all notifications</a></p>` : '')
      + `<div class="kstrip"><div><b>${n}</b><span>Students</span></div><div><b>${c.subs.length}</b><span>Subjects</span></div><div><b>${n ? (A.reduce((a, b) => a + b, 0) / n).toFixed(1) + '%' : '—'}</b><span>Class average</span></div><div><b>${p}%</b><span>Scores entered</span></div></div>`
      + `<div class="cols even"><div><section class="pn"><h2>Your checklist</h2><ul class="todo">${steps.map((s) => `<li class="${s[1] ? 'ok' : ''}" onclick="go('klass')"><i>${s[1] ? I('check', 14) : ''}</i><span>${s[0]}</span><em>${s[1] ? 'Done' : 'To do'}</em></li>`).join('')}</ul></section></div><div>`
      + (n ? `<section class="pn"><h2>Students</h2><div class="stu">${c.stu.map((s, k) => `<a href="#pupil" class="${done(c, k) === c.subs.length && c.subs.length ? 'ok' : ''}" onclick="govOpenPupil(${k})">${avt(s)}<div style="min-width:0"><b>${esc(s)}</b><span>${done(c, k)}/${c.subs.length} scored</span></div></a>`).join('')}</div></section>` : '') + `</div></div>`;
  };

  R.team = () => {
    const T = S.team, J = T.filter((m) => m.joined).length;
    return PH('Teachers', { sub: `${J} joined${T.length - J ? `, ${T.length - J} invited` : ''}. Teachers join only through your invite link, and everything they record belongs to ${esc(S.u.biz)}.`, live: true, acts: `<button class="btn" onclick="govFocus('mn')">${I('plus', 18)} Invite a teacher</button>` })
      + `<div class="cols"><div><section class="pn">${T.length ? T.map((m, i) => `<div class="row"><div style="display:flex;gap:12px;align-items:center;min-width:0">${avt(m.n, m.pic)}<div style="min-width:0"><b>${esc(m.n)}</b><div class="mut">${m.joined ? 'Joined ' + esc(m.joined) : 'Invite not used yet'} · ${esc(S.classes.filter((c) => c.t == i).map((c) => c.n).join(', ') || 'No class yet')}</div></div></div><div style="text-align:right">${pill(m.joined ? 'Joined' : 'Invited')}<br>${m.joined ? `<a href="#team" class="mut" onclick="rmT(${i});return false">Remove</a>` : `<a href="#team" onclick="shT(${i});return false">Invite link</a>`}</div></div>`).join('') : empty('team', 'No teachers yet', 'Invite a class teacher. They sign up from the link you send and can then enter scores for their class.', `<button class="btn" onclick="govFocus('mn')">Invite a teacher</button>`)}</section></div><div><section class="pn form"><h2>Invite a teacher</h2><label for="mn">Teacher’s full name</label><input id="mn" autocomplete="off" placeholder="Name as they should appear on results"><p class="mut err" id="er"></p><button class="btn f" onclick="invite()">Create invite link</button></section></div></div>`;
  };

  R.alerts = () => {
    const N = S.notifs, un = N.filter((n) => !n.r).length;
    const h = PH('Notifications', { sub: N.length ? (un ? `${plural(un, 'unread update', 'unread updates')}.` : 'You have read everything.') : 'You’re all caught up.', live: true })
      + `<section class="pn">${N.length ? `<ul class="tl2">${N.map((n) => `<li class="${n.r ? '' : 'new'}"><span>${esc(n.t)}</span><time>${esc(n.d)}</time></li>`).join('')}</ul>` : empty('bell', 'Nothing new', 'When a teacher submits a class or something needs your attention, it shows up here.')}</section>`;
    N.forEach((n) => { n.r = 1; }); save(); return h;
  };

  R.tnotifs = () => {
    const m = S.team[S.as], notes = (S.tnotes || []).filter((x) => (x.teacherId ? x.teacherId === m.id : x.i === S.as));
    return PH('Notifications', { sub: `Updates from ${esc(S.u.biz)} about your classes and results.`, live: true })
      + `<section class="pn">${notes.length ? `<ul class="tl2">${notes.map((x) => `<li><span>${esc(x.t)}</span><time>${esc(x.d || '')}</time></li>`).join('')}</ul>` : empty('bell', 'No updates yet', 'Feedback from the owner and result status changes appear here.')}</section><a class="btn o f" href="#tdash">Back to dashboard</a>`;
  };

  R.account = () => {
    const u = S.u, row = (ic, a, b) => `<div class="row"><span style="display:flex;gap:12px;align-items:center">${I(ic, 20)}${a}</span>${b}</div>`;
    return PH('Settings', { sub: esc(u.biz || '') })
      + `<div class="cols even"><div><section class="pn"><h2>School</h2>${row('school', esc(u.biz || ''), '<a href="#business">Edit details</a>')}${row('shield', 'Verification', pill(u.kyc))}${row('pen', 'Signature and stamp', '<a href="#brand">Manage</a>')}${row('profile', 'Phone', `<span class="mut">${esc(u.phone || '—')}</span>`)}</section></div><div>`
      + `<section class="pn"><h2>Account</h2><button class="btn o f" onclick="out()">Log out</button><button class="btn o f" style="color:var(--red);border-color:var(--red)" onclick="confirmT('Permanently delete your school and all its records?','wipe()')">Delete account</button></section></div></div>`;
  };

  R.help = () => {
    const out = baseHelp(), first = out.indexOf('<details>');
    return PH('Help', { sub: 'Short answers about verification, teachers and results.' }) + (first >= 0 ? out.slice(first) : out);
  };

  R.login = () => `<div class="auth"><div class="aside"><h2>Your school’s results, signed and checkable.</h2><ul>${[['shield', 'GOV reviews every school before it earns a verified badge.'], ['fp', 'You sign each class once, and every report carries a QR code anyone can check.'], ['lock', 'Parents see a result only with the phone number the school registered.']].map((x) => `<li>${I(x[0], 20)}<span>${x[1]}</span></li>`).join('')}</ul></div><div class="main">${crumb('#landing', 'Back')}<div class="art">${ART.owner()}</div><h1>Sign in to GOV</h1><p class="mut">Use your email and password, or continue with Google. Teachers sign in the same way after opening the invite link from their school.</p><p class="mut err" id="er"></p><button class="btn f" onclick="signInUser()">Continue to sign in</button><p class="mut" style="margin-top:14px">Checking a child’s result? <a href="#portal">Open the result checker</a>.</p></div></div>`;
  R.otp = () => `<div class="auth"><div class="main">${crumb('#login', 'Back to sign in')}<h1>Phone codes are not used here</h1><p class="mut">GOV signs you in with email or Google. No code was sent to your phone.</p><a class="btn f" href="#login">Continue to sign in</a></div></div>`;

  R.landing = () => {
    const inn = S.sess, go_ = inn ? (inn === 'teacher' ? 'tdash' : 'dashboard') : 'login', cta = inn ? 'Open your dashboard' : 'Register your school';
    setTimeout(liveStats, 0);
    const list = (a) => `<ul>${a.map((t) => `<li>${I('check', 15)}<span>${t}</span></li>`).join('')}</ul>`;
    return `<section class="hero3"><div><h1>One trusted home for your school and every student result.</h1><p class="lead">Publish your school website, keep class registers, guide teachers through grading, and give families a clear, printable term report.</p><div class="hc"><a class="btn" href="#${go_}">${cta}</a><a class="btn o" href="#portal">Check a student result</a></div><ul class="trust2">${[['shield', 'Manually verified schools'], ['fp', 'Signed by the school'], ['check', 'QR-checkable reports']].map((t) => `<li>${I(t[0], 15)}${t[1]}</li>`).join('')}</ul></div>`
      + `<div class="hero-art">${ART.school()}<div class="journey" role="img" aria-label="Every class moves through four stops: scoring, submitted, signed, published."><div class="jh"><i></i><div style="flex:1"><b></b><span></span></div></div><div class="jstage"><div class="rail">${STAGES.map((x) => `<span class="rs">${x}</span>`).join('')}</div></div><div class="seal">SIGNED<br>BY THE<br>SCHOOL</div><p class="jcap">Every class follows the same four stops. Parents see a result only once it is published.</p></div></div></section>`
      + `<div class="live-stats" id="live-stats" hidden></div>`
      + `<div class="banner"><span>Parent? Check your child’s result.</span><a class="btn s" href="#portal">Check student result</a></div>`
      + `<section class="sec"><h2>Built for three people</h2><p class="lede">One workflow, with a clear job for each person.</p><div class="roles">`
      + `<div><div class="art">${ART.owner()}</div><div class="tx"><h3>School owners</h3><p>Set up once, then stay in control.</p>${list(['Verify your school and register a signature', 'Invite teachers and assign classes', 'Review, sign and publish each class'])}</div></div>`
      + `<div><div class="art">${ART.teacher()}</div><div class="tx"><h3>Teachers</h3><p>Only the work that is yours.</p>${list(['Join from your school’s invite link', 'Register students and enter scores', 'Submit to the owner when done'])}</div></div>`
      + `<div><div class="art">${ART.parent()}</div><div class="tx"><h3>Parents</h3><p>A result is one tap away.</p>${list(['Use the phone number the school registered', 'Open the published report card', 'Print it or check its QR code'])}</div></div></div></section>`
      + `<section class="sec" id="s-feat"><h2>A connected front office for your school</h2><p class="lede">Everything between enrolment and a signed report card.</p><div class="feat2">${FT.map((f) => `<div><i>${I(f[0], 18)}</i><div><b>${f[1]}</b><p>${f[2]}</p></div></div>`).join('')}</div></section>`
      + `<section class="sec" id="s-how"><div class="how"><div><h2>How it works</h2><p class="lede">Four steps from setup to a report parents can trust.</p><ol class="flow">${[['Create your school profile and public website.', 'Add your details, logo and a few photos.'], ['Register every student with a parent or guardian contact.', 'The contact is what lets a parent check a result.'], ['Invite class teachers to enter scores and comments.', 'They work in their own class, under your school.'], ['Review, publish and print term report cards.', 'Families get a clear, signed, QR-checkable report.']].map((x, i) => `<li><i>${i + 1}</i><div><b>${x[0]}</b><p>${x[1]}</p></div></li>`).join('')}</ol></div><div class="art">${ART.card()}</div></div></section>`
      + `<section class="sec" id="s-price"><h2>Pricing</h2><div class="price"><div><b>Free</b><span>For schools: classes, teachers and results</span></div><div><b>Optional PIN</b><span>Legacy PIN fees are optional and not required for parent-verified lookup</span></div></div></section>`
      + `<section class="sec faq" id="s-faq"><h2>Questions</h2>${[['Who can join?', 'Schools register as owners. Teachers can only join through an invite link from their school.'], ['How do parents see results?', 'Through the school portal, using the registered parent phone, student name, class, term and academic session.'], ['Do I need CAC to start?', 'No. You can set up and draft right away, then verify to sign and publish results.'], ['How does someone check a document?', 'They scan its QR code, which opens the live GOV verification page.']].map((q) => `<details><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join('')}</section>`
      + `<section class="cta2"><div><h2>Ready to make your school’s results official?</h2><p>Join free in minutes.</p></div><a class="btn" href="#${go_}">${cta}</a></section><p class="mut">© 2026 GOV · govhub.ng · <a href="#privacy">Privacy</a> · <a href="#terms">Terms</a></p>`;
  };
  // Real numbers only: the count of published, verified schools from the public directory. Hidden when there is nothing to show.
  async function liveStats() {
    const el = g('live-stats'); if (!el) return;
    try {
      const r = await window.GOVApi('/public/schools'), n = (r.schools || []).length; if (!n || !g('live-stats')) return;
      const cities = new Set((r.schools || []).map((s) => String(s.city || '').trim().toLowerCase()).filter(Boolean)).size;
      el.innerHTML = `<div><b>${n}</b><span>${n === 1 ? 'school' : 'schools'} on GOV</span></div>${cities ? `<div><b>${cities}</b><span>${cities === 1 ? 'city' : 'cities'}</span></div>` : ''}`; el.hidden = false; counters('landing');
    } catch { /* offline: leave the strip hidden */ }
  }

  // Result design preview uses the school's own first class. With none yet, say so rather than inventing a student.
  R.rdesign = () => {
    const cur = S.u.rt || 'Classic', c = S.classes.find((x) => x.stu.length && x.subs.length);
    return PH('Result design', { sub: 'Choose how every signed result looks to parents and teachers.' })
      + `<section class="pn"><div class="chips">${RT.map((t) => `<button class="chip ${cur === t[0] ? 'on' : ''}" onclick="S.u.rt='${t[0]}';save();draw()">${t[0]}</button>`).join('')}</div><p class="mut">${RT.find((t) => t[0] === cur)[1]}</p></section>`
      + (c ? `<section class="pn"><h2>Preview</h2><p class="mut" style="margin-top:0">Shown with ${esc(c.stu[0])} from ${esc(c.n)}. Only you can see this preview.</p>${resultSheet(c, 0)}</section>`
        : `<section class="pn">${empty('doc', 'Your preview appears here', 'Register a class and add a student. The preview then uses your own class, so you see exactly what parents will see.', `<a class="btn" href="#classes">Go to classes</a>`)}</section>`);
  };

  /* ---------- enhancement of every page after it is drawn ---------- */

  // Recent activity can be collapsed; the choice is remembered on this device.
  window.actBlock = (inner) => { let c = false; try { c = localStorage.getItem('govActCollapsed') === '1'; } catch { /* private mode */ } return `<div class="pn-h"><h2>Recent activity</h2><button type="button" class="act-toggle" aria-expanded="${!c}" aria-controls="actBody" aria-label="${c ? 'Show' : 'Hide'} recent activity" onclick="toggleAct(this)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button></div><div id="actBody"${c ? ' hidden' : ''}>${inner}</div>`; };
  window.toggleAct = (b) => { const body = document.getElementById('actBody'); if (!body) return; const hide = !body.hidden; body.hidden = hide; b.setAttribute('aria-label', `${hide ? 'Show' : 'Hide'} recent activity`); b.setAttribute('aria-expanded', String(!hide)); try { localStorage.setItem('govActCollapsed', hide ? '1' : '0'); } catch { /* private mode */ } };
  const ROUTES = { bursar: 'plain', classes: 'none', klass: 'none', pupil: 'none', templates: 'none', enquiries: 'none', platform: 'none', team: 'none', alerts: 'none', account: 'none', admin: 'none', webed: 'panels', rdesign: 'none', crm: 'none', feecrm: 'none', analytics: 'none', brand: 'panels', profile: 'panels', tnotifs: 'none', privacy: 'panels', terms: 'panels', pins: 'panels', help: 'plain', verify: 'plain', map: 'plain', portal: 'plain', student: 'plain', 'school-result': 'plain', business: 'card', kyc: 'card', signature: 'card', welcome: 'card', join: 'card' };
  const routeName = () => { let r = location.hash.slice(1) || 'landing'; if (r.startsWith('join-')) r = 'join'; if (r.startsWith('verify-')) r = 'verify'; return r; };
  const STEP_LABELS = ['Account', 'School', 'Verify', 'Signature', 'Done'];
  const PASS = '.ph2,.pn,.queue,.kstrip,.tcls,.stepper,.steps,.auth,.hero3,.empty,.tabs,.cls,.cpage,.cols,.sec,.cta2,.live-stats,.hero-art';

  function header(app, route) {
    if (app.querySelector(':scope>.ph2') || route === 'landing') return;
    const kids = [...app.children]; let h1 = kids.find((n) => n.tagName === 'H1'), sub = null, back = null;
    const lh = kids.find((n) => n.classList.contains('lookup-heading'));
    if (lh) { h1 = lh.querySelector('h1'); sub = lh.querySelector('p'); }
    if (!h1) return;
    if (!lh) { const nx = h1.nextElementSibling; if (nx && nx.tagName === 'P') sub = nx; }
    const prev = [...app.children].filter((n) => n.tagName === 'A' && /^‹/.test(n.textContent.trim()) && app.compareDocumentPosition(n)); if (prev.length) back = prev[prev.length - 1];
    const head = document.createElement('header'); head.className = 'ph2';
    const left = document.createElement('div');
    if (back && back.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING) { const a = document.createElement('a'); a.className = 'crumb'; a.href = back.getAttribute('href'); a.innerHTML = I('back', 14) + esc(back.textContent.replace(/^‹\s*/, '')); left.appendChild(a); back.remove(); }
    const t = document.createElement('h1'); t.innerHTML = h1.innerHTML; left.appendChild(t);
    if (sub) { const p = document.createElement('p'); p.className = 'sub'; p.innerHTML = sub.innerHTML; left.appendChild(p); }
    const acts = document.createElement('div'); acts.className = 'acts'; if (LIVE.has(route)) acts.innerHTML = liveChip();
    head.append(left, acts); (lh || h1).replaceWith(head); if (sub && !lh) sub.remove();
  }
  function panelize(app) {
    let cur = null; const made = [];
    for (const n of [...app.children]) {
      if (n.matches('.banner')) { cur = null; continue; }
      if (n.matches(PASS) || n.tagName === 'SCRIPT') { cur = null; continue; }
      if (n.matches('.print-target,.rc-result,.report-tools') && !cur) { continue; }
      if (n.tagName === 'H2') { cur = document.createElement('section'); cur.className = 'pn'; app.insertBefore(cur, n); cur.appendChild(n); made.push(cur); continue; }
      if (!cur) { cur = document.createElement('section'); cur.className = 'pn'; cur.dataset.head = 'none'; app.insertBefore(cur, n); made.push(cur); }
      cur.appendChild(n);
    }
    // plain text that ended up alone in a panel reads better without the frame
    made.filter((s) => s.dataset.head === 'none' && [...s.children].every((c) => /^(P|A|SPAN)$/.test(c.tagName))).forEach((s) => s.replaceWith(...s.childNodes));
    // closing actions (log out, approve, publish) stand outside the panels
    const last = app.lastElementChild;
    if (last && last.matches('section.pn')) {
      const tail = []; let n = last.lastElementChild;
      while (n && n.matches('.btn.f')) { tail.unshift(n); n = n.previousElementSibling; }
      if (tail.length && n && !n.matches('#er,input,textarea,select,label,p.err') && !(n.tagName === 'P' && n.id === 'er')) { tail.forEach((b) => last.after(b)); const ref = tail[0]; tail.forEach((b, k) => { if (k) tail[k - 1].after(b); }); void ref; }
    }
  }
  function card(app) {
    const rest = [...app.children].filter((n) => !n.matches('.ph2,.banner,.stepper,.steps,script') && !n.classList.contains('pn')); if (!rest.length) return;
    const s = document.createElement('section'); s.className = 'pn form'; app.insertBefore(s, rest[0]); rest.forEach((n) => s.appendChild(n));
  }
  function stepper(app) {
    const st = app.querySelector('.steps'); if (!st) return; const n = st.querySelectorAll('i.on').length;
    const ol = document.createElement('ol'); ol.className = 'stepper'; ol.setAttribute('aria-label', `Setup step ${n} of 5`);
    ol.innerHTML = STEP_LABELS.map((l, i) => `<li class="${i < n ? 'on' : ''} ${i === n - 1 ? 'now' : ''}">${l}</li>`).join(''); st.replaceWith(ol);
  }
  let lastRoute = null, lastUnread = null;
  function enhance() {
    const app = g('app'); if (!app) return; const route = routeName(), mode = ROUTES[route] || 'none', changed = route !== lastRoute; lastRoute = route;
    document.body.dataset.route = route; app.dataset.route = route;
    header(app, route); stepper(app);
    if (route === 'klass' && S.classes[S.kc] && !app.querySelector('.rail')) { const head = app.querySelector('.ph2'); if (head) head.insertAdjacentHTML('afterend', `<section class="pn" style="padding:16px 18px 12px">${rail(stageOf(S.classes[S.kc]))}</section>`); }
    if (mode === 'panels') panelize(app); else if (mode === 'card') card(app);
    if (changed && !reduce()) { app.classList.remove('route-in'); void app.offsetWidth; app.classList.add('route-in'); }
    counters(route); paintLive(); document.querySelectorAll('#app .tabs').forEach(placeInd);
    // a quiet heads-up when something new arrives while the page is open
    const T = S.sess === 'teacher', un = T ? (S.tnotes || []).length : (S.notifs || []).filter((x) => !x.r).length;
    if (lastUnread !== null && un > lastUnread && !changed) { const x = T ? S.tnotes[0] : S.notifs[0]; if (x) toast(x.t, 'warn'); }
    lastUnread = un;
  }
  const baseDraw = draw;
  draw = function () { const r = baseDraw.apply(this, arguments); try { enhance(); } catch (e) { console.warn('GOV UI', e); } return r; };

  /* ---------- press feedback ---------- */
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('#app .btn,.sheet .btn'); if (!b || b.disabled || reduce()) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 1.6, s = document.createElement('span'); s.className = 'rip';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`; b.appendChild(s); setTimeout(() => s.remove(), 600);
  }, { passive: true });
  addEventListener('resize', () => document.querySelectorAll('#app .tabs').forEach(placeInd));

  draw();
})();
