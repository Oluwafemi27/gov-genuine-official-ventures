// Copies gov-design.css into index.html between the markers, so the deployed site has no separate stylesheet to mis-serve.
// Run after editing gov-design.css:  node scripts/inline-design.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), file = path.join(root, 'index.html');
const css = fs.readFileSync(path.join(root, 'gov-design.css'), 'utf8');
if (css.includes('</style')) throw new Error('gov-design.css must not contain </style');
let html = fs.readFileSync(file, 'utf8');
const re = /(<style id="gov-design">)[\s\S]*?(<\/style>)/;
if (!re.test(html)) throw new Error('style#gov-design block not found in index.html');
html = html.replace(re, (_, a, b) => `${a}\n${css}\n${b}`);
fs.writeFileSync(file, html);
console.log('gov-design.css inlined into index.html (' + css.length + ' bytes)');
