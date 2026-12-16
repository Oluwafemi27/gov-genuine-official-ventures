# GOV deployment

GOV is deployed as a static frontend plus an Azure Functions API. The API persists one tenant document per school in Azure Cosmos DB, stores uploaded media in Azure Blob Storage, and serves public assets through Azure Front Door/CDN.

## Required Azure resources

1. Storage account with Blob container `gov-assets` and static website enabled for the frontend (`$web`). The static website endpoint is exposed only as a Front Door origin; uploaded school assets remain in the private `gov-assets` container.
2. Cosmos DB for NoSQL account with database `gov` and container `schools`, partition key `/id`.
3. Azure Function App running Node.js 20 on Linux.
4. Azure Front Door Standard/Premium profile with the Function App as the API origin, the Storage Blob endpoint as the asset origin, and the Storage static website endpoint as the frontend origin. Route `/api/*` to Functions, `/assets/*` to Blob Storage, and all other paths to `$web`; enable HTTPS and cache only frontend/immutable asset paths.
5. Application Insights connection string for Function App telemetry.

## Required secrets

Copy `local.settings.sample.json` to a local-only settings file or configure the same names as Function App application settings. Never commit real keys. `CLERK_SECRET_KEY`, `PAYSTACK_SECRET_KEY`, and `COSMOS_KEY` are server-only. Only the Clerk publishable key and Paystack public key may be exposed to the browser.

## Clerk

Create a Clerk application, configure the production origins and redirect URLs, and set `CLERK_OWNER_USER_IDS` to the user IDs allowed to access the platform-owner administration endpoints. School owners and teachers are represented by Clerk users; school membership is stored in the school document and checked server-side.

## Paystack

Set the Paystack webhook URL to `https://<cdn-host>/api/paystack/webhook`. The webhook handler validates the `x-paystack-signature` HMAC before recording a paid result-access transaction. Browser checkout is initialized by the API; no secret key is sent to the client.

## Local run

```bash
npm install
cp local.settings.sample.json local.settings.json
npm test
func start
```

Set the public Clerk publishable key in `gov-config.js`; keep the Clerk secret, Paystack secret, Cosmos key, Blob connection string, and Sentry DSN in Function App settings only. The public school URL format is `https://<frontend-host>/?school=<school-id>#site`; the anonymous API exposes only published school content, while result transcripts require a server-verified paid PIN. Deploy `infra/main.bicep` with `appOrigin`, `clerkSecretKey`, `clerkOwnerUserIds`, `paystackSecretKey`, and `sentryDsn` parameters. After provisioning, upload the repository frontend files to the storage account's `$web` container and keep `apiBase` set to `/api`; the Front Door default domain becomes the frontend host. Start from an empty database: the previous browser mock data is intentionally not migrated.
