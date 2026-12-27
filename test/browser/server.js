// Test server: the real service + in-memory DB, plus switches to simulate a cold API.
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..');
const APP = path.join(ROOT, 'frontend', 'app');
const { createService } = require(path.join(ROOT, 'api/service'));
const env = { DATA_SECRET: 'd'.repeat(40), ENTRA_OWNER_USER_IDS: 'boss' };
const blobs = { uploadUrl: async (n) => ({ uploadUrl: `/upload/${n}`, name: n, publicUrl: `/upload/${n}` }), finalize: async () => {}, getPrefixBytes: async () => 0, getSize: async () => 1, remove: async () => {}, readUrl: async (n) => `/upload/${n}` };
const service = createService({ db: require(path.join(ROOT, 'api/memory-db'))(), env, blobs });
const ctl = { me503: 0, me401: 0, meDrop: 0, meAlways503: false, log: [] };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let raw = ''; for await (const c of req) raw += c;
  const json = (s, b) => res.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(b));
  if (url.pathname === '/__ctl') { Object.assign(ctl, JSON.parse(url.searchParams.get('set') || '{}')); return json(200, ctl); }
  if (url.pathname === '/__log') return json(200, ctl.log);
  if (url.pathname.startsWith('/upload/')) return res.writeHead(201).end();
  if (url.pathname === '/api/health') return json(200, { ok: true });
  if (url.pathname.startsWith('/api/')) {
    const token = (req.headers.authorization || '').slice(7);
    ctl.log.push(`${req.method} ${url.pathname} ${token ? 'tok' : 'anon'}`);
    if (url.pathname === '/api/me') {
      if (ctl.meAlways503) return json(503, { error: 'Sign-in is starting up.', code: 'auth_unavailable' });
      if (ctl.me503 > 0) { ctl.me503--; return json(503, { error: 'Sign-in is starting up.', code: 'auth_unavailable' }); }
      if (ctl.me401 > 0) { ctl.me401--; return json(401, { error: 'Please sign in' }); }
      if (ctl.meDrop > 0) { ctl.meDrop--; return req.socket.destroy(); }
    }
    const out = await service.handle(req.method, url.pathname.slice(5), { user: token ? { sub: token } : null, body: raw ? JSON.parse(raw) : {}, query: Object.fromEntries(url.searchParams) });
    if (out.error) console.error(out.error);
    return json(out.status, out.body);
  }
  const file = path.resolve(APP, url.pathname.replace(/^\/+/, '') || 'index.html');
  if (!file.startsWith(APP + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': contentType }).end(fs.readFileSync(file));
}).listen(4180, '127.0.0.1', () => console.log('up'));
