[CmdletBinding()]
param([string]$Voice = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$content = Get-Content (Join-Path $root 'src\games\spelling\content.ts') -Raw
$words = [regex]::Matches($content, '(?m)^\s*"([^|"]+)\|[^"\r\n]+",\r?$')
if ($words.Count -lt 48) { throw 'Expected at least 48 reviewed spelling entries.' }
$destination = Join-Path $root 'assets\spelling'
New-Item $destination -ItemType Directory -Force | Out-Null
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$english = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'en-US' })
if ($Voice) { $synth.SelectVoice($Voice) }
elseif ($english.Count -gt 0) { $synth.SelectVoice($english[0].VoiceInfo.Name) }
else { throw 'No installed US English SAPI voice. Install nothing globally; use the documented moderator fallback.' }
$synth.Rate = -2
$synth.Volume = 100
$review = @()
try {
  foreach ($match in $words) {
    $word = $match.Groups[1].Value
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("thanksgiving-spelling-v1:$word"))).Replace('-', '').ToLowerInvariant().Substring(0, 20) }
    finally { $sha.Dispose() }
    $file = Join-Path $destination "$hash.wav"
    $synth.SetOutputToWaveFile($file)
    $synth.Speak($word)
    $synth.SetOutputToNull()
    $bytes = [IO.File]::ReadAllBytes($file)
    if ($bytes.Length -lt 2048 -or [Text.Encoding]::ASCII.GetString($bytes, 0, 4) -ne 'RIFF' -or [Text.Encoding]::ASCII.GetString($bytes, 8, 4) -ne 'WAVE') { throw "Invalid pronunciation audio: $hash" }
    $review += [pscustomobject]@{ id = $hash; voice = $synth.Voice.Name; bytes = $bytes.Length; format = 'RIFF/WAVE'; textReview = 'Single unambiguous English word; definition and blanked example curated in content.ts'; audioReview = 'SAPI output structurally verified; listening review recommended before event' }
  }
}
finally { $synth.Dispose() }
$review | ConvertTo-Json -Depth 3 | Set-Content (Join-Path $destination 'review.json') -Encoding UTF8
Write-Output "Prepared and structurally verified $($review.Count) opaque-name pronunciation WAV files in assets\spelling."
