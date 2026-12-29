// Fails the build if the inline app script has a syntax error.
const fs = require('fs'), vm = require('vm');
const path = require('path'), app = path.join(__dirname, '..', 'frontend', 'app');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(code);
const features = fs.readFileSync(path.join(app, 'gov-features.js'), 'utf8');
if (!features.includes('window.captureLocation = async function')) throw new Error('KYC location capture handler is missing');
if (!features.includes('getCurrentPosition') || !features.includes('maximumAge: 0')) throw new Error('KYC location capture must request a fresh browser position');
if (/Draft wording|draftNote/.test(features)) throw new Error('Terms and Privacy must not carry a draft banner');
for (const need of ["R.student = ", "'/public/student/login'", "'/public/student/report'"]) if (!features.includes(need)) throw new Error('Student portal is missing: ' + need);
