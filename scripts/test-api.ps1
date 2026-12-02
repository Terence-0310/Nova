# End-to-end API test with the Postman collection (newman). Never touches nova_dev.
#   1. recreate nova_api_test with the full demo data (seed-db.ps1 -Reset -Database nova_api_test)
#   2. start Mailpit and empty its inbox (verification emails are really sent over SMTP)
#   3. build and start the backend on port 18080 against nova_api_test
#   4. run backend/postman/Nova-API.postman_collection.json with newman, then stop the backend
#
#   .\scripts\test-api.ps1                 -> full run
#   .\scripts\test-api.ps1 -SkipBuild      -> reuse backend/target/*.jar
#   .\scripts\test-api.ps1 -SkipSeed       -> reuse the current nova_api_test (it must hold the demo data)
param([switch]$SkipBuild, [switch]$SkipSeed, [int]$Port = 18080)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

$backend = Join-Path $NovaRoot 'backend'
$jar = Join-Path $backend 'target/nova-backend-0.1.0-SNAPSHOT.jar'
$mailpit = 'http://127.0.0.1:8026'
$log = Join-Path $backend 'target/test-api-app.log'

if (-not $SkipSeed) {
    Write-Step "Recreating nova_api_test with the demo data"
    & "$PSScriptRoot\seed-db.ps1" -Reset -Database nova_api_test
}

Write-Step "Starting Mailpit and emptying its inbox"
$prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
docker compose --profile mail up -d mailpit 2>&1 | Out-Null
$ErrorActionPreference = $prev
for ($i = 0; $i -lt 20; $i++) {
    try { Invoke-RestMethod -Method Delete "$mailpit/api/v1/messages" | Out-Null; break } catch { Start-Sleep -Milliseconds 500 }
}

if (-not $SkipBuild) {
    Write-Step "Building the backend"
    Push-Location $backend
    try {
        & mvn -B -q package -DskipTests
        if ($LASTEXITCODE -ne 0) { throw "Backend build failed" }
    } finally { Pop-Location }
}
if (-not (Test-Path $jar)) { throw "Missing $jar (run without -SkipBuild)" }
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { throw "Port $Port is already in use" }

Write-Step "Starting the backend on port $Port against nova_api_test"
$env:NOVA_API_DB = 'nova_api_test'
$env:NOVA_API_PORT = "$Port"
# Always the local Mailpit, even if .env points at a real SMTP server: the collection registers fake
# @example.com users and must never send real email. (Environment variables override .env values.)
$mailEnv = @{ NOVA_MAIL_TRANSPORT = 'smtp'; NOVA_MAIL_HOST = '127.0.0.1'; NOVA_MAIL_PORT = '1026';
              NOVA_MAIL_SSL = 'false'; NOVA_MAIL_STARTTLS = 'false'; NOVA_MAIL_AUTH = 'false';
              NOVA_MAIL_USERNAME = ''; NOVA_MAIL_PASSWORD = ''; NOVA_MAIL_FROM = 'no-reply@nova.local' }
foreach ($k in $mailEnv.Keys) { Set-Item "Env:$k" $mailEnv[$k] }
# Relative jar path on purpose: Windows PowerShell 5.1 mangles non-ASCII characters (the project lives
# under "Thiết bị di động") in Start-Process arguments, while the working directory is passed intact.
$app = Start-Process java -ArgumentList @('-jar', 'target/nova-backend-0.1.0-SNAPSHOT.jar') -WorkingDirectory $backend -PassThru -NoNewWindow `
    -RedirectStandardOutput $log -RedirectStandardError "$log.err"
try {
    $ready = $false
    for ($i = 0; $i -lt 60 -and -not $app.HasExited; $i++) {
        try { if ((Invoke-RestMethod "http://localhost:$Port/actuator/health").status -eq 'UP') { $ready = $true; break } } catch { }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "Backend did not start; see $log" }

    Write-Step "Running the Postman collection (newman)"
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & npx -y newman@6.2.1 run (Join-Path $backend 'postman/Nova-API.postman_collection.json') `
        -e (Join-Path $backend 'postman/Nova-local.postman_environment.json') `
        --env-var "baseUrl=http://localhost:$Port" --color off
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
} finally {
    Write-Step "Stopping the backend"
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
    Remove-Item Env:NOVA_API_DB, Env:NOVA_API_PORT -ErrorAction SilentlyContinue
    foreach ($k in $mailEnv.Keys) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
}
if ($code -ne 0) { throw "Postman collection failed (exit $code). App log: $log" }
Write-Host "API tests passed." -ForegroundColor Green
