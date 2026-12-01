# Load demo data into nova_dev (development only).
#   .\scripts\seed-db.ps1          -> seeds an EMPTY, migrated nova_dev (refuses if data exists)
#   .\scripts\seed-db.ps1 -Reset   -> DESTROYS nova_dev, recreates it, migrates, then seeds
# Seeding runs in ONE transaction: either everything is loaded or nothing.
param([switch]$Reset)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

if ($Reset) {
    Write-Step "Recreating nova_dev (all development data will be lost)"
    Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_dev', '-f', '/nova/database/scripts/recreate-database.sql')
    $null = Invoke-NovaFlyway -Database nova_dev -Command migrate
}

Write-Step "Seeding nova_dev (single transaction, as nova_owner)"
$files = @('/nova/database/tests/support/nova_sim.sql') + (
    Get-ChildItem (Join-Path $NovaRoot 'database/seeds') -Filter '*.sql' | Sort-Object Name |
    ForEach-Object { "/nova/database/seeds/$($_.Name)" })
$psqlArgs = @('--single-transaction')
foreach ($f in $files) { $psqlArgs += @('-f', $f) }
Invoke-NovaPsql -Database nova_dev -User nova_migrator -Role nova_owner -PsqlArgs $psqlArgs

Write-Step "Consistency audit (expect 0 violations)"
Invoke-NovaPsql -Database nova_dev -PsqlArgs @('-P', 'footer=on', '-f', '/nova/database/queries/consistency_checks.sql')

Write-Step "Row counts"
Invoke-NovaPsql -Database nova_dev -PsqlArgs @('-c', @"
SELECT relname AS table_name, n_live_tup AS rows FROM pg_stat_user_tables
WHERE schemaname = 'nova' AND n_live_tup > 0 ORDER BY relname;
"@)
