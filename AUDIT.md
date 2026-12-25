# GOV v4 audit and release notes — 18 December 2026

## Verified in this pass

- Chromium 156 browser journey completed with no page errors: owner onboarding, KYC upload, teacher invite and join, class assignment, teacher student registration and scores, reviewer approval, owner signing and publishing, QR generation/decoding, public verification, parent lookup, enquiries, and legal pages.
- Public school websites have an explicit publish state, clean school URLs, public metadata, canonical links, School JSON-LD, robots metadata, and no dashboard link in the public site.
- Public content is server-filtered to published schools and published results. Unpublished schools return no public site state.
- QR codes resolve to live server verification records rather than trusting browser state.
- Public testimonials and transcript/document uploads are supported; transcript output includes PDF/print and SVG/image export controls.
- Owner state writes use server versions and reject stale writes. Teacher writes are restricted to assigned classes and are also version-checked.
- Firebase ID-token verification is supported with Entra fallback. Teacher identity, invite expiry, and single-use invite rules are server-controlled.
- Uploads have MIME/size checks, school-scoped paths, confirmation checks, per-school storage quota enforcement, and authorized individual deletion. School deletion removes associated database records and storage prefixes with retry-safe cleanup tracking.
- Shared rate limiting is supported through the database counter when available, with an in-process fallback. Azure Front Door WAF rate limiting is defined in `infra/main.bicep` and must be enabled by deployment.
- Operational privacy and deletion procedures are documented in `PRIVACY_PROCESS.md`; the risk assessment checklist is in `DATA_PROTECTION_IMPACT_ASSESSMENT.md`.
- `npm test`, JavaScript syntax checks, and the Chromium E2E suite pass in the audit environment.

## Deployment/configuration items still required

1. Deploy and validate `infra/main.bicep` in the target Azure subscription. This sandbox has no Bicep compiler, so run `az bicep build --file infra/main.bicep` or ARM what-if in CI before production deployment.
2. Configure `DATA_SECRET` (32+ random characters), Firebase project ID and token verification settings, Cosmos, Blob, Function App, Front Door, Sentry, Paystack, and optional Termii settings.
3. Configure the Front Door WAF/security-policy association and confirm rate-limit telemetry after deployment. The in-memory limiter is not a substitute for a shared production counter.
4. Configure a custom Front Door domain and DNS. The application can generate the public school path and metadata, but it cannot register a Google domain or Business Profile without owner authorization.
5. Submit the published custom-domain site in Google Search Console and provide a sitemap/robots deployment if required by the chosen hosting topology. Search indexing is external and not immediate.
6. Have a Nigerian data-protection professional review the privacy notice, DPIA, retention schedule, school/parent notices, and controller/processor agreements before launch.

## Known limitations and deliberate boundaries

- Google Business Profile/Maps listings cannot be created silently. The school owner must authenticate, claim/approve the listing, and provide any required Google Business Profile API access.
- Signature, KYC, and other private files should remain behind private Blob/SAS access in production; do not expose storage-account URLs directly.
- Directory queries currently read school records and should be replaced or supplemented with a maintained directory projection at larger scale.
- Existing legacy schools may need re-verification and teacher re-invitation after the server-backed migration.
