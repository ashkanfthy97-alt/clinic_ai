[CmdletBinding()]
param([switch]$StartDockerDesktop)

$ErrorActionPreference = 'Stop'
$appDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$privateDirectory = Join-Path $appDirectory '.local-dev/n8n'
$environmentFile = Join-Path $privateDirectory '.env'
$composeFile = Join-Path $PSScriptRoot 'compose.local.yml'

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Install Docker Desktop with its Linux container engine first.'
}
if ($StartDockerDesktop) {
    & docker desktop start
    if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop did not start. Open Docker Desktop and finish its setup.' }
}
$engineType = & docker info --format '{{.OSType}}'
if ($LASTEXITCODE -ne 0) { throw 'Docker engine is unavailable. Start Docker Desktop, then run this script again.' }
if ($engineType -ne 'linux') { throw 'Switch Docker Desktop to Linux containers first.' }

New-Item -ItemType Directory -Path $privateDirectory -Force | Out-Null
# Restrict the private directory before creating the encryption key; never print it.
$windowsIdentity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
& icacls $privateDirectory /inheritance:r /grant:r "${windowsIdentity}:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict permissions on the private settings directory.' }
if (-not (Test-Path -LiteralPath $environmentFile)) {
    $existingData = & docker volume ls --filter 'name=^clinicai-automation-local_n8n_local_data$' --format '{{.Name}}'
    if ($LASTEXITCODE -ne 0) { throw 'Could not check the existing n8n data volume.' }
    if ($existingData) { throw 'Existing n8n data has no local encryption key file. Restore that original private file; do not generate a replacement key.' }
    $keyBytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($keyBytes) } finally { $random.Dispose() }
    $key = [Convert]::ToBase64String($keyBytes)
    [IO.File]::WriteAllText($environmentFile, "N8N_ENCRYPTION_KEY=$key`n", [Text.UTF8Encoding]::new($false))
    [Array]::Clear($keyBytes, 0, $keyBytes.Length)
    $key = $null
}
if ([IO.File]::ReadAllText($environmentFile) -notmatch '(?m)^N8N_ENCRYPTION_KEY=\S{32,}\s*$') {
    throw 'The private n8n encryption key is missing or invalid. Restore the original private settings file.'
}

& docker compose -f $composeFile config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Local n8n configuration validation failed.' }
& docker compose -f $composeFile up -d --wait --wait-timeout 240
if ($LASTEXITCODE -ne 0) { throw 'n8n did not become ready. Check Docker status and the local n8n guide.' }
Write-Host 'n8n is ready at http://localhost:5678. Create the owner account yourself in that page.'
