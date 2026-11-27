param location string = 'westus3'
param appName string = 'gathering-${uniqueString(resourceGroup().id)}'
param speechEndpoint string = ''
param speechResourceId string = ''
param storyEndpoint string = ''
param storyModel string = 'gpt-5.6-luna'
@secure()
@minLength(64)
@maxLength(64)
param cameraManagementKeyHash string
var storageName = 'gather${uniqueString(resourceGroup().id)}'

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${appName}-plan'
  location: location
  kind: 'linux'
  sku: {
    name: 'B1'
    tier: 'Basic'
    capacity: 1
  }
  properties: { reserved: true }
}
resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    accessTier: 'Hot'
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
  }
}
resource blobs 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}
resource rooms 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobs
  name: 'rooms'
  properties: { publicAccess: 'None' }
}
resource cameraPhotos 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobs
  name: 'camera-photos'
  properties: { publicAccess: 'None' }
}
resource expiry 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    policy: {
      rules: [{
        name: 'expire-party-room-snapshots'
        enabled: true
        type: 'Lifecycle'
        definition: {
          filters: {
            blobTypes: ['blockBlob']
            prefixMatch: ['rooms/rooms/']
          }
          actions: {
            baseBlob: { delete: { daysAfterModificationGreaterThan: 2 } }
          }
        }
      }]
    }
  }
}
resource app 'Microsoft.Web/sites@2023-12-01' = {
  name: appName
  location: location
  kind: 'app,linux'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: true
    siteConfig: {
      linuxFxVersion: 'NODE|24-lts'
      appCommandLine: 'node server.mjs'
      alwaysOn: true
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      healthCheckPath: '/health'
      appSettings: [
        { name: 'NODE_ENV', value: 'production' }
        { name: 'AZURE_SPEECH_ENDPOINT', value: speechEndpoint }
        { name: 'AZURE_SPEECH_RESOURCE_ID', value: speechResourceId }
        { name: 'AZURE_STORY_ENDPOINT', value: storyEndpoint }
        { name: 'AZURE_STORY_MODEL', value: storyModel }
        { name: 'CAMERA_MANAGEMENT_KEY_HASH', value: cameraManagementKeyHash }
        { name: 'AZURE_STORAGE_ACCOUNT_URL', value: storage.properties.primaryEndpoints.blob }
        { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
        { name: 'SCM_DO_BUILD_DURING_DEPLOYMENT', value: 'false' }
        { name: 'WEBSITE_HTTPLOGGING_RETENTION_DAYS', value: '3' }
      ]
    }
  }
}
resource blobAccess 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: storage
  name: guid(storage.id, app.id, 'blob-room-writer')
  properties: {
    principalId: app.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', 'ba92f5b4-2d11-453d-a403-e96b0029c9fe')
  }
}
output appName string = app.name
output appUrl string = 'https://${app.properties.defaultHostName}'
output storageAccount string = storage.name
output resourceGroup string = resourceGroup().name
output principalId string = app.identity.principalId
