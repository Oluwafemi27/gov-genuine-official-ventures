const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
test('deploy workflow publishes every local script index.html loads', () => {
  const app = path.join(root, 'frontend', 'app');
  const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
  const wf = fs.readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  const copy = /cp -r ([^\n]+?) site\//.exec(wf)[1].split(/\s+/);
  const refs = [...html.matchAll(/<script[^>]*?src="([^"]+)"/g)].map((m) => m[1].replace(/^\/(?!\/)/, '')).filter((u) => !/^(https?:)?\/\//.test(u) && u !== 'gov-config.js');
  for (const r of refs) assert.ok(copy.some((c) => {
    const source = c.replace(/^frontend\/app\//, '');
    return r === source || r.startsWith(source + '/');
  }), `${r} is loaded by index.html but not copied by deploy.yml`);
});
