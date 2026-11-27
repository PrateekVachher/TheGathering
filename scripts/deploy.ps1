param(
  [Parameter(Mandatory=$true)][string]$Subscription,
  [string]$ResourceGroup = 'rg-thanksgiving-playroom',
  [ValidateSet('westus','westus2','westus3','centralus','eastus','eastus2','southcentralus','northcentralus')][string]$Location = 'westus3',
  [string]$AppName = '',
  [string]$SpeechEndpoint = '',
  [string]$SpeechResourceId = '',
  [string]$StoryEndpoint = '',
  [string]$StoryModel = 'gpt-5.6-luna',
  [string]$CameraManagementKeyHash = '',
  [string]$CameraManagementKeyFile = ''
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
  if($StoryEndpoint -and -not $SpeechResourceId){throw 'Supply the existing Foundry resource ID so the app identity can receive scoped inference access.'}
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
  az bicep build --file (Join-Path $root 'infra\main.bicep') --stdout | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Bicep validation failed.' }
  $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $stage = Join-Path $root ".deploy\package-$stamp"
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  foreach ($name in @('dist','dist-server','assets','public','server.mjs','package.json','package-lock.json')) {
    Copy-Item -LiteralPath (Join-Path $root $name) -Destination $stage -Recurse
  }
  npm ci --omit=dev --ignore-scripts --os=linux --cpu=x64 --libc=glibc --prefix $stage
  if ($LASTEXITCODE -ne 0) { throw 'Production dependency restore failed.' }
  if(-not (Test-Path -LiteralPath (Join-Path $stage 'node_modules\@github\copilot-sdk-linux-x64\package.json'))){throw 'The Linux Copilot SDK runtime was not packaged.'}
  if(-not (Test-Path -LiteralPath (Join-Path $stage 'node_modules\@img\sharp-linux-x64\package.json'))){throw 'The Linux photo preview runtime was not packaged.'}
  $archive = Join-Path $root ".deploy\playroom-$stamp.zip"
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $archive -CompressionLevel Fastest
  $groupExists=az group exists --subscription $Subscription --name $ResourceGroup --output tsv
  if($LASTEXITCODE -ne 0){throw 'Could not verify the deployment resource group.'}
  if($groupExists -ne 'true'){
    az group create --subscription $Subscription --name $ResourceGroup --location $Location --tags application=thanksgiving-playroom | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Resource group creation failed.' }
  }
  if(-not $CameraManagementKeyFile){$CameraManagementKeyFile=Join-Path $root '.deploy\camera-management.json'}
  $requestedCameraHash=$CameraManagementKeyHash
  $remoteCameraHash=''
  if($AppName){
    $currentAppsJson=az webapp list --subscription $Subscription --resource-group $ResourceGroup --output json
    if($LASTEXITCODE -ne 0){throw 'Could not verify existing management ownership.'}
    if(($currentAppsJson | ConvertFrom-Json) | Where-Object {$_.name -eq $AppName}){
      $remoteCameraHash=az webapp config appsettings list --subscription $Subscription --resource-group $ResourceGroup --name $AppName --query "[?name=='CAMERA_MANAGEMENT_KEY_HASH'].value | [0]" --output tsv
      if($LASTEXITCODE -ne 0){throw 'Could not inspect the existing management setting.'}
    }
  }
  $cameraKey=''
  if(Test-Path -LiteralPath $CameraManagementKeyFile){
    $savedCamera=Get-Content -LiteralPath $CameraManagementKeyFile -Raw | ConvertFrom-Json
    if($AppName -and $savedCamera.appName -and $savedCamera.appName -ne $AppName){throw 'This camera management key belongs to a different app. Supply a separate -CameraManagementKeyFile.'}
    $cameraKey=$savedCamera.key
    if(-not $cameraKey -or $cameraKey.Length -lt 32){throw 'The saved camera management key is invalid.'}
    $sha=[Security.Cryptography.SHA256]::Create()
    try {$CameraManagementKeyHash=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($cameraKey)))).Replace('-','').ToLowerInvariant()} finally {$sha.Dispose()}
    if($requestedCameraHash -and $requestedCameraHash -ne $CameraManagementKeyHash){throw 'The supplied hash does not match the saved management key.'}
  }
  if($remoteCameraHash -and $CameraManagementKeyHash -and $remoteCameraHash -ne $CameraManagementKeyHash){throw 'The saved management key does not match this live app. Refusing to rotate ownership during deployment.'}
  if(-not $CameraManagementKeyHash){
    $appsJson=az webapp list --subscription $Subscription --resource-group $ResourceGroup --output json
    if($LASTEXITCODE -ne 0){throw 'Could not verify existing camera ownership.'}
    $apps=@($appsJson | ConvertFrom-Json)
    if(-not $AppName -and $apps.Count){throw 'Supply -AppName when redeploying an existing resource group so its camera management key is preserved.'}
    if($AppName -and ($apps | Where-Object {$_.name -eq $AppName})){
      $CameraManagementKeyHash=az webapp config appsettings list --subscription $Subscription --resource-group $ResourceGroup --name $AppName --query "[?name=='CAMERA_MANAGEMENT_KEY_HASH'].value | [0]" --output tsv
      if($LASTEXITCODE -ne 0){throw 'Could not read the existing camera ownership setting.'}
    }
    if(-not $CameraManagementKeyHash){
      $random=New-Object byte[] 32
      $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
      try {$rng.GetBytes($random)} finally {$rng.Dispose()}
      $cameraKey=[Convert]::ToBase64String($random).TrimEnd('=').Replace('+','-').Replace('/','_')
      $sha=[Security.Cryptography.SHA256]::Create()
      try {$CameraManagementKeyHash=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($cameraKey)))).Replace('-','').ToLowerInvariant()} finally {$sha.Dispose()}
      @{key=$cameraKey;appName=$AppName} | ConvertTo-Json | Set-Content -LiteralPath $CameraManagementKeyFile
    }
  }
  if($CameraManagementKeyHash -notmatch '^[a-f0-9]{64}$'){throw 'Supply a valid camera management SHA-256 hash.'}
  $parameters = @("location=$Location")
  $parameters += "cameraManagementKeyHash=$CameraManagementKeyHash"
  $parameters += "speechEndpoint=$SpeechEndpoint"
  $parameters += "speechResourceId=$SpeechResourceId"
  $parameters += "storyEndpoint=$StoryEndpoint"
  $parameters += "storyModel=$StoryModel"
  if ($AppName) { $parameters += "appName=$AppName" }
  $json = az deployment group create --subscription $Subscription --resource-group $ResourceGroup --name "playroom-$stamp" --template-file (Join-Path $root 'infra\main.bicep') --parameters $parameters --query properties.outputs --output json
  if ($LASTEXITCODE -ne 0) { throw 'Azure deployment failed. Do not silently change region or tier.' }
  $outputs = $json | ConvertFrom-Json
  $name = $outputs.appName.value
  if($cameraKey){
    @{key=$cameraKey;appName=$name;managementUrl="$($outputs.appUrl.value)/camera#manage=$cameraKey";hostUrl="$($outputs.appUrl.value)/#manage=$cameraKey"} | ConvertTo-Json | Set-Content -LiteralPath $CameraManagementKeyFile
  }
  if($SpeechResourceId){
    $principal=$outputs.principalId.value
    $roleJson=az role assignment list --subscription $Subscription --scope $SpeechResourceId --output json
    if($LASTEXITCODE -ne 0){throw 'Could not inspect scoped speech permissions.'}
    $assignments=$roleJson | ConvertFrom-Json
    $existing=$assignments | Where-Object {$_.principalId -eq $principal -and $_.roleDefinitionId.EndsWith('f2dc8367-1007-4938-bd23-fe263f013447')}
    if(-not $existing){
      az role assignment create --subscription $Subscription --assignee-object-id $principal --assignee-principal-type ServicePrincipal --role 'Cognitive Services Speech User' --scope $SpeechResourceId --output none
      if($LASTEXITCODE -ne 0){throw 'Could not grant the new app identity speech access. Existing Foundry configuration was not changed.'}
    }
    if($StoryEndpoint){
      $inference=$assignments | Where-Object {$_.principalId -eq $principal -and $_.roleDefinitionId.EndsWith('5e0bd9bd-7b93-4f28-af87-19fc36ad61bd')}
      if(-not $inference){
        az role assignment create --subscription $Subscription --assignee-object-id $principal --assignee-principal-type ServicePrincipal --role 'Cognitive Services OpenAI User' --scope $SpeechResourceId --output none
        if($LASTEXITCODE -ne 0){throw 'Could not grant the new app identity inference access.'}
      }
    }
  }
  az webapp deploy --subscription $Subscription --resource-group $ResourceGroup --name $name --src-path $archive --type zip --clean true --restart true --timeout 600000
  if ($LASTEXITCODE -ne 0) { throw 'App package deployment failed.' }
  $result = @{ url=$outputs.appUrl.value; appName=$name; resourceGroup=$ResourceGroup; location=$Location; storage=$outputs.storageAccount.value; subscription=$Subscription; artifact=$archive; principalId=$outputs.principalId.value; foundryResourceId=$SpeechResourceId; storyModel=$StoryModel }
  $result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $root '.deploy\deployment.json')
  $result | ConvertTo-Json
} finally {
  Pop-Location
}
