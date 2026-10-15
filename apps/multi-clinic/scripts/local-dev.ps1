param([ValidateSet('start','stop','status')][string]$Action='start',[string]$PostgresBin='C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference='Stop'
$appRoot=Split-Path $PSScriptRoot -Parent
$localRoot=Join-Path $appRoot '.local-dev'
$dataPath=Join-Path $localRoot 'postgres-data'
$pgCtl=Join-Path $PostgresBin 'pg_ctl.exe'
if (!(Test-Path -LiteralPath $pgCtl)) { throw 'PostgreSQL binaries unavailable. Set -PostgresBin to the installed bin directory.' }
if ($Action -eq 'stop') { & $pgCtl -D $dataPath stop -m fast; exit $LASTEXITCODE }
if ($Action -eq 'status') { & $pgCtl -D $dataPath status; exit $LASTEXITCODE }
New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
$envPath=Join-Path $appRoot '.env.local'
if (!(Test-Path -LiteralPath $envPath)) {
 function New-LocalSecret { $bytes=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Fill($bytes); return [Convert]::ToHexString($bytes).ToLowerInvariant() }
 $pgPassword=New-LocalSecret
 $values=[ordered]@{DATABASE_URL="postgresql://clinicai_local:${pgPassword}@127.0.0.1:55432/clinicai_local";APP_ORIGIN='http://public.localhost:3100';PUBLIC_APP_ORIGIN='http://public.localhost:3100';MANAGER_APP_ORIGIN='http://manager.localhost:3100';CLINIC_APP_ORIGIN='http://my.clinic.localhost:3100';AUTH_TRUST_PROXY='false';PATIENT_OTP_PROVIDER='mock';MEDIA_STORAGE_PATH=(Join-Path $localRoot 'media');LOCAL_DEMO_MODE='true';LOCAL_DEMO_PASSWORD='ClinicAI-Local-2026!';LOCAL_DEMO_MFA_SECRET=(New-LocalSecret)}
 foreach ($name in @('SESSION_SECRET','AUTH_RATE_LIMIT_SECRET','PATIENT_PHONE_LOOKUP_SECRET','PATIENT_OTP_HASH_SECRET','PATIENT_SESSION_SECRET','MFA_ENCRYPTION_KEY','PATIENT_PHONE_ENCRYPTION_KEY','CLINICAL_RECORD_ENCRYPTION_KEY')) { $values[$name]=New-LocalSecret }
 $values.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" } | Set-Content -LiteralPath $envPath -Encoding utf8
} else {
 $connectionLine=Get-Content -LiteralPath $envPath | Where-Object { $_ -like 'DATABASE_URL=*' } | Select-Object -First 1
 $connection=[uri]$connectionLine.Substring(13)
 if ($connection.Host -ne '127.0.0.1' -or $connection.Port -ne 55432 -or $connection.AbsolutePath -ne '/clinicai_local') { throw 'Existing .env.local targets another database; refusing to overwrite or provision it.' }
 $pgPassword=[uri]::UnescapeDataString($connection.UserInfo.Split(':',2)[1])
}
if (!(Test-Path -LiteralPath (Join-Path $dataPath 'PG_VERSION'))) {
 $passwordPath=Join-Path $localRoot 'init-password.txt'
 try {
  Set-Content -LiteralPath $passwordPath -Value $pgPassword -Encoding utf8
  & (Join-Path $PostgresBin 'initdb.exe') -D $dataPath -U clinicai_local --auth=scram-sha-256 --pwfile=$passwordPath --encoding=UTF8 --locale=C
  if ($LASTEXITCODE -ne 0) { throw 'Local database initialization failed.' }
 } finally { Remove-Item -LiteralPath $passwordPath -Force -ErrorAction SilentlyContinue }
}
& $pgCtl -D $dataPath status 2>$null
if ($LASTEXITCODE -ne 0) { & $pgCtl -D $dataPath -l (Join-Path $localRoot 'postgres.log') -o '-h 127.0.0.1 -p 55432' -w start; if ($LASTEXITCODE -ne 0) { throw 'Local PostgreSQL failed to start.' } }
$env:PGPASSWORD=$pgPassword
try {
 $exists=& (Join-Path $PostgresBin 'psql.exe') -h 127.0.0.1 -p 55432 -U clinicai_local -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='clinicai_local'"
 if ($exists -ne '1') { & (Join-Path $PostgresBin 'createdb.exe') -h 127.0.0.1 -p 55432 -U clinicai_local clinicai_local; if ($LASTEXITCODE -ne 0) { throw 'Creating isolated local database failed.' } }
} finally { Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue }
Write-Output 'Local PostgreSQL ready on 127.0.0.1:55432. Run db:migrate, local-demo-seed, then npm run dev.'
