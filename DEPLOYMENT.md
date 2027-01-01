# GOV deployment runbook (Azure)

Architecture: Azure Front Door (+WAF) -> static website on Blob Storage (frontend) and Azure Functions (`/api/*`), with Cosmos DB, Blob (`gov-assets` public, `gov-private` private), Application Insights. Auth is Firebase ID tokens verified in the API. Termii (SMS), Resend (transactional email), Didit (KYC) and Sentry are optional integrations. Paystack is connected by each school itself (Fees page), so there is no platform-wide Paystack key.

## 1. Prerequisites
- Azure subscription, `az` CLI (with Bicep), a GitHub repo containing this project.
- Firebase project (Authentication: Google + Email/Password enabled). Note `apiKey`, `projectId`, `authDomain`, `appId`.
- Generate the data secret once and store it safely: `openssl rand -hex 32`. **Never change it** after real data exists.

## 2. Provision infrastructure
```bash
export RG=gov-rg LOCATION=westeurope FUNC=gov-api-6912 COSMOS=govcosmos6912 STORAGE=govstore6912
export DATA_SECRET=<from step 1> FIREBASE_PROJECT_ID=gov-ng-6912 APP_ORIGIN=https://<site-host>
export TERMII_API_KEY=... RESEND_API_KEY=... RESEND_FROM_EMAIL='GOV <updates@your-domain>'
export SENTRY_DSN=...    # whichever you use
export GITHUB_REPO=<owner>/<repo>
./infra/deploy.sh
```
The script runs a what-if, applies `infra/main.bicep`, creates a GitHub OIDC identity and prints the GitHub secrets/variables to set. **Redeploying replaces all Function App settings with what Bicep sets**, so pass every secret each time.

`APP_ORIGIN` must be the exact origin the browser uses (Front Door host `https://<endpoint>.azurefd.net` until a custom domain is attached). Comma-separate several origins.

## 3. Deploy the code
Push to `main`. The workflow runs tests, deploys the Function App, builds the site (`frontend/app/gov-config.js` is generated from repo variables), uploads it to `$web`, purges the Front Door cache and smoke-tests `/api/health` and `/api/public/schools`.

## 4. Post-deploy checklist
1. Firebase console > Authentication > Authorized domains: add the Front Door host and your custom domain.
2. Paystack is per school: each school owner pastes their own secret key on the Fees page, then adds the webhook address shown there (`<api>/paystack/webhook/<school-id>`) in their Paystack dashboard. Remove any old `PAYSTACK_*` app settings.
3. Email (optional): verify the sending domain in Resend, then configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL`. The app emails a welcome when a teacher accepts an invite and “School update” messages for teacher joins, student additions, result submissions, and verification decisions. Messages go only to other members with an email on file.
4. Didit (if used): configure the `DIDIT_WORKFLOW_ID` workflow to validate Nigerian NIN against NIMC and require a successful liveness check; the app only accepts approval when both results are present. Set `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`, and `DIDIT_WEBHOOK_SECRET`, use webhook `https://<site-host>/api/webhooks/didit`, then set repository variable `DIDIT_ENABLED=true`. NIN and face capture happen in Didit; the app does not accept uploaded identity photos.
5. Add the first owner/admin: put their Firebase uid in `ENTRA_OWNER_USER_IDS` (comma-separated) if you use the owner admin view.
6. Custom domain: add it to the Front Door endpoint (CNAME + managed certificate), then update `APP_ORIGIN` and `SITE_ORIGIN` and redeploy.
7. Optional lock-down: once the site and `API_BASE` go through Front Door (leave `API_BASE` unset so the site calls `/api`), redeploy with `restrictApiToFrontDoor=true` so the Function App cannot be hit directly, bypassing the WAF.
8. Smoke test for real: sign up, create a school, upload a logo, publish, open `/?school=<id>#site`, connect a Paystack test key on the Fees page and make a test payment from the student portal.

## 4b. Optional: scan reading (OCR)
Scanned question papers and photos need the OpenOCR container in `ocr-service/` (see `ocr-service/README.md`). After deploying it, set `OCR_ENDPOINT` and `OCR_KEY` on the Function App. Without it, only PDFs with selectable text can be imported.

## 4c. Roles and pages added in this version
- **Bursar:** the owner creates an invite link on the Fees page; the bursar opens it, signs in and lands on `#bursar` (record payments, invoices, payment history, receipts, CSV). The server limits bursars to fees.
- **Student portal:** one portal per school (`?school=<id>#student`) with profile, courses, results, fee statement, online payment and sibling switching.
- **Result templates:** Result design page, `Auto` uses the teal Junior sheet for Nursery to Primary 6 and the navy and gold Senior report for JSS and SS.

## 5. Known limits
- `infra/main.bicep` compiles with Bicep CLI 0.50.24, but still requires an Azure `what-if` and staging deployment in the target subscription.
- `@sentry/node` 11.30.0 requires Node 20.19.0 or later in the Node 20 line; verify the Function App runtime patch meets that minimum.
- Cosmos and storage keys live in Function App settings. Moving them to Key Vault references (or managed identity) is the next hardening step.
- The WAF is Standard tier (custom rate rule only); managed rule sets need Premium.
- `PRIVACY_PROCESS.md` and the DPIA are drafts and need legal review before launch.

## Reference: sign-in troubleshooting
1. `FIREBASE_PROJECT_ID` (Function App) must equal `firebase.projectId` in the generated `frontend/app/gov-config.js`.
2. `APP_ORIGIN` must exactly match the site origin (no path, trailing slash ignored).
3. Firebase Authorized domains must list every serving domain.
4. Google sign-in does not work in WhatsApp/Facebook/Instagram in-app browsers; email and password do.
5. `/api/health` returns 503 `auth_unavailable` when Google's key server is unreachable; the site retries.
