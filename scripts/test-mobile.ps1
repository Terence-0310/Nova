# Flutter app checks. Never touches nova_dev.
#   .\scripts\test-mobile.ps1                          -> flutter analyze + unit/widget tests (no device needed)
#   .\scripts\test-mobile.ps1 -Device emulator-5554    -> + end-to-end test on a device/emulator:
#        reseeds nova_api_test, starts Mailpit and the backend on port 18080, runs integration_test/
#
# Windows note: Gradle's wrapper cannot start from a path with non-ASCII characters
# ("Thiết bị di động"), so the device run maps the project to a temporary drive letter (subst)
# and removes the mapping afterwards.
param([string]$Device = '', [int]$Port = 18080, [string]$Drive = 'N')
. "$PSScriptRoot\_common.ps1"
$mobile = Join-Path $NovaRoot 'mobile'

function Invoke-Step([string]$Exe, [string[]]$ArgList, [string]$What) {
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & $Exe @ArgList
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    if ($code -ne 0) { throw "$What failed (exit $code)" }
}

Push-Location $mobile
try {
    Write-Step "flutter analyze"
    Invoke-Step flutter @('analyze') 'flutter analyze'
    Write-Step "Unit and widget tests"
    Invoke-Step flutter @('test') 'flutter test'
} finally { Pop-Location }

if (-not $Device) {
    Write-Host "Mobile checks passed (no device run requested)." -ForegroundColor Green
    return
}

Import-NovaEnv
Assert-NovaContainer
Write-Step "Recreating nova_api_test with the demo data"
& "$PSScriptRoot\seed-db.ps1" -Reset -Database nova_api_test

$prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
docker compose --profile mail up -d mailpit 2>&1 | Out-Null
$ErrorActionPreference = $prev

$backend = Join-Path $NovaRoot 'backend'
if (-not (Test-Path (Join-Path $backend 'target/nova-backend-0.1.0-SNAPSHOT.jar'))) {
    Push-Location $backend; try { Invoke-Step mvn @('-B', '-q', 'package', '-DskipTests') 'backend build' } finally { Pop-Location }
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { throw "Port $Port is already in use" }

Write-Step "Starting the backend on port $Port against nova_api_test (mail -> Mailpit)"
$appEnv = @{ NOVA_API_DB = 'nova_api_test'; NOVA_API_PORT = "$Port"; NOVA_MAIL_TRANSPORT = 'smtp';
             NOVA_MAIL_HOST = '127.0.0.1'; NOVA_MAIL_PORT = '1026'; NOVA_MAIL_SSL = 'false';
             NOVA_MAIL_STARTTLS = 'false'; NOVA_MAIL_AUTH = 'false'; NOVA_MAIL_FROM = 'no-reply@nova.local' }
foreach ($k in $appEnv.Keys) { Set-Item "Env:$k" $appEnv[$k] }
$log = Join-Path $backend 'target/test-mobile-app.log'
$app = Start-Process java -ArgumentList @('-jar', 'target/nova-backend-0.1.0-SNAPSHOT.jar') -WorkingDirectory $backend `
    -PassThru -NoNewWindow -RedirectStandardOutput $log -RedirectStandardError "$log.err"
$mapped = $false
try {
    $ready = $false
    for ($i = 0; $i -lt 60 -and -not $app.HasExited; $i++) {
        try { if ((Invoke-RestMethod "http://localhost:$Port/actuator/health").status -eq 'UP') { $ready = $true; break } } catch { }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "Backend did not start; see $log" }

    if (Test-Path "${Drive}:\") { throw "Drive ${Drive}: is already in use; pass -Drive <free letter>" }
    subst "${Drive}:" $NovaRoot
    $mapped = $true

    Write-Step "End-to-end test on $Device (emulator reaches the host at 10.0.2.2)"
    Push-Location "${Drive}:\mobile"
    try {
        Invoke-Step flutter @('test', 'integration_test', '-d', $Device,
            "--dart-define=API_BASE_URL=http://10.0.2.2:$Port", '--dart-define=MAILPIT_URL=http://10.0.2.2:8026') 'integration test'
    } finally { Pop-Location }
} finally {
    if ($mapped) { subst "${Drive}:" /d }
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
    foreach ($k in $appEnv.Keys) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue }
}
Write-Host "Mobile checks passed, including the device run." -ForegroundColor Green
