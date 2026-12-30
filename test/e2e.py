# Browser journeys against the real service with an in-memory database. Build the marketing site first.
# Run: cd frontend/landing && npm run build && cd ../.. && python3 test/e2e.py
import subprocess, time, json, os
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['node', 'test/dev-server.js']); time.sleep(1)
BASE = 'http://localhost:4173/'
AUTH = """;window.GOVAuth={async start(){const u=localStorage.u;return u?{localAccountId:u}:null},async signIn(){},async token(){return localStorage.u||null},async signOut(){delete localStorage.u}};"""
errors = []
def page(b, user):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True)
    ctx.route('**/fonts.*/**', lambda r: r.abort())
    ctx.route('**/gov-config.js', lambda r: r.fulfill(body="window.GOV_CONFIG={apiBase:'/api'}", content_type='text/javascript'))
    ctx.route('**/gov-frontend.js', lambda r: r.fulfill(body=open('frontend/app/gov-frontend.js').read() + AUTH, content_type='text/javascript'))
    if user: ctx.add_init_script(f"try{{localStorage.u='{user}'}}catch(e){{}}")
    p = ctx.new_page(); p.on('pageerror', lambda e: errors.append(str(e))); p.on('console', lambda m: m.type=='error' and print(user, m.text[:600])); return p
