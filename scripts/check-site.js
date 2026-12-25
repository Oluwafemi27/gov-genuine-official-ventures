// Fails the deploy if index.html references a local script/stylesheet that is not in the built site folder.
// Usage: node scripts/check-site.js site
const fs = require('fs'), path = require('path');
const dir = process.argv[2] || 'site';
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const refs = [...html.matchAll(/<(?:script|link)[^>]*?(?:src|href)="([^"#?]+)"/g)].map((m) => m[1].replace(/^\/(?!\/)/, '')).filter((u) => !/^(https?:)?\/\//.test(u) && !u.startsWith('data:'));
const missing = [...new Set(refs)].filter((u) => !fs.existsSync(path.join(dir, u)) && u !== 'gov-config.js');
if (!fs.existsSync(path.join(dir, 'gov-config.js')) && refs.includes('gov-config.js')) missing.push('gov-config.js (generated after this check)');
const real = missing.filter((m) => !m.startsWith('gov-config.js'));
if (real.length) { console.error('index.html references files missing from the site build:\n  ' + real.join('\n  ')); process.exit(1); }
console.log(`site check ok (${refs.length} local references)`);
