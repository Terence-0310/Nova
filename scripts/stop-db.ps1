# Stop the database container. Data in the named volume `nova_pgdata` is kept.
# This script never removes volumes. (Removing data requires an explicit, manual
# `docker volume rm nova_pgdata` - do it only if you really mean to destroy the dev database.)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
docker compose stop postgres
if ($LASTEXITCODE -ne 0) { throw "docker compose stop failed" }
Write-Step "Stopped. Volume nova_pgdata preserved."
