#!/usr/bin/env bash
# One-shot Azure provisioning for GOV. Run from the repo root in Azure Cloud Shell or any shell with `az` logged in.
#   export RG=gov-rg LOCATION=westeurope FUNC=gov-api-6912 COSMOS=govcosmos6912 STORAGE=govstore6912
#   export DATA_SECRET=...   # REQUIRED, 32+ chars, generate once with: openssl rand -hex 32 . Never change it later.
#   export FIREBASE_PROJECT_ID=gov-ng-6912 APP_ORIGIN=https://your-domain
#   export GITHUB_REPO=Oluwafemi27/<repo>      # optional: sets up GitHub OIDC deploy access
#   ./infra/deploy.sh
set -euo pipefail
: "${RG:?}" "${LOCATION:?}" "${FUNC:?}" "${COSMOS:?}" "${STORAGE:?}" "${DATA_SECRET:?Set DATA_SECRET (32+ chars) and keep it. Changing it later breaks tokens/encrypted data}"
[ ${#DATA_SECRET} -ge 32 ] || { echo "DATA_SECRET must be at least 32 characters"; exit 1; }
# A redeploy REPLACES the Function App settings with what Bicep sets, so pass every secret you use, every time.
for v in TERMII_API_KEY SENTRY_DSN DIDIT_API_KEY DIDIT_WEBHOOK_SECRET OCR_KEY RESEND_API_KEY RESEND_FROM_EMAIL; do [ -n "${!v:-}" ] || echo "note: $v is empty, that feature stays off (and any value set earlier in the portal is cleared)"; done

az group create -n "$RG" -l "$LOCATION" -o none
echo "== what-if =="; az deployment group what-if -g "$RG" -f infra/main.bicep --no-pretty-print -p \
  functionAppName="$FUNC" cosmosAccountName="$COSMOS" storageAccountName="$STORAGE" dataSecret="$DATA_SECRET" \
  appOrigin="${APP_ORIGIN:-}" firebaseProjectId="${FIREBASE_PROJECT_ID:-}" \
  termiiApiKey="${TERMII_API_KEY:-}" resendApiKey="${RESEND_API_KEY:-}" resendFromEmail="${RESEND_FROM_EMAIL:-}" sentryDsn="${SENTRY_DSN:-}" diditApiKey="${DIDIT_API_KEY:-}" \
  diditWorkflowId="${DIDIT_WORKFLOW_ID:-}" diditWebhookSecret="${DIDIT_WEBHOOK_SECRET:-}" ocrEndpoint="${OCR_ENDPOINT:-}" ocrKey="${OCR_KEY:-}" >/dev/null
read -rp "What-if passed. Apply? [y/N] " ok; [ "$ok" = y ] || exit 0
OUT=$(az deployment group create -g "$RG" -f infra/main.bicep --query properties.outputs -o json -p \
  functionAppName="$FUNC" cosmosAccountName="$COSMOS" storageAccountName="$STORAGE" dataSecret="$DATA_SECRET" \
  appOrigin="${APP_ORIGIN:-}" firebaseProjectId="${FIREBASE_PROJECT_ID:-}" \
  termiiApiKey="${TERMII_API_KEY:-}" resendApiKey="${RESEND_API_KEY:-}" resendFromEmail="${RESEND_FROM_EMAIL:-}" sentryDsn="${SENTRY_DSN:-}" diditApiKey="${DIDIT_API_KEY:-}" \
  diditWorkflowId="${DIDIT_WORKFLOW_ID:-}" diditWebhookSecret="${DIDIT_WEBHOOK_SECRET:-}" ocrEndpoint="${OCR_ENDPOINT:-}" ocrKey="${OCR_KEY:-}")
echo "$OUT" | python3 -c 'import json,sys; [print(f"{k}: {v[\"value\"]}") for k,v in json.load(sys.stdin).items()]'

if [ -n "${GITHUB_REPO:-}" ]; then
  SUB=$(az account show --query id -o tsv); TENANT=$(az account show --query tenantId -o tsv)
  APPID=$(az ad app create --display-name "gov-github-deploy" --query appId -o tsv)
  az ad sp create --id "$APPID" -o none
  az ad app federated-credential create --id "$APPID" --parameters "{\"name\":\"github-main\",\"issuer\":\"https://token.actions.githubusercontent.com\",\"subject\":\"repo:${GITHUB_REPO}:ref:refs/heads/main\",\"audiences\":[\"api://AzureADTokenExchange\"]}" -o none
  RGID=$(az group show -n "$RG" --query id -o tsv)
  az role assignment create --assignee "$APPID" --role Contributor --scope "$RGID" -o none
  az role assignment create --assignee "$APPID" --role "Storage Blob Data Contributor" --scope "$RGID" -o none
  echo; echo "GitHub > Settings > Secrets and variables > Actions"
  echo "  Secrets:   AZURE_CLIENT_ID=$APPID  AZURE_TENANT_ID=$TENANT  AZURE_SUBSCRIPTION_ID=$SUB"
  echo "  Variables: AZURE_FUNCTION_APP_NAME=$FUNC  AZURE_STORAGE_ACCOUNT=$STORAGE  SITE_URL=$(echo "$OUT" | python3 -c 'import json,sys;print(json.load(sys.stdin)["siteUrl"]["value"])')"
  echo "             FIREBASE_API_KEY FIREBASE_PROJECT_ID FIREBASE_AUTH_DOMAIN FIREBASE_APP_ID  (from your Firebase web app)"
  echo "             AZURE_RESOURCE_GROUP=$RG FRONT_DOOR_PROFILE=gov-cdn   (enables cache purge after each deploy)"
fi
