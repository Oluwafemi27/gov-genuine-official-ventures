// Local demo server for tests only. The bearer token is taken as the user id: never deploy this.
const http = require('http'), fs = require('fs'), path = require('path');
const { createService } = require('../api/service');
const env = { DATA_SECRET: 'd'.repeat(40), ENTRA_OWNER_USER_IDS: 'boss' };
const blobs = {
  uploadUrl: async (name) => ({ uploadUrl: `/upload/${name}`, name, publicUrl: `/upload/${name}` }),
  finalize: async () => {},
  getPrefixBytes: async () => 0,
  getSize: async () => 1,
  remove: async () => {},
  readUrl: async (n) => `/upload/${n}`
};
const service = createService({ db: require('../api/memory-db')(), env, blobs });
const root = path.join(__dirname, '..'), app = path.join(root, 'frontend', 'app'), landing = path.join(root, 'frontend', 'landing', 'dist');
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let raw = ''; for await (const chunk of req) raw += chunk;
  if (url.pathname.startsWith('/upload/')) return res.writeHead(201).end();
  if (url.pathname === '/api/health') return res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
  if (url.pathname.startsWith('/api/')) {
    const token = (req.headers.authorization || '').slice(7);
    const out = await service.handle(req.method, url.pathname.slice(5), { user: token ? { sub: token } : null, body: raw ? JSON.parse(raw) : {}, query: Object.fromEntries(url.searchParams) });
    if (out.error) console.error(out.error);
    return res.writeHead(out.status, { 'content-type': 'application/json' }).end(JSON.stringify(out.body));
  }
  if (url.pathname === '/landing') return res.writeHead(301, { location: '/landing/' }).end();
  if (url.pathname.startsWith('/landing/')) {
    const file = path.resolve(landing, url.pathname.slice('/landing/'.length) || 'index.html');
    if (!file.startsWith(landing + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream';
    return res.writeHead(200, { 'content-type': contentType }).end(fs.readFileSync(file));
  }
  const file = path.resolve(app, url.pathname.replace(/^\/+/, '') || 'index.html');
  // Like Azure static websites with 404-document=index.html.
  const relative = path.relative(app, file);
  const allowed = relative === 'index.html'
    || /^gov-[a-z]+(?:-[a-z]+)*\.(?:js|css)$/i.test(relative)
    || /^(?:vendor|media|icons)[\\/][a-z0-9._/-]+\.(?:js|css|woff2|svg|png|jpe?g|webp)$/i.test(relative);
  if (!file.startsWith(app + path.sep) || !allowed || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(fs.readFileSync(path.join(app, 'index.html')));
  const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': contentType }).end(fs.readFileSync(file));
}).listen(4173, '127.0.0.1');
