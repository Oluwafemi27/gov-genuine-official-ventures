# GOV deployment

GOV is deployed as a static frontend plus an Azure Functions API. The API persists one tenant document per school in Azure Cosmos DB, stores uploaded media in Azure Blob Storage using school/year/month object prefixes, and serves public assets through Azure Front Door/CDN.

## Required Azure resources

1. Storage account with Blob container `gov-assets` and static website enabled for the frontend (`$web`). The static website endpoint is exposed only as a Front Door origin; uploaded school assets remain in the private `gov-assets` container.
2. Cosmos DB for NoSQL account with database `gov` and container `schools`, partition key `/id`.
3. Azure Function App running Node.js 20 on Linux.
4. Azure Front Door Standard/Premium profile with the Function App as the API origin, the Storage Blob endpoint as the asset origin, and the Storage static website endpoint as the frontend origin. Route `/api/*` to Functions, `/assets/*` to Blob Storage, and all other paths to `$web`; enable HTTPS and cache only frontend/immutable asset paths.
5. Application Insights connection string for Function App telemetry.

Blob keys use `{schoolId}/{UTC-year}/{UTC-month}/{randomId}-{safeFilename}`. The API accepts only image MIME types, issues short-lived write SAS tokens, and rejects files over `MAX_UPLOAD_BYTES`. Azure Blob lifecycle management moves inactive blobs to Cool after 90 days and Archive after 365 days; archived assets may require rehydration before access. School report archives are bounded to the most recent 24 snapshots in the current document model, and the API rejects oversized Cosmos documents before writing.

The cost-minimal baseline is Azure Functions Linux Consumption (`Y1`) plus Cosmos DB serverless. This keeps the API at zero allocated compute when idle and scales automatically with traffic. It is a Functions deployment, not a Container App. Front Door, Storage, Application Insights, and Cosmos usage can still incur consumption charges when used.

## Required secrets

Copy `local.settings.sample.json` to a local-only settings file or configure the same names as Function App application settings. Never commit real keys. `COSMOS_KEY`, `PAYSTACK_SECRET_KEY`, `BLOB_STORAGE_CONNECTION_STRING`, and `SENTRY_DSN` are server-only. Entra client configuration is public browser metadata; its signing keys remain Microsoft-managed.

## Microsoft Entra External ID

Create an External ID customer tenant and a single-page application registration. Enable the email/password sign-in method and any required supported social identity providers. Add the Front Door origin plus `http://localhost:7071/` as SPA redirect URIs, and configure the same values in `gov-config.js`. Do not implement password handling in the Function App. The browser uses MSAL; the API validates access tokens against the tenant issuer and JWKS endpoint.

Set `ENTRA_OWNER_USER_IDS` to comma-separated Entra `oid` values allowed to use platform administration endpoints. School ownership and membership are checked server-side using the Entra stable identifier (`oid`/`sub`) stored as `entraUserId`. Phone/SMS is not used as a first-factor flow because Entra External ID does not provide free SMS-first authentication.

## Paystack

Set the Paystack webhook URL to `https://<cdn-host>/api/paystack/webhook`. The webhook handler validates the `x-paystack-signature` HMAC before recording a paid result-access transaction. Browser checkout is initialized by the API; no secret key is sent to the client.

## Local run

```bash
npm install
cp local.settings.sample.json local.settings.json
npm test
func start
```

Set the public Entra values (`entraClientId`, `entraAuthority`, and redirect URIs) in `gov-config.js`; keep Paystack secret, Cosmos key, Blob connection string, and Sentry DSN in Function App settings only. The public school URL format is `https://<frontend-host>/?school=<school-id>#site`; the anonymous API exposes only published school content, while result transcripts require a server-verified paid PIN. Deploy `infra/main.bicep` with `appOrigin`, `entraIssuer`, `entraAudience`, `entraJwksUri`, `entraOwnerUserIds`, `paystackSecretKey`, and `sentryDsn` parameters. After provisioning, upload the repository frontend files to the storage account's `$web` container and keep `apiBase` set to `/api`; the Front Door default domain becomes the frontend host. Start from an empty database: the previous browser mock data is intentionally not migrated.

## Environment variables

For Azure Functions, configure these as Function App application settings. If using Vercel or GitHub Actions for a separate deployment workflow, use the same names and keep the server-only values encrypted.

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `ENTRA_ISSUER` | Server-only | Exact issuer URL accepted for Entra access tokens. |
| `ENTRA_AUDIENCE` | Server-only | API audience, normally the Entra application client ID. |
| `ENTRA_JWKS_URI` | Server-only | Entra tenant JSON Web Key Set endpoint. |
| `ENTRA_OWNER_USER_IDS` | Server-only | Comma-separated Entra `oid` values allowed to use platform administration endpoints. |
| `PAYSTACK_SECRET_KEY` | Server-only | Initializes transactions and validates webhook signatures. |
| `PAYSTACK_PUBLIC_KEY` | Public/browser, optional | Paystack public key if a direct browser Paystack integration is added; the current frontend initializes checkout through the API. |
| `PAYSTACK_CURRENCY` | Non-secret | Defaults to `NGN`. |
| `SENTRY_DSN` | Server-only | Dedicated GOV Sentry Node.js project DSN. |
| `SENTRY_ENVIRONMENT` | Non-secret | Use `production` in Azure. |
| `COSMOS_ENDPOINT` / `COSMOS_KEY` | Server-only | Cosmos DB connection. |
| `BLOB_STORAGE_CONNECTION_STRING` | Server-only | Blob upload SAS generation. |
| `MAX_UPLOAD_BYTES` | Server-only | Maximum upload size in bytes; default is 10 MiB. |
| `MAX_STATE_BYTES` | Server-only | Maximum serialized school document size; default is 1.8 MB to stay below Cosmos document limits. |
| `APP_ORIGIN` | Non-secret | Front Door frontend origin used for CORS and Paystack callback URL. |

Paystack must call `https://<front-door-host>/api/paystack/webhook`. The webhook validates `x-paystack-signature` with `PAYSTACK_SECRET_KEY`; never place that secret in `gov-config.js`, browser code, or a public Vercel variable.
