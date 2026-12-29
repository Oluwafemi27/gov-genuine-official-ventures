# GOV full application audit and improvement roadmap

The most urgent defect was a broken school-location flow: the KYC screen called `captureLocation()` but the loaded scripts did not define it. That handler is now implemented. The server validates coordinates, accuracy and freshness, but GOV still needs browser-level verification, stronger abuse controls and complete file-retention handling before a production launch.

## What the app already does

GOV has owner and teacher dashboards, class assignment, student registers, score entry, result submission and owner review, public school pages, parent result lookup, QR verification, enquiry capture and optional paid result PINs. The teacher-owner fixes from the earlier audit remain in place, including multi-class access, conflict detection on concurrent edits, server-side score validation, correction notes and teacher notices.

The public API returns published school material and single-student reports rather than exposing whole class registers. The QR check reads the live record, so unpublishing a result invalidates its public verification link.

## Fixes made in this pass

### Location capture now works in the KYC screen

The KYC page had a button calling a nonexistent JavaScript function. I added `window.captureLocation` in `frontend/app/gov-features.js`. The function requests a fix only after the user taps the button. It handles insecure pages, missing browser support, denied permission, unavailable location, timeouts and inaccurate readings. It asks for a high-accuracy fix, disables cached positions, requires accuracy of 300 metres or better, and saves the browser-reported timestamp with the coordinates.

The API independently rejects out-of-range coordinates, accuracy worse than 300 metres, evidence older than 10 minutes, timestamps more than two minutes in the future, and submissions without a school address or city. This is evidence for a person to compare against the school address. It is not cryptographic proof of physical presence; a reviewer must still inspect the pin and documents.

Geolocation is available only in secure contexts and requires user permission. The browser may also block it through policy settings. [1] [2] When GOV runs inside Android WebView, the native host application must grant location permission for the web origin. The web page cannot change that native setting, so the new error guidance tells users to enable permission or open GOV in Chrome. [3]

A static regression check now ensures the KYC button has a handler and that the request does not reuse a cached fix. The UI journey itself still needs Chromium-based E2E coverage.

### School deletion removes associated database records

The school deletion route previously removed the school, enquiry and QR-verification records, but left payment and OTP records. It now tags OTP records with their school ID and deletes them with those other school records. A regression test confirms that deletion removes the related records without touching another school’s records.

Blob objects are still not deleted. This includes KYC files and school media. A production-ready deletion flow needs a blob cleanup operation and a documented retention policy. The deletion path is sequential rather than transactional, so a partial storage failure should be logged and retried.

### Server-side telemetry dependencies updated

The production dependency audit reported 20 moderate advisories through the old Sentry Node SDK and its OpenTelemetry dependencies. The project now uses `@sentry/node` 11.28.0. On 17 December 2026, `npm audit --omit=dev` reported zero vulnerabilities.

Sentry 11.28.0 requires Node 20.19.0 or later in the Node 20 line. The infrastructure template selects `Node|20` without pinning a patch release, so confirm the deployed Azure runtime meets that minimum or move the Function App to a supported runtime before release.

## Verification results

`npm test` passes with 18 Node test cases and no failures. It also runs JavaScript syntax checks and the static HTML/location-handler check. Coverage includes teacher-owner permissions and concurrency, result validation, publication rules, KYC coordinates and freshness, parent SMS lookup, enquiries, QR verification and school deletion.

The browser E2E script could not run because Playwright Chromium is not installed in this environment. The script stopped before opening the app. No live Azure, Cosmos DB, Microsoft Entra, Blob Storage, Paystack or Termii environment was available, so staging integration remains untested.

## Remaining release risks

| Priority | Finding | Why it matters | Recommended action |
|---|---|---|---|
| P0 | Browser E2E and Android WebView behavior are unverified | Static tests cannot confirm the location prompt, upload flow, layout, or owner/teacher journeys in a real browser. | Add Chromium to CI and run the E2E journey on every change. Test HTTPS, permission granted/denied, poor accuracy, timeout and the Android app host’s WebView permission callback. |
| P0 | Rate limiting is in-memory and per Function instance | `api/service.js` explicitly calls its limiter best-effort. It resets on restart and does not coordinate across scaled-out Azure instances, weakening OTP and lookup throttles. | Enforce shared limits at Front Door WAF or API Management. Keep server-side limits as a secondary layer and test with multiple instances. |
| P0 | Upload size relies on a caller-supplied size | `assets/upload-url` checks `body.size`, then issues a write SAS. A modified client can claim a smaller size and upload a larger object. | Verify uploaded content length and signature server-side before it is accepted. Apply per-file and per-school quotas, and reject type mismatches after upload. |
| P0 | School deletion still leaves Blob Storage objects | Database records are cleaned, but the API has no public/private blob deletion operation. KYC documents and school media can outlive the account. | Add a school-scoped cleanup job for public and private containers, record completion/failure, retry safely, and publish a retention schedule before launch. |
| P0 | Student and identity data need a complete privacy process | The product stores student records and owner identity evidence, including NIN/BVN inputs. The NDPC’s 2025 implementation directive covers privacy notices, security, rights processes and DPIAs for high-risk processing and vulnerable data subjects. [4] [5] | Complete a DPIA with Nigerian privacy counsel. Define data minimization, consent/guardian notice, retention, access/correction/export and deletion procedures. Restrict reviewer access and log every KYC view or decision. |
| P1 | Accessibility has no automated release gate | The KYC status message is now announced to assistive technology, but there is no project-level automated or documented manual accessibility review. | Test the core owner, teacher and guardian tasks against WCAG 2.2 AA, including keyboard access, focus, contrast, labels and status messages. WCAG 2.2 sets a 24-by-24 CSS-pixel minimum target size in many cases. [6] |
| P1 | No offline or reconnect-safe workflow is present | The app depends on the API for normal use. Teachers in weak-connectivity schools can lose progress or be blocked from recording results. | Add a PWA shell and explicitly offline-safe drafts, then queue sync with visible conflict handling. Do not cache identity documents or sensitive student reports by default. Service workers support cache strategies, but background sync is browser-dependent. [7] |
| P1 | Location review is manual and address matching is coarse | The server checks that an address or city exists, not that the entered address matches the GPS coordinates. | Show reviewers a map, accuracy radius, capture time, normalized address and a checklist. Keep manual approval. Treat a GPS point as supporting evidence, not proof. |

