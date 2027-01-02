// Search and map visibility. Pre-built, crawler-readable pages for published and verified schools.
const crypto = require('crypto');
const pub = require('./public');
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
// Quality gate: only GOV-verified, published schools are indexed. Schools can opt out with indexable=false.
const eligible = (r) => !!r && r.verification?.status === 'approved' && !!pub.publicSite(r.state || {}) && r.state?.u?.indexable !== false;
// Coordinates are public only for eligible schools that have not opted out (mapOptOut).
const coords = (r) => { const l = r?.verification?.loc; if (!l || r.state?.u?.mapOptOut === true || !eligible(r)) return null; return { lat: +Number(l.lat).toFixed(5), lng: +Number(l.lng).toFixed(5) }; };
const schoolUrl = (origin, id) => { try { const u = new URL(origin); return `${u.protocol}//${encodeURIComponent(id)}.${u.host}/`; } catch { return schoolUrl(origin, id); } };
const mapEntry = (r) => { const g = coords(r); const u = r?.state?.u || {}; return g ? { id: r.id, name: pub.clean(u.biz || ''), city: pub.clean(u.city || ''), addr: pub.clean(u.addr || ''), ...g, url: `https://${encodeURIComponent(r.id)}.privateschools.tech/` } : null; };
const fingerprint = (r) => { if (!r) return ''; const u = r.state?.u || {}; return crypto.createHash('sha1').update(JSON.stringify([pub.SITE_FIELDS.map((k) => u[k]), (r.state?.classes || []).map((c) => [c.n, c.pub ? 1 : 0]), r.verification?.status, r.verification?.loc, u.indexable, u.mapOptOut])).digest('hex'); };
const absolutize = (html) => html.replace(/\b(src|href)="(?!#|\/|https?:|data:|mailto:|tel:|javascript:)([^"]+)"/gi, '$1="/$2"');
function pageHtml({ template, origin, id, u, geo }) {
  const url = schoolUrl(origin, id), title = `${u.biz} | Official School Website`, desc = String(u.about || u.tag || `Official website for ${u.biz}`).slice(0, 160);
  const logo = /^https?:/.test(u.logo || '') ? u.logo : '';
  const same = [u.ig, u.fb].filter((x) => /^https?:/.test(x || ''));
  const schema = { '@context': 'https://schema.org', '@type': 'School', name: u.biz, url, description: desc, logo: logo || undefined, telephone: u.wa || undefined, sameAs: same.length ? same : undefined,
    address: (u.addr || u.city) ? { '@type': 'PostalAddress', streetAddress: u.addr || undefined, addressLocality: u.city || undefined, addressCountry: 'NG' } : undefined,
    geo: geo ? { '@type': 'GeoCoordinates', latitude: geo.lat, longitude: geo.lng } : undefined };
  const head = `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta name="robots" content="index,follow"><link rel="canonical" href="${esc(url)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">${logo ? `<meta property="og:image" content="${esc(logo)}">` : ''}<script type="application/ld+json">${ld(schema)}</script>`;
  const body = `<noscript><h1>${esc(u.biz)}</h1><p>${esc(desc)}</p>${u.addr || u.city ? `<p>${esc([u.addr, u.city].filter(Boolean).join(', '))}</p>` : ''}</noscript>`;
  let html = absolutize(template).replace(/<title>[\s\S]*?<\/title>/i, '').replace(/<meta name="description"[^>]*>/i, '');
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${head}</head>`) : head + html;
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m) => m + body) : html + body;
}
const sitemapXml = (origin, rows) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${esc(origin)}/</loc></url>\n${rows.map((r) => `<url><loc>${esc(schoolUrl(origin, r.id))}</loc><lastmod>${esc(String(r.updatedAt || '').slice(0, 10))}</lastmod></url>`).join('\n')}\n</urlset>\n`;
const robotsTxt = (origin) => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
function createSeo({ db, site, origin }) {
  const base = String(origin || '').replace(/\/$/, ''), file = (id) => `school/${id}/index.html`;
  async function rebuild() {
    const rows = (await db.find({ type: 'school' })).filter(eligible);
    await site.write('sitemap.xml', sitemapXml(base, rows), 'application/xml');
    await site.write('robots.txt', robotsTxt(base), 'text/plain');
    return rows.length;
  }
  async function sync(record) {
    if (!base || !record) return;
    const was = await site.exists(file(record.id));
    if (eligible(record)) {
      const template = await site.read('index.html'); if (!template) return;
      await site.write(file(record.id), pageHtml({ template, origin: base, id: record.id, u: pub.publicSite(record.state).u, geo: coords(record) }), 'text/html');
      if (!was) await rebuild();
    } else if (was) { await site.remove(file(record.id)); await rebuild(); }
  }
  async function remove(id) { if (base && await site.exists(file(id))) { await site.remove(file(id)); await rebuild(); } }
  async function rebuildAll() {
    if (!base) return { schools: 0, eligible: 0 };
    const rows = await db.find({ type: 'school' });
    for (const r of rows) await sync(r);
    return { schools: rows.length, eligible: await rebuild() };
  }
  return { sync, remove, rebuild, rebuildAll };
}
module.exports = { eligible, coords, mapEntry, fingerprint, pageHtml, sitemapXml, robotsTxt, createSeo };
