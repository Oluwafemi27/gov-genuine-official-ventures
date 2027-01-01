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

/**
 * The keys a workflow file may start at the left edge.
 *
 * Anything else on the left edge is a line that fell out of its block, which
 * GitHub reads as a broken workflow file rather than as a failing step.
 */
const TOP_LEVEL = /^(name|on|permissions|jobs|env|defaults|concurrency|run-name):/;

/**
 * Checks that a workflow file is shaped like YAML.
 *
 * This is not a YAML parser. It checks the one thing that actually breaks a
 * workflow silently: a line that belongs to a block scalar but has lost its
 * indentation. GitHub refuses to run a workflow whose file it cannot parse,
 * so a step that is one space out never even starts.
 */
function checkShape(source, label) {
  const lines = source.split(/\r?\n/);
  let block = null;
  lines.forEach((line, i) => {
    const at = line.search(/\S/);
    if (at < 0) return;
    if (block !== null) {
      if (at > block) return;
      block = null;
    }
    const text = line.slice(at);
    if (text.startsWith('#')) return;
    if (at === 0) {
      assert.ok(TOP_LEVEL.test(text), `${label}:${i + 1} starts at the left edge: ${text}`);
      return;
    }
    if (/:\s*[|>][-+]?\s*$/.test(text)) block = at;
  });
}

test('every workflow file is shaped like YAML', () => {
  const dir = path.join(root, '.github', 'workflows');
  const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  assert.ok(files.length > 0, 'no workflow files found');
  for (const f of files) checkShape(fs.readFileSync(path.join(dir, f), 'utf8'), f);
});

test('Azure template enables static hosting and associates the typed WAF policy', () => {
  const bicep = fs.readFileSync(path.join(root, 'infra', 'main.bicep'), 'utf8');
  assert.match(bicep, /Microsoft\.Storage\/storageAccounts\/blobServices@2025-08-01/);
  assert.match(bicep, /staticWebsite:\s*\{\s*enabled:\s*true/s);
  assert.match(bicep, /type:\s*'WebApplicationFirewall'[\s\S]*wafPolicy:\s*\{\s*id:\s*wafPolicy\.id\s*\}[\s\S]*associations:/);
  assert.doesNotMatch(bicep, /@secure\(\)\s*@secure\(\)/);
});
