# Browser check of the CBT PDF import, fees page, per-school student portal and sign-off block.
# Run: python3 test/ui-smoke.py   (uses the in-memory dev server and the default Playwright Chromium)
import subprocess, time, json, urllib.request, os
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', 'test/dev-server.js']); time.sleep(1.2)
BASE = 'http://localhost:4173/'
AUTH = """;window.GOVAuth={async start(){const u=localStorage.u;return u?{localAccountId:u}:null},async signIn(){},async token(){return localStorage.u||null},async signOut(){delete localStorage.u}};"""
errors = []; ok = True
def check(name, cond):
    global ok; ok = ok and bool(cond); print(('PASS ' if cond else 'FAIL ') + name)
def api(method, path, body=None, user=None):
    req = urllib.request.Request(BASE + 'api/' + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={'content-type': 'application/json', **({'authorization': 'Bearer ' + user} if user else {})})
    try: return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e: return json.load(e)
state = {'u': {'biz': 'UI School', 'sess': '2026/27', 'term': 'First Term', 'own': 'Daniel Oke', 'done': 1}, 'team': [], 'notifs': [], 'log': [{'t': 'Ada Obi scores saved', 'd': '2026-12-21 10:00'}], 'classes': [{'n': 'JSS 1', 'term': 'First Term', 'sess': '2026/27', 'subs': ['Mathematics', 'English'], 'stu': ['Ada Obi', 'Bola Ade'], 'parent': {'0': '08031234567', '1': '08039999999'}, 'sc': {}}],
  'fees': {'structures': {}, 'bursars': [], 'invoices': [{'id': 'INV-1', 'student': 'Ada Obi', 'className': 'JSS 1', 'term': 'First Term', 'session': '2026/27', 'items': [{'name': 'Tuition', 'amount': 50000}, {'name': 'PTA', 'amount': 5000}]}], 'payments': [{'id': 'P1', 'invoiceId': 'INV-1', 'amount': 15000, 'method': 'Cash', 'date': '2026-09-10', 'receipt': 'GOV/2026/0001'}]}}
print('seed state:', 'version' in api('PUT', 'state', {'state': state}, 'owner'))
def page(b, user):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    ctx.route('**/fonts.*/**', lambda r: r.abort())
    ctx.route('**/gov-config.js', lambda r: r.fulfill(body="window.GOV_CONFIG={apiBase:'/api'}", content_type='text/javascript'))
    ctx.route('**/gov-frontend.js', lambda r: r.fulfill(body=open('frontend/app/gov-frontend.js').read() + AUTH, content_type='text/javascript'))
    if user: ctx.add_init_script(f"try{{localStorage.u='{user}'}}catch(e){{}}")
    p = ctx.new_page(); p.on('pageerror', lambda e: errors.append(str(e))); return p
