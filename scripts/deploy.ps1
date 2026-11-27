param(
  [Parameter(Mandatory=$true)][string]$Subscription,
  [string]$ResourceGroup = 'rg-thanksgiving-playroom',
  [ValidateSet('westus','westus2','westus3','centralus','eastus','eastus2','southcentralus','northcentralus')][string]$Location = 'westus3',
  [string]$AppName = '',
  [string]$SpeechEndpoint = '',
  [string]$SpeechResourceId = '',
  [string]$StoryEndpoint = '',
  [string]$StoryModel = 'gpt-5.6-luna'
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
  $archive = Join-Path $root ".deploy\playroom-$stamp.zip"
  Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $archive -CompressionLevel Fastest
  $groupExists=az group exists --subscription $Subscription --name $ResourceGroup --output tsv
  if($LASTEXITCODE -ne 0){throw 'Could not verify the deployment resource group.'}
  if($groupExists -ne 'true'){
    az group create --subscription $Subscription --name $ResourceGroup --location $Location --tags application=thanksgiving-playroom | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Resource group creation failed.' }
  }
  $parameters = @("location=$Location")
  $parameters += "speechEndpoint=$SpeechEndpoint"
  $parameters += "speechResourceId=$SpeechResourceId"
  $parameters += "storyEndpoint=$StoryEndpoint"
  $parameters += "storyModel=$StoryModel"
  if ($AppName) { $parameters += "appName=$AppName" }
  $json = az deployment group create --subscription $Subscription --resource-group $ResourceGroup --name "playroom-$stamp" --template-file (Join-Path $root 'infra\main.bicep') --parameters $parameters --query properties.outputs --output json
  if ($LASTEXITCODE -ne 0) { throw 'Azure deployment failed. Do not silently change region or tier.' }
  $outputs = $json | ConvertFrom-Json
  $name = $outputs.appName.value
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
