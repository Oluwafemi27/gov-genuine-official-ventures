# GOV — Genuine Official Ventures

GOV is a school-management and verified-result platform for Nigerian schools. School owners manage classes, teachers, student records, score entry, owner approval/signing, printable transcripts, public school websites, and parent result lookup. Teachers submit class results; owners review and publish them; parents can pay securely for result access through Paystack.

## Production architecture

The existing single-file UI and visual language are preserved. Production data is no longer stored in browser local storage: the frontend calls an Azure Functions API, which authenticates requests with Microsoft Entra External ID and persists tenant-isolated school documents in Azure Cosmos DB. Paystack checkout is initialized server-side and confirmed through a signed webhook. Sentry captures API failures, Azure Function exceptions, and deployment telemetry. Uploaded logos, covers, staff photos, and gallery media use short-lived Azure Blob SAS URLs with school/year/month partitioned keys and a 10 MiB default size guard and are served through the configured Azure CDN/Front Door host.

The owner administration view is available inside the owner dashboard and is restricted server-side to the configured `ENTRA_OWNER_USER_IDS` list. Anonymous school pages use `?school=<school-id>` and expose only published content; result transcripts are returned only after the API verifies a Paystack-fulfilled PIN.

## Local development

```bash
npm install
cp local.settings.sample.json local.settings.json
npm test
func start
```

Set the public Entra client ID and authority in `gov-config.js` for authenticated browser testing. Keep `local.settings.json` private. Provision Azure resources with `infra/main.bicep`, then configure the remaining secrets listed in `DEPLOYMENT.md`.

The repository intentionally starts with an empty production data store. No prototype browser data is migrated.
