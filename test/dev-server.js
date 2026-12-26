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
const root = path.join(__dirname, '..');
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
  const file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
  // Like Azure static websites with 404-document=index.html.
  if (!/(index\.html|gov-[a-z]+\.js|vendor[\\/].+\.(js|woff2))$/.test(file) || !fs.existsSync(file)) return res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(fs.readFileSync(path.join(root, 'index.html')));
  res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : file.endsWith('.woff2') ? 'font/woff2' : 'text/javascript' }).end(fs.readFileSync(file));
}).listen(4173, '127.0.0.1');
