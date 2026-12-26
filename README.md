# GOV — Genuine Official Ventures

GOV is a school-management and verified-result platform for Nigerian schools. School owners manage classes, teachers, student records, score entry, owner approval/signing, printable transcripts, public school websites, and parent result lookup. Teachers submit class results; owners review and publish them; parents can pay securely for result access through Paystack.

## Repository layout

| Path | What it is |
| --- | --- |
| `index.html` | The GOV app shell — UI, routing and boot logic in one file. |
| `gov-design.css` | The design layer. `scripts/inline-design.js` inlines it into `index.html` so the deployed site ships no separate stylesheet. |
| `gov-features.js` | Start-up, session handling and the feature routes. |
| `gov-frontend.js` | The API client and the sign-in wrapper. |
| `gov-cbt.js`, `gov-crm.js`, `gov-bursar.js`, `gov-admin.js`, `gov-templates.js`, `gov-ui.js` | Feature modules. |
| `api/` | Azure Functions API — auth, school documents, payments. |
| `ocr-service/` | OCR service for result sheets. |
| `infra/` | Bicep templates for the Azure resources. |
| `test/` | The test suite. |
| `vendor/` | Third-party browser assets (MSAL, QR code) and the self-hosted webfonts in `vendor/fonts`. |
| `landing/` | **The public marketing site** — a separate React + TypeScript app. |

## The landing site

`landing/` is the public marketing site for GOV. It is a Vite + React + TypeScript app with its own `package.json`, so it does not touch the app build or its tests.

```bash
cd landing
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # type-check + palette guard + production bundle
npm run preview    # serve the production build
```

Sections: hero → platform → roles → capabilities → workflow → product tour → gallery → testimonials → contact → footer.

Each role owns exactly one shade from the GOV palette, assigned in palette order, and no two roles share a shade:

| Role | Shade | Hex |
| --- | --- | --- |
| School Owner | Quetzal Emerald | `#087F55` |
| Teacher | Iridescent Green | `#16A879` |
| Bursar | Tropical Teal | `#087E83` |
| Student | Brilliant Turquoise | `#36C6C5` |
| Parent / Guardian | Crimson Red | `#B92E3A` |
| Visitor | Forest Shadow | `#123D32` |

Golden Olive `#A5A34A` and Deep Jungle `#092B25` are the site-chrome colours. The rule is enforced, not just documented: `landing/src/lib/palette.ts` keeps the order behind a compile-time uniqueness check, and `npm run check:palette` fails the build if a role shade is hardcoded anywhere outside that module. See `landing/README.md` for the full notes.

## Production architecture

The existing single-file UI and visual language are preserved. Production data is no longer stored in browser local storage: the frontend calls an Azure Functions API, which authenticates requests with Microsoft Entra External ID and persists tenant-isolated school documents in Azure Cosmos DB. Paystack checkout is initialized server-side and confirmed through a signed webhook. Sentry captures API failures, Azure Function exceptions, and deployment telemetry. Uploaded logos, covers, staff photos, and gallery media use short-lived Azure Blob SAS URLs with school/year/month partitioned keys and a 10 MiB default size guard and are served through the configured Azure CDN/Front Door host.

The owner administration view is available inside the owner dashboard and is restricted server-side to the configured `ENTRA_OWNER_USER_IDS` list. Anonymous school pages use `?school=<school-id>` and expose only published content; result transcripts are returned only after the API verifies a Paystack-fulfilled PIN.

### How the app and the landing site are arranged

Both are published to the same Azure Storage static website, and the app keeps the origin root:

| Path | Serves |
| --- | --- |
| `/` | The GOV app — sign in, owner and teacher dashboards, `#student`, `#portal`, `#join-…`. |
| `/landing/` | The public marketing site. |
| `/?school=<school-id>` | A school's public website. |

The app has to own the root because public school pages are shared as `origin/?school=<id>#student`; moving them would break links already sent to parents. So the landing site is published under `/landing/`, and a signed-out visitor landing on `/` or `#landing` is redirected there — but only once the app has confirmed the page is published, so a failed site upload falls back to the app's own landing view rather than an empty page. Signed-in people and every shared link type stay in the app.

The landing site is built with a relative base, so the same artefact works at a domain root and under `/landing/`. It links back into the app for sign-in and sign-up; set `VITE_GOV_APP_URL` if the app is hosted on another origin.

Both the app and the landing site self-host Fraunces and Public Sans, so neither depends on `fonts.googleapis.com` at runtime.

## Student portal

`#student` (also reachable from every school website and the result checker) lets a student or parent see a profile and every published report. Sign-in takes the student's full name and the parent/guardian phone on the school register, plus a one-time SMS code when SMS is configured. The API issues an encrypted 30-minute token that the browser keeps in `sessionStorage`; the profile is rebuilt from the school record on each request and never includes unpublished results or the full guardian phone. Routes: `public/student/otp`, `public/student/login`, `public/student/profile`, `public/student/report`.

## Local development

```bash
npm install
cp local.settings.sample.json local.settings.json
npm test
func start
```

Set the public Entra client ID and authority in `gov-config.js` for authenticated browser testing. Keep `local.settings.json` private. Provision Azure resources with `infra/main.bicep`, then configure the remaining secrets listed in `DEPLOYMENT.md`.

The repository intentionally starts with an empty production data store. No prototype browser data is migrated.

## Continuous integration

`.github/workflows/deploy.yml` runs on every pull request and on every push to `main`:

1. **test** — installs dependencies, runs the app test suite, then builds the landing site and runs its palette guard.
2. **deploy** (push to `main` only) — publishes the Azure Function, the app's static files and the landing site to the storage account, then purges the Front Door cache and smoke-tests the API.

Work lands on a branch and goes through a pull request; `main` is the branch that deploys to production.

## Editing the design

`gov-design.css` is the source of truth for the app's design layer. After changing it, run:

```bash
node scripts/inline-design.js
```

That writes the stylesheet into the `<style id="gov-design">` block in `index.html`, which is what actually ships.
