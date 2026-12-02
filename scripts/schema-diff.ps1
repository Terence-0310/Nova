# Regenerates docs/database/schema-diff-v2-v3.md from LIVE catalogs:
#   recreates nova_test at Flyway V018 (v2 reference, no data), compares it with nova_dev (latest).
# nova_test is a disposable test database (scripts/test-db.ps1 recreates it on every run).
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer
Write-Step "Building v2 reference schema (V018) in nova_test"
Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_test', '-f', '/nova/database/scripts/recreate-database.sql')
$null = Invoke-NovaFlyway -Database nova_test -Command migrate -Target 18
Write-Step "Comparing nova_test (V018) with nova_dev (latest)"
python -I (Join-Path $NovaRoot 'database/scripts/generate_schema_diff.py') $NovaRoot nova_test nova_dev
if ($LASTEXITCODE -ne 0) { throw "schema diff failed" }