def wait(p, ms=1300): p.wait_for_timeout(ms)
def open_(p, h): p.goto('about:blank'); p.goto(BASE + h); wait(p)
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), headless=True)
        owner = page(b, 'owner'); open_(owner, '#login'); owner.evaluate('signInUser()'); wait(owner)
        owner.fill('#on', 'Daniel Oke'); owner.fill('#bn', 'Grace School'); owner.fill('#bc', 'Lagos'); owner.fill('#ba', '12 School Road, Lagos'); owner.evaluate('saveBiz()'); wait(owner)
        owner.evaluate("S.u.loc={lat:9,lng:7,acc:25,at:new Date().toISOString()}"); f = {'name': 'a.png', 'mimeType': 'image/png', 'buffer': b'x'}
        owner.fill('#rc', 'RC1'); owner.set_input_files('#cf', f); owner.fill('#nin', '12345678901'); owner.set_input_files('#sf', f); owner.click('#kycBtn'); wait(owner, 2000)
        print('1 applied:', 'Waiting for review' in owner.inner_text('#app'))
        owner.evaluate("S.u.done=1;S.classes.push({n:'JSS 1',t:null,term:'First Term',sess:'2026/27',subs:['Maths'],stu:[],parent:{},age:{},sex:{},skill:{},height:{},weight:{},sc:{},st:'Awaiting scores'});save()"); wait(owner)
        open_(owner, '#webed'); owner.click('text=Publish website'); wait(owner, 1200)
        saved_flag = owner.evaluate("async()=>{const m=await GOVApi('/me');return m.state?.u?.sitePublished}")
        assert saved_flag == 1 and 'Unpublish website' in owner.inner_text('#app'), f'publish flag was not saved: {saved_flag}'
        print('0 website publication explicitly saved to API:', saved_flag == 1)
        public_site = page(b, None); open_(public_site, '?school=grace-school#site')
        assert 'Grace School' in public_site.inner_text('#app'), 'query-based public school link did not render the school'
        canonical = public_site.locator('link[rel=canonical]').get_attribute('href')
        assert canonical.endswith('grace-school.privateschools.tech/'), f'public page canonical URL is not host-safe: {canonical}'
        print('0b Azure-safe public website link:', True)
        marketing = page(b, None); open_(marketing, '#landing')
        assert marketing.url.endswith('/landing/') and 'School records your parents can verify' in marketing.locator('h1').inner_text(), 'signed-out app entry did not open the marketing site'
        print('0b1 signed-out app entry opens the marketing site:', True)
        owner.fill('#doc-title-transcript', 'Amina Bello Transcript'); owner.fill('#doc-student-transcript', 'Amina Bello'); owner.fill('#doc-ref-transcript', 'TR-2026-001')
        owner.set_input_files('#doc-file-transcript', {'name': 'amina-transcript.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.7 sample'})
        wait(owner, 1200)
        owner.fill('#doc-title-testimonial', 'Amina Bello Testimonial'); owner.fill('#doc-student-testimonial', 'Amina Bello')
        owner.set_input_files('#doc-file-testimonial', {'name': 'amina-testimonial.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.7 sample'})
        wait(owner, 1200)
        docs = owner.locator('a:has-text("Open GOV verification")')
        doc_link = docs.last.get_attribute('href')
        print('0c owner uploaded testimonial and transcript:', 'Transcript' in owner.inner_text('#app') and 'Testimonial' in owner.inner_text('#app'))
        verified_doc = page(b, None); verified_doc.goto(doc_link); wait(verified_doc)
        verified_doc.click('text=Verify document'); wait(verified_doc, 800)
        print('0d document checker validates transcript code:', 'Amina Bello Transcript' in verified_doc.inner_text('#app'))
        open_(owner, '#team'); owner.fill('#mn', 'Ada Obi'); owner.click('text=Create invite link'); wait(owner)
        link = owner.input_value('#sh input')
        teacher = page(b, None); teacher.goto(link); wait(teacher)
        teacher.fill('#tp', '08030000000'); teacher.evaluate("localStorage.u='teacher'"); teacher.click('text=Continue to sign in'); wait(teacher, 2000)
        print('2 teacher joined on own phone:', teacher.url.endswith('#tdash'), 'Ada' in teacher.inner_text('#app'))
        open_(owner, '#classes'); owner.click('.cl >> text=JSS 1'); wait(owner); owner.select_option('#ct', '0'); wait(owner)
        open_(teacher, '#klass'); teacher.fill('#nst', 'Amina Bello'); teacher.fill('#nph', '08031234567'); teacher.click('text=Add to class register'); wait(teacher)
        teacher.fill('input[aria-label="Maths CA"]', '30'); teacher.press('input[aria-label="Maths CA"]', 'Tab'); teacher.fill('input[aria-label="Maths exam"]', '45'); teacher.press('input[aria-label="Maths exam"]', 'Tab'); wait(teacher)
        teacher.click('text=Submit results to school owner'); wait(teacher)
        admin = page(b, 'boss'); open_(admin, '#login'); admin.evaluate('signInUser()'); wait(admin); admin.evaluate("go('admin')"); wait(admin, 2000)
        print('3 reviewer sees application:', 'Grace School' in admin.inner_text('#app'), '12345678901' in admin.inner_text('#app'))
        admin.click('text=Approve badge'); wait(admin, 2000)
        owner.goto('about:blank'); owner.goto(BASE + '#dashboard'); wait(owner, 2000)
        print('4 badge shown:', 'GOV Verified' in owner.inner_text('#app'))
        owner.click('.cl >> text=JSS 1'); wait(owner); owner.click('text=Approve & sign all'); owner.click('text=Confirm and sign'); wait(owner); owner.click('text=Publish to school portal'); wait(owner, 2500)
        print('5 published with QR:', owner.locator('.qrv svg').count() > 0)
        owner.locator('.qrv a').screenshot(path='/tmp/qr.png'); href = owner.get_attribute('.qrv a', 'href')
        import cv2
        big = cv2.resize(cv2.imread('/tmp/qr.png'), None, fx=4, fy=4, interpolation=cv2.INTER_NEAREST)
        decoded = cv2.QRCodeDetector().detectAndDecode(big)[0]
        print('6 QR decodes to verify link:', decoded == href)
        anyone = page(b, None); anyone.goto(href); wait(anyone, 2000); t = anyone.inner_text('#app')
        print('7 scan shows record:', 'Genuine GOV record' in t, 'Amina Bello' in t, '75' in t)
        open_(anyone, '#portal')
        types = anyone.locator('#lookupType option').all_text_contents()
        anyone.select_option('#lookupType', 'testimonial'); testimonial_mode = anyone.locator('#documentLookup').is_visible() and not anyone.locator('#studentLookup').is_visible()
        anyone.select_option('#lookupType', 'transcript'); transcript_mode = anyone.locator('#documentLookup').is_visible()
        anyone.select_option('#lookupType', 'result')
        print('8a checker offers all document types:', all(x in ' '.join(types) for x in ['Student result', 'Testimonial', 'Transcript']) and testimonial_mode and transcript_mode)
        anyone.select_option('#schoolSelect', 'grace-school'); anyone.fill('#pp', '08031234567'); anyone.fill('#pn', 'Amina Bello'); anyone.select_option('#pc', 'JSS 1'); anyone.select_option('#pt', 'First Term'); anyone.click('text=Find and view report'); wait(anyone, 2000)
        print('8 parent lookup:', anyone.locator('#transcriptResult .qrv svg').count() == 1)
        open_(anyone, '?school=grace-school#sch-admissions'); anyone.fill('#eq_n', 'Mr Ade'); anyone.fill('#eq_p', '08031112222'); anyone.click('text=Send enquiry'); wait(anyone)
        open_(owner, '#admin'); wait(owner); print('9 enquiry reaches owner:', 'Mr Ade' in owner.inner_text('#app'))
        for h in ['#privacy', '#terms', '#help', '#verify-bad']: open_(anyone, h)
        print('errors:', errors); b.close()
finally:
    srv.kill()
