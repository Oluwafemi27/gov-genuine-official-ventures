param location string = resourceGroup().location
param appName string = 'gov'
param functionAppName string
param cosmosAccountName string
param storageAccountName string
param cdnProfileName string = '${appName}-cdn'
param cdnEndpointName string = '${appName}-assets'
// The site's exact origin, e.g. https://gov.example.ng (no path). Several origins may be separated by commas.
param appOrigin string = ''
param entraIssuer string = ''
param entraAudience string = ''
param entraJwksUri string = ''
param entraOwnerUserIds string = ''
param firebaseProjectId string = ''
@secure()
param sentryDsn string = ''
param sentryEnvironment string = 'production'
param maxUploadBytes int = 10485760
param maxStateBytes int = 1800000
param maxSchoolStorageBytes int = 104857600
@secure()
@minLength(32)
param dataSecret string
@secure()
param termiiApiKey string = ''
param termiiSenderId string = 'GOV'
@secure()
param resendApiKey string = ''
param resendFromEmail string = ''
// Optional: origin used in sitemap/canonical URLs when it differs from the first appOrigin.
param siteOrigin string = ''
// Didit hosted NIN and face verification. The workflow must include Nigeria NIN validation and liveness.
@secure()
param diditApiKey string = ''
param diditWorkflowId string = ''
@secure()
param diditWebhookSecret string = ''
param diditCallbackUrl string = ''
// Optional scan reading (OpenOCR container in ocr-service/). Leave empty to accept text PDFs only.
param ocrEndpoint string = ''
@secure()
param ocrKey string = ''
// Edge rate limit per client IP per minute. Mobile carriers in Nigeria share IPs (CGNAT), so keep this generous.
param wafRateLimitPerMinute int = 300
// When true, the Function App only accepts traffic that came through this Front Door profile.
// Only enable after the site is served from Front Door and API_BASE is unset or points at it.
param restrictApiToFrontDoor bool = false

var functionPlanName = '${appName}-plan'
var insightsName = '${appName}-insights'
var cosmosDatabaseName = 'gov'
var cosmosContainerName = 'schools'

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageAccountName
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    // The static website endpoint is the public frontend origin behind Front Door.
    // API secrets and uploaded school assets remain server-side/private.
    allowBlobPublicAccess: true
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

// Browsers upload straight to Blob Storage with a short-lived SAS, so CORS is required.
resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2025-08-01' = {
  parent: storage
  name: 'default'
  properties: {
    cors: { corsRules: [ { allowedOrigins: [ empty(appOrigin) ? '*' : appOrigin ], allowedMethods: [ 'PUT', 'GET', 'HEAD', 'OPTIONS' ], allowedHeaders: [ '*' ], exposedHeaders: [ '*' ], maxAgeInSeconds: 3600 } ] }
    staticWebsite: { enabled: true, indexDocument: 'index.html', errorDocument404Path: 'index.html' }
  }
}

resource assets 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  name: '${storage.name}/default/gov-assets'
  properties: { publicAccess: 'Blob' }
}

resource privateDocs 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  name: '${storage.name}/default/gov-private'
  properties: { publicAccess: 'None' }
}

resource storageLifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  name: '${storage.name}/default'
  properties: {
    policy: {
      rules: [
        {
          enabled: true
          name: 'tier-governance-media'
          type: 'Lifecycle'
          definition: {
            actions: {
              baseBlob: {
                tierToCool: { daysAfterModificationGreaterThan: 90 }
              }
              snapshot: { delete: { daysAfterCreationGreaterThan: 7 } }
              version: { delete: { daysAfterCreationGreaterThan: 30 } }
            }
            filters: { blobTypes: ['blockBlob'], prefixMatch: ['gov-assets/'] }
          }
        }
        {
          // Uploads that were never finalized sit in gov-private/pending/. Remove them after a day.
          enabled: true
          name: 'gov-pending-cleanup'
          type: 'Lifecycle'
          definition: {
            actions: { baseBlob: { delete: { daysAfterModificationGreaterThan: 1 } } }
            filters: { blobTypes: ['blockBlob'], prefixMatch: ['gov-private/pending/'] }
          }
        }
      ]
    }
  }
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: cosmosAccountName
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    locations: [{ locationName: location, failoverPriority: 0 }]
    capabilities: [{ name: 'EnableServerless' }]
  }
}

resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  name: '${cosmos.name}/${cosmosDatabaseName}'
  properties: { resource: { id: cosmosDatabaseName } }
}

resource container 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  name: '${cosmos.name}/${cosmosDatabaseName}/${cosmosContainerName}'
  properties: {
    resource: { id: cosmosContainerName, partitionKey: { paths: ['/id'], kind: 'Hash' }, defaultTtl: -1 }
  }
}

resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: insightsName
  location: location
  kind: 'web'
  properties: { Application_Type: 'web', publicNetworkAccessForIngestion: 'Enabled', publicNetworkAccessForQuery: 'Enabled' }
}

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: functionPlanName
  location: location
  kind: 'functionapp'
  sku: { name: 'Y1', tier: 'Dynamic' }
}

resource functionApp 'Microsoft.Web/sites@2023-12-01' = {
  name: functionAppName
  location: location
  kind: 'functionapp,linux'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'Node|20'
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      ipSecurityRestrictions: restrictApiToFrontDoor ? [
        {
          name: 'AllowFrontDoorOnly'
          priority: 100
          action: 'Allow'
          tag: 'ServiceTag'
          ipAddress: 'AzureFrontDoor.Backend'
          headers: { 'x-azure-fdid': [ cdnProfile.properties.frontDoorId ] }
        }
      ] : []
      appSettings: [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'node' }
        { name: 'AzureWebJobsStorage', value: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=core.windows.net' }
        { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
        { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
        { name: 'COSMOS_DATABASE', value: cosmosDatabaseName }
        { name: 'COSMOS_CONTAINER', value: cosmosContainerName }
        { name: 'COSMOS_KEY', value: cosmos.listKeys().primaryMasterKey }
        { name: 'BLOB_STORAGE_CONNECTION_STRING', value: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=core.windows.net' }
        { name: 'BLOB_CONTAINER', value: 'gov-assets' }
        { name: 'PRIVATE_CONTAINER', value: 'gov-private' }
        { name: 'DATA_SECRET', value: dataSecret }
        { name: 'TERMII_API_KEY', value: termiiApiKey }
        { name: 'TERMII_SENDER_ID', value: termiiSenderId }
        { name: 'RESEND_API_KEY', value: resendApiKey }
        { name: 'RESEND_FROM_EMAIL', value: resendFromEmail }
        { name: 'MAX_UPLOAD_BYTES', value: string(maxUploadBytes) }
        { name: 'MAX_STATE_BYTES', value: string(maxStateBytes) }
        { name: 'MAX_SCHOOL_STORAGE_BYTES', value: string(maxSchoolStorageBytes) }
        { name: 'CDN_BASE_URL', value: 'https://${cdnEndpoint.properties.hostName}/assets' }
        { name: 'APP_ORIGIN', value: appOrigin }
        { name: 'ENTRA_ISSUER', value: entraIssuer }
        { name: 'ENTRA_AUDIENCE', value: entraAudience }
        { name: 'ENTRA_JWKS_URI', value: entraJwksUri }
        { name: 'ENTRA_OWNER_USER_IDS', value: entraOwnerUserIds }
        { name: 'FIREBASE_PROJECT_ID', value: firebaseProjectId }
        { name: 'SITE_ORIGIN', value: siteOrigin }
        { name: 'DIDIT_API_KEY', value: diditApiKey }
        { name: 'DIDIT_WORKFLOW_ID', value: diditWorkflowId }
        { name: 'DIDIT_WEBHOOK_SECRET', value: diditWebhookSecret }
        { name: 'DIDIT_CALLBACK_URL', value: diditCallbackUrl }
        { name: 'OCR_ENDPOINT', value: ocrEndpoint }
        { name: 'OCR_KEY', value: ocrKey }
        { name: 'SENTRY_DSN', value: sentryDsn }
        { name: 'SENTRY_ENVIRONMENT', value: sentryEnvironment }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: insights.properties.ConnectionString }
      ]
    }
  }
}

