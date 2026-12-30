const test = require('node:test'), assert = require('node:assert');
const seo = require('../api/seo');
const rec = (over = {}) => ({ id: 'grace-school', type: 'school', updatedAt: '2026-12-19T10:00:00Z', verification: { status: 'approved', loc: { lat: 6.4474123, lng: 3.4723456, acc: 20 } }, state: { u: { biz: 'Grace Royal School', city: 'Lekki', addr: '12 Admiralty Way', about: 'A </script> caring school', sitePublished: 1, ...over }, classes: [] } });
test('page has canonical, schema with geo, absolute assets and no script injection', () => {
  const r = rec(), html = seo.pageHtml({ template: '<html><head><title>x</title><script src="gov-config.js"></script><a href="#a"></a></head><body>app</body></html>', origin: 'https://s.example', id: r.id, u: r.state.u, geo: seo.coords(r) });
  assert.ok(html.includes('rel="canonical" href="https://grace-school.privateschools.tech/"'));
  assert.match(html, /"latitude":6.44741/);
  assert.match(html, /src="\/gov-config.js"/); assert.match(html, /href="#a"/);
  assert.ok(!/<\/script> caring/.test(html));
});
test('only verified, published, non-opted-out schools are indexed or mapped', () => {
  assert.ok(seo.eligible(rec())); assert.ok(seo.mapEntry(rec()));
  assert.strictEqual(seo.mapEntry(rec()).url, 'https://grace-school.privateschools.tech/#site');
  assert.ok(!seo.eligible({ ...rec(), verification: { status: 'pending' } }));
  assert.ok(!seo.eligible(rec({ sitePublished: 0 }))); assert.ok(!seo.eligible(rec({ indexable: false })));
  assert.strictEqual(seo.mapEntry(rec({ mapOptOut: true })), null);
});
test('sync writes the page and sitemap on publish and removes both on unpublish', async () => {
  const files = new Map(); let rows = [rec()];
  const site = { read: async (n) => files.get(n) || '', write: async (n, c) => files.set(n, c), exists: async (n) => files.has(n), remove: async (n) => files.delete(n) };
  files.set('index.html', '<html><head></head><body></body></html>');
  const s = seo.createSeo({ db: { find: async () => rows }, site, origin: 'https://s.example/' });
  await s.sync(rows[0]);
  assert.ok(files.has('school/grace-school/index.html')); assert.ok(files.get('sitemap.xml').includes('https://grace-school.privateschools.tech/')); assert.match(files.get('robots.txt'), /Sitemap: https:\/\/s.example\/sitemap.xml/);
  rows = [rec({ sitePublished: 0 })]; await s.sync(rows[0]);
  assert.ok(!files.has('school/grace-school/index.html')); assert.ok(!/grace-school/.test(files.get('sitemap.xml')));
});