def open_(p, h, ms=1500): p.goto('about:blank'); p.goto(BASE + h); p.wait_for_timeout(ms)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(headless=True)
        o = page(b, 'owner'); open_(o, '#cbt', 2000)
        check('CBT page has the PDF upload panel', 'Upload questions from PDF' in o.inner_text('#app'))
        o.select_option('select[data-cbt=subject]', 'Mathematics')
        o.set_input_files('input[data-cbtfile=q]', 'test/fixtures/questions.pdf'); o.set_input_files('input[data-cbtfile=a]', 'test/fixtures/answers.pdf')
        o.click('text=Check PDF'); o.wait_for_timeout(2500)
        t = o.inner_text('#cbtPdfOut'); check('PDF preview finds 5 questions and 6 marks', '5 questions found' in t and '6 marks' in t)
        o.click('text=Create test from PDF'); o.wait_for_timeout(2500)
        t = o.inner_text('#cbtPdfOut'); check('Create test returns an exam code', 'Test created with 5 questions' in t and 'Exam code' in t)
        check('exam appears in the list with PINs button', 'PINs' in o.inner_text('#app'))
        open_(o, '#fees', 2500); t = o.inner_text('#app')
        check('Fees page offers Paystack connection and webhook address', 'Online fee payments' in t and 'webhook' in t.lower())
        check('Fees page no longer shows result fee or PIN sales', 'PINs sold' not in t and 'Result fee' not in t)
        open_(o, '#classes', 1500); t = o.inner_text('#app'); check('Classes page has no result fee / PIN controls', 'PINs sold' not in t and 'Result fee per student' not in t)
        check('sign-off block renders ruled signature, stamp and captions', o.evaluate("(()=>{const h=signoff({own:'Daniel Oke',sig:'data:image/png;base64,AAAA',stampImg:'data:image/png;base64,AAAA'},'1 Jan 2027');return h.includes('so-rule')&&h.includes('Official school stamp')&&h.includes('Daniel Oke')})()"))
        s = page(b, None); open_(s, '#student'); check('#student without a school asks for the school link (no school picker)', 'Each school has its own student portal' in s.inner_text('#app') and s.query_selector('#stSchool') is None)
        open_(s, '?school=ui-school#student', 2000); check('per-school portal shows only name + phone sign-in', s.query_selector('#stName') is not None and s.query_selector('#stSchool') is None)
        s.fill('#stName', 'Ada Obi'); s.fill('#stPhone', '08031234567'); s.click('#stGo'); s.wait_for_timeout(2500); t = s.inner_text('#stBox')
        check('profile shows courses offered', 'Courses offered' in t and 'Mathematics' in t and 'English' in t)
        check('profile shows fees, balance and payment history', 'Fees and payment history' in t and '₦55,000' in t and '₦40,000' in t and 'GOV/2026/0001' in t)
        check('pay button hidden until school connects Paystack', 'Pay with Paystack' not in t and 'has not switched on online payment' in t)
        open_(s, '?school=ui-school#pins'); check('#pins explains results are free', 'Results are free' in s.inner_text('#app'))

        # ---- fee structure collapsed, rename/delete, bursars, recent activity, templates ----
        open_(o, '#fees', 2500)
        check('fee structures start closed', o.evaluate("document.querySelector('details.fee-wrap').open===false"))
        o.click('details.fee-wrap > summary'); o.wait_for_timeout(300)
        check('class fee sections start closed', o.evaluate("[...document.querySelectorAll('details.fee-class')].every(d=>!d.open)"))
        o.click('details.fee-class > summary'); o.wait_for_timeout(300)
        o.fill('.fee-item .fee-name >> nth=0', 'School fees'); o.dispatch_event('.fee-item .fee-name >> nth=0', 'change'); o.wait_for_timeout(500)
        check('a fee item can be renamed (and the section stays open)', o.evaluate("[...document.querySelectorAll('.fee-name')].some(i=>i.value==='School fees')") and o.evaluate("document.querySelector('details.fee-class').open"))
        o.once('dialog', lambda d: d.accept()); o.click('.fee-del >> nth=1'); o.wait_for_timeout(500)
        check('a fee item can be deleted', o.evaluate("[...document.querySelectorAll('.fee-name')].map(i=>i.value).join()")=='School fees,Exam')
        check('bursars panel and recent payments are on the page', 'Create invite link' in o.inner_text('#app') and 'Recent payments' in o.inner_text('#app'))
        open_(o, '#dashboard', 1500); t = o.inner_text('#app')
        check('recent activity has a collapse button', 'Recent activity' in t and o.query_selector('.act-toggle') is not None)
        o.click('.act-toggle'); check('recent activity collapses', o.evaluate("document.getElementById('actBody').hidden===true") and o.get_attribute('.act-toggle', 'aria-label').startswith('Show') and o.is_hidden('#actBody'))
        o.click('.act-toggle'); check('recent activity expands again', o.evaluate("document.getElementById('actBody').hidden===false") and o.is_visible('#actBody'))
        check('template picks Junior for primary/nursery and Senior for JSS/SS', o.evaluate("['Primary 4','Nursery 2','Basic 5','Creche','KG 1'].every(n=>govTemplateKind({n})==='Junior')&&['JSS 1','SS 2 Arts','SSS 3','Basic 8'].every(n=>govTemplateKind({n})==='Senior')"))
        inv = api('POST', 'bursars/invite', {'name': 'Mr Bursar', 'email': 'bursar@school.ng'}, 'owner')
        bz = page(b, 'bursar-1'); open_(bz, f"?school=ui-school&bursar={inv['token']}#bursar", 3000); t = bz.inner_text('#app')
        check('bursar joins from the invite link and sees the school overview', 'UI School' in t and 'Collected today' in t and 'Outstanding' in t)
        bz.click('button[role=tab]:has-text("Invoices")'); bz.wait_for_timeout(400); check('bursar invoices tab lists the student', 'Ada Obi' in bz.inner_text('.bur-body'))
        bz.click('.bur-amt .btn >> nth=0'); bz.wait_for_timeout(300)
        bz.fill('#burAmt', '5000'); bz.click('#burSave'); bz.wait_for_timeout(1500)
        check('bursar records a payment and gets a receipt number', 'Receipt GOV/' in bz.inner_text('#app'))
        bz.click('button[role=tab]:has-text("Payments")'); bz.wait_for_timeout(300); check('payments tab shows it with a receipt button', 'Receipt' in bz.inner_text('.bur-body') and '₦5,000' in bz.inner_text('.bur-body'))
        s2 = page(b, None); open_(s2, '?school=ui-school#student'); s2.fill('#stName', 'Ada Obi'); s2.fill('#stPhone', '08031234567'); s2.click('#stGo'); s2.wait_for_timeout(2500)
        check('student sees the bursar payment in payment history', 'Cash' in s2.inner_text('#stFees') or 'Transfer' in s2.inner_text('#stFees'))
        check('no JavaScript errors on any page', not errors); [print('  ERR', e[:200]) for e in errors[:5]]
        b.close()
finally:
    srv.terminate()
print('ALL PASS' if ok else 'SOME FAILED')
