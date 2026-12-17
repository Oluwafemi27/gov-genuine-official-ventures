param location string = resourceGroup().location
param appName string = 'gov'
param functionAppName string
param cosmosAccountName string
param storageAccountName string
param cdnProfileName string = '${appName}-cdn'
param cdnEndpointName string = '${appName}-assets'
param appOrigin string = ''
param entraIssuer string = ''
param entraAudience string = ''
param entraJwksUri string = ''
param entraOwnerUserIds string = ''
@secure()
param paystackSecretKey string = ''
param paystackCurrency string = 'NGN'
@secure()
param sentryDsn string = ''
param sentryEnvironment string = 'production'
param maxUploadBytes int = 10485760
param maxStateBytes int = 1800000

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
    staticWebsite: {
      enabled: true
      indexDocument: 'index.html'
      errorDocument404Path: 'index.html'
    }
  }
}

resource assets 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  name: '${storage.name}/default/gov-assets'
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
                tierToArchive: { daysAfterModificationGreaterThan: 365 }
              }
              snapshot: { delete: { daysAfterCreationGreaterThan: 7 } }
              version: { delete: { daysAfterCreationGreaterThan: 30 } }
            }
            filters: { blobTypes: ['blockBlob'], prefixMatch: ['gov-assets/'] }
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
    resource: { id: cosmosContainerName, partitionKey: { paths: ['/id'], kind: 'Hash' } }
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
      appSettings: [
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'node' }
        { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
        { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
        { name: 'COSMOS_DATABASE', value: cosmosDatabaseName }
        { name: 'COSMOS_CONTAINER', value: cosmosContainerName }
        { name: 'COSMOS_KEY', value: cosmos.listKeys().primaryMasterKey }
        { name: 'BLOB_STORAGE_CONNECTION_STRING', value: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=core.windows.net' }
        { name: 'BLOB_CONTAINER', value: 'gov-assets' }
        { name: 'MAX_UPLOAD_BYTES', value: string(maxUploadBytes) }
        { name: 'MAX_STATE_BYTES', value: string(maxStateBytes) }
        { name: 'CDN_BASE_URL', value: 'https://${cdnEndpoint.properties.hostName}/assets' }
        { name: 'APP_ORIGIN', value: appOrigin }
        { name: 'ENTRA_ISSUER', value: entraIssuer }
        { name: 'ENTRA_AUDIENCE', value: entraAudience }
        { name: 'ENTRA_JWKS_URI', value: entraJwksUri }
        { name: 'ENTRA_OWNER_USER_IDS', value: entraOwnerUserIds }
        { name: 'PAYSTACK_SECRET_KEY', value: paystackSecretKey }
        { name: 'PAYSTACK_CURRENCY', value: paystackCurrency }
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
  sku: { name: 'Standard_Microsoft' }
}

resource cdnEndpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  name: '${cdnProfile.name}/${cdnEndpointName}'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}



resource apiOriginGroup 'Microsoft.Cdn/profiles/afdEndpoints/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/${cdnEndpoint.name}/api'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource apiOrigin 'Microsoft.Cdn/profiles/afdEndpoints/originGroups/origins@2024-02-01' = {
  name: '${apiOriginGroup.name}/function'
  properties: { hostName: functionApp.properties.defaultHostName, originHostHeader: functionApp.properties.defaultHostName, httpPort: 80, httpsPort: 443, priority: 1, weight: 1000, enabledState: 'Enabled' }
}

resource assetOriginGroup 'Microsoft.Cdn/profiles/afdEndpoints/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/${cdnEndpoint.name}/assets'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource assetOrigin 'Microsoft.Cdn/profiles/afdEndpoints/originGroups/origins@2024-02-01' = {
  name: '${assetOriginGroup.name}/blob'
  properties: { hostName: replace(replace(storage.properties.primaryEndpoints.blob, 'https://', ''), '/', ''), originHostHeader: replace(replace(storage.properties.primaryEndpoints.blob, 'https://', ''), '/', ''), originPath: '/gov-assets', httpPort: 80, httpsPort: 443, priority: 1, weight: 1000, enabledState: 'Enabled' }
}

resource frontendOriginGroup 'Microsoft.Cdn/profiles/afdEndpoints/originGroups@2024-02-01' = {
  name: '${cdnProfile.name}/${cdnEndpoint.name}/frontend'
  properties: { loadBalancingSettings: { sampleSize: 4, successfulSamplesRequired: 2 } }
}

resource frontendOrigin 'Microsoft.Cdn/profiles/afdEndpoints/originGroups/origins@2024-02-01' = {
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
  properties: { originGroup: { id: assetOriginGroup.id }, supportedProtocols: ['Https'], patternsToMatch: ['/assets/*'], forwardingProtocol: 'HttpsOnly', linkToDefaultDomain: 'Enabled', httpsRedirect: 'Enabled', cacheConfiguration: { queryStringCachingBehavior: 'IgnoreQueryString' } }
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

output functionAppHost string = functionApp.properties.defaultHostName
output cosmosEndpoint string = cosmos.properties.documentEndpoint
output storageAccount string = storage.name
output cdnHost string = cdnEndpoint.properties.hostName