resource cdnProfile 'Microsoft.Cdn/profiles@2024-02-01' = {
  name: cdnProfileName
  location: 'global'
  sku: { name: 'Standard_AzureFrontDoor' }
}

resource cdnEndpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  name: '${cdnProfile.name}/${cdnEndpointName}'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}



resource apiOriginGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/api'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource apiOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  name: '${apiOriginGroup.name}/function'
  properties: { hostName: functionApp.properties.defaultHostName, originHostHeader: functionApp.properties.defaultHostName, httpPort: 80, httpsPort: 443, priority: 1, weight: 1000, enabledState: 'Enabled' }
}

resource assetOriginGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/assets'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource assetOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  name: '${assetOriginGroup.name}/blob'
  properties: { hostName: replace(replace(storage.properties.primaryEndpoints.blob, 'https://', ''), '/', ''), originHostHeader: replace(replace(storage.properties.primaryEndpoints.blob, 'https://', ''), '/', ''), httpPort: 80, httpsPort: 443, priority: 1, weight: 1000, enabledState: 'Enabled' }
}

resource frontendOriginGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/frontend'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource frontendOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  name: '${frontendOriginGroup.name}/static-website'
  properties: {
    hostName: replace(replace(storage.properties.primaryEndpoints.web, 'https://', ''), '/', '')
    originHostHeader: replace(replace(storage.properties.primaryEndpoints.web, 'https://', ''), '/', '')
    httpPort: 80
    httpsPort: 443
    priority: 1
    weight: 1000
    enabledState: 'Enabled'
  }
}

resource apiRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  name: '${cdnEndpoint.name}/api'
  dependsOn: [apiOrigin]
  properties: { originGroup: { id: apiOriginGroup.id }, supportedProtocols: ['Https'], patternsToMatch: ['/api/*'], forwardingProtocol: 'HttpsOnly', linkToDefaultDomain: 'Enabled', httpsRedirect: 'Enabled' }
}

resource assetRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  name: '${cdnEndpoint.name}/assets'
  dependsOn: [assetOrigin]
  properties: { originGroup: { id: assetOriginGroup.id }, originPath: '/gov-assets/', supportedProtocols: ['Https'], patternsToMatch: ['/assets/*'], forwardingProtocol: 'HttpsOnly', linkToDefaultDomain: 'Enabled', httpsRedirect: 'Enabled', cacheConfiguration: { queryStringCachingBehavior: 'IgnoreQueryString' } }
}

resource frontendRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  name: '${cdnEndpoint.name}/frontend'
  dependsOn: [frontendOrigin]
  properties: {
    originGroup: { id: frontendOriginGroup.id }
    supportedProtocols: ['Https']
    patternsToMatch: ['/*']
    forwardingProtocol: 'HttpsOnly'
    linkToDefaultDomain: 'Enabled'
    httpsRedirect: 'Enabled'
    cacheConfiguration: { queryStringCachingBehavior: 'UseQueryString' }
  }
}


resource wafPolicy 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2022-05-01' = {
  name: '${appName}-waf'
  location: 'global'
  sku: { name: 'Standard_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Prevention' }
    customRules: {
      rules: [
        {
          name: 'GlobalRequestRateLimit'
          enabledState: 'Enabled'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: wafRateLimitPerMinute
          matchConditions: [{ matchVariable: 'RequestUri', operator: 'Contains', matchValue: ['/'] }]
          action: 'Block'
        }
      ]
    }
  }
}

resource wafSecurityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2024-02-01' = {
  name: '${cdnProfile.name}/waf'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: { id: wafPolicy.id }
      associations: [{ domains: [{ id: cdnEndpoint.id }], patternsToMatch: ['/*'] }]
    }
  }
}

output functionAppHost string = functionApp.properties.defaultHostName
output cosmosEndpoint string = cosmos.properties.documentEndpoint
output storageAccount string = storage.name
output cdnHost string = cdnEndpoint.properties.hostName
output frontDoorId string = cdnProfile.properties.frontDoorId
output siteUrl string = 'https://${cdnEndpoint.properties.hostName}'
output diditWebhookUrl string = 'https://${cdnEndpoint.properties.hostName}/api/webhooks/didit'
