# First-time setup: build image, start PostgreSQL, create roles/databases, migrate nova_dev.
# Safe to re-run: never drops volumes or data.
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaDocker

Write-Step "Building image and starting container"
docker compose up -d --build postgres
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }

Write-Step "Waiting for healthcheck"
for ($i = 0; $i -lt 60; $i++) {
    if ((docker inspect -f '{{.State.Health.Status}}' $Container 2>$null) -eq 'healthy') { break }
    Start-Sleep -Seconds 2
}
Assert-NovaContainer

Write-Step "Bootstrapping roles and databases (idempotent)"
Invoke-NovaPsql -Database postgres -PsqlArgs @('-f', '/nova/database/config/bootstrap-cluster.sql') `
    -ForwardEnv @('NOVA_MIGRATOR_PASSWORD', 'NOVA_APP_PASSWORD', 'NOVA_READONLY_PASSWORD')

Write-Step "Applying migrations to nova_dev"
$null = Invoke-NovaFlyway -Database nova_dev -Command migrate

Write-Step "Done. Next: scripts/seed-db.ps1 (demo data), scripts/test-db.ps1 (tests)."
