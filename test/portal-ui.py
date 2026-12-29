# Run with the dev server up: python3 test/portal-ui.py
src = open('test/ui-smoke.py').read()
head = src.split('\ntry:\n')[0].replace("print('seed state:'", "state['classes'][0].update(pub=1, sc={'0': {'Mathematics': [15, 15, 50], 'English': [12, 14, 45]}}, cm={'0': 'Good work'})\nprint('seed state:'")
exec(head)
print('approve:', str(api('POST', 'platform/verify', {'schoolId': 'ui-school', 'decision': 'approved'}, 'boss'))[:80])
state['classes'][0]['pub'] = 1
v = api('GET', 'me', None, 'owner').get('version')
print('publish:', api('PUT', 'state', {'state': state, 'baseVersion': v}, 'owner').get('version') is not None)
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    s = page(b, None); open_(s, '?school=ui-school#student', 2500)
    s.fill('#stName', 'Ada Obi'); s.fill('#stPhone', '08031234567'); s.click('#stGo'); s.wait_for_timeout(2500)
    x = s.inner_text('.sp-two'); print('ROWS email', x.count('Email Address'), 'guardian', x.count('Parent / Guardian'))
    s.screenshot(path='/tmp/student-profile.png', full_page=True)
    s.click('.sp-quick button:has-text("Results")'); print('RESULTS', s.inner_text('.sp-view[data-tab=Results]')[:120].replace(chr(10), ' '))
    if s.query_selector('text=View report'):
        s.click('text=View report'); s.wait_for_timeout(2500); print('REPORT', s.inner_text('#stReport')[:300].replace(chr(10), ' ')); s.screenshot(path='/tmp/report.png')
    print('errors', errors)
