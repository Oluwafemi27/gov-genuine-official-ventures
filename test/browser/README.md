Real-browser checks for sign-in and the website editor. They load the real app files from `frontend/app/`; only the Firebase SDK is faked and the server can simulate a cold API.

    npm i -D playwright            # once, plus `npx playwright install chromium`
    node test/browser/server.js &  # serves the site and API on 127.0.0.1:4180
    node test/browser/run.js       # prints PASS/FAIL per scenario (set NO_SANDBOX=1 in containers)

Restart the server between runs: it keeps its database in memory.

CBT, result downloads and public pages (uses `test/dev-server.js`; restart it between runs):

    cd frontend/landing && npm run build && cd ../..
    node test/dev-server.js &
    NO_SANDBOX=1 node test/browser/cbt.js

Result QR codes, sign-off lines, downloads and printing (restart the server between runs; needs python3 with opencv):

    node test/dev-server.js &
    NO_SANDBOX=1 node test/browser/results.js
