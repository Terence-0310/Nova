# Start the database container (no rebuild, no data changes).
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaDocker
docker compose up -d postgres
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }
for ($i = 0; $i -lt 60; $i++) {
    if ((docker inspect -f '{{.State.Health.Status}}' $Container 2>$null) -eq 'healthy') { break }
    Start-Sleep -Seconds 2
}
Assert-NovaContainer
Write-Step "nova-postgres is healthy on 127.0.0.1:$($env:NOVA_DB_PORT)"
