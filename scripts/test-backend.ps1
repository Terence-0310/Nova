# Backend (Spring Boot) automated tests. Never touches nova_dev.
#   1. recreate nova_api_test (disposable) and apply every Flyway migration from scratch
#   2. run unit + integration tests (mvn verify) against nova_api_test as the runtime role nova_app
#
#   .\scripts\test-backend.ps1               -> full run
#   .\scripts\test-backend.ps1 -SkipDbReset  -> reuse the existing nova_api_test (faster re-runs)
param([switch]$SkipDbReset)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

if (-not $SkipDbReset) {
    Write-Step "Recreating nova_api_test and applying migrations"
    Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_api_test', '-f', '/nova/database/scripts/recreate-database.sql')
    $null = Invoke-NovaFlyway -Database nova_api_test -Command migrate
}

Write-Step "Running backend tests (mvn verify) against nova_api_test"
Push-Location (Join-Path $NovaRoot 'backend')
try {
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    & mvn -B verify
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
} finally {
    Pop-Location
}
if ($code -ne 0) { throw "Backend tests failed (exit $code). Reports: backend/target/surefire-reports" }
Write-Host "Backend tests passed." -ForegroundColor Green