## Roadmap to make GOV substantially better

“20 times better” is best treated as an outcome target, not a claim. GOV should reduce school administration, make parent access reliable on basic phones and weak networks, and improve the quality of records without increasing exposure of children’s data.

| Sequence | Product investment | First useful release | How to measure the result |
|---|---|---|---|
| 0–30 days | Release hardening | Close the P0 controls above. Put KYC, teacher submission, owner correction and publishing journeys into automated browser tests. | CI pass rate; successful KYC completion; upload rejection rate; support incidents; deletion completion. |
| 0–30 days | Guardian access | Make a small-screen guardian page for results, attendance summaries, notices and contact details. Provide SMS links and a low-data view. | Parent lookup completion, median time to find a result, failed OTP rate and repeat support requests. |
| 30–60 days | Low-connectivity mode | Cache the app shell and save drafts locally with clear “not synced” status. Resume uploads and reconcile concurrent edits after reconnect. | Draft-loss rate, sync-conflict rate, completion time on slow connections and user-reported data loss. |
| 30–60 days | Daily operations | Add daily attendance with a clear present/absent register, late-arrival notes and guardian notifications. Add a simple timetable and term calendar. | Attendance completion by class, late/missing register rate, and time teachers spend on roll call. |
| 30–60 days | Parent communication | Add opt-in, template-based notices for absence, result release and school events. Offer SMS first and add WhatsApp or email only after consent, delivery and cost controls are defined. | Delivery success, opt-outs, response time and monthly cost per active school. |
| 60–90 days | Actionable learning reports | Show subject-level progress across terms, missing assessments and students needing teacher follow-up. Let teachers add a private intervention note and review it later. | Time to identify missing work, number of completed follow-ups and term-to-term score completeness. Avoid automated high-stakes decisions. |
| 60–90 days | School operations | Add admission enquiries to a simple pipeline, fee schedules and receipts, document exports, and clear role permissions for bursars and administrators. | Enquiry response time, fee reconciliation effort, unresolved payment cases and active staff roles per school. |
| 60–90 days | Language and accessibility | Add Hausa, Yoruba and Igbo interface options after validating translations with local educators. Keep screen-reader labels, larger tap targets and low-literacy wording in every language. | Task completion by language, accessibility audit findings, and support requests caused by unclear labels. |

UNESCO’s low-connectivity practice points to mobile-friendly and low-bandwidth delivery as a way to widen participation where connectivity is limited. [8] For GOV, offline capture should come before richer dashboards because the current app is an online-first portal, and data-entry reliability is the prerequisite for useful analytics.

## Suggested delivery order

1. Put the app in a Chromium CI job and add permission-state tests for the KYC workflow. Test Android WebView separately in the native host app.
2. Close upload, rate-limit and Blob deletion gaps. Add reviewer audit records for access to identity files and decisions.
3. Complete privacy notices, DPIA and retention/deletion design for student and identity data.
4. Pilot a guardian view and offline-safe drafts with a small group of schools. Measure failures and time saved before adding more modules.
5. Add daily attendance and progress reporting only after the pilot confirms that schools can reliably capture and sync data.

## Research references

[1]: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API "MDN Geolocation API"
[2]: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition "MDN getCurrentPosition"
[3]: https://developer.android.com/reference/android/webkit/GeolocationPermissions "Android WebKit geolocation permissions"
[4]: https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf "Nigeria Data Protection Act General Application and Implementation Directive 2025"
[5]: https://ndpc.gov.ng/ndpc-educates-private-schools-on-protecting-sensitive-data-of-young-nigerians/ "NDPC guidance for private schools on young people’s data"
[6]: https://www.w3.org/TR/WCAG22/ "W3C Web Content Accessibility Guidelines 2.2"
[7]: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation "MDN PWA offline and background operation"
[8]: https://www.unesco.org/sdg4education2030/en/knowledge-hub/breaking-barriers-through-low-connectivity-learning-expanding-education-access-fragile-contexts "UNESCO low-connectivity learning practice"
