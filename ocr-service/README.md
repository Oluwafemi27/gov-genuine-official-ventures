# GOV OCR service (optional)

Reads scanned question papers and photos for the CBT "Upload a test" feature. Without it, only PDFs with selectable text work.

Built on OpenOCR (OpenOCRv2, CPU, ONNX). Not run in Azure Functions because it needs Python and model files, so it runs as a small container.

## Deploy (Azure Container Apps, Cloud Shell)
```bash
cd ocr-service
export RG=gov-rg LOCATION=southafricanorth APP=gov-ocr
export OCR_KEY=$(openssl rand -hex 24)          # keep this, the API needs the same value
az containerapp up -n $APP -g $RG -l $LOCATION --source . --ingress external --target-port 8080 \
  --env-vars OCR_KEY=$OCR_KEY
az containerapp update -n $APP -g $RG --cpu 2 --memory 4Gi --min-replicas 0 --max-replicas 2
export OCR_URL=https://$(az containerapp show -n $APP -g $RG --query properties.configuration.ingress.fqdn -o tsv)
curl $OCR_URL/health
```
Then tell the GOV API about it:
```bash
az functionapp config appsettings set -g $RG -n gov-api-6912 --settings OCR_ENDPOINT=$OCR_URL OCR_KEY=$OCR_KEY
```
`min-replicas 0` keeps cost near zero; the first scan after idle takes about a minute while the container wakes.
