// Copies frontend/app/gov-design.css into the app shell so it ships without a separate stylesheet.
// Run after editing the design source:  node scripts/inline-design.js
const fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'frontend', 'app'), file = path.join(app, 'index.html');
const css = fs.readFileSync(path.join(app, 'gov-design.css'), 'utf8');
if (css.includes('</style')) throw new Error('gov-design.css must not contain </style');
let html = fs.readFileSync(file, 'utf8');
const re = /(<style id="gov-design">)[\s\S]*?(<\/style>)/;
if (!re.test(html)) throw new Error('style#gov-design block not found in index.html');
html = html.replace(re, (_, a, b) => `${a}\n${css}\n${b}`);
fs.writeFileSync(file, html);
console.log('gov-design.css inlined into index.html (' + css.length + ' bytes)');

// The portal styles ship inside the page too.
const portal = fs.readFileSync(path.join(app, 'gov-portal.css'), 'utf8');
fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/(<style id="gov-portal">)[\s\S]*?(<\/style>)/, (_, a, b) => `${a}\n${portal}${b}`));
