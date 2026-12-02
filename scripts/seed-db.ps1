# Load demo data into nova_dev (development only).
#   .\scripts\seed-db.ps1          -> ADDS the v3 marketplace demo to the current (upgraded) nova_dev.
#                                     Refuses if it is already there; never deletes or overwrites rows.
#   .\scripts\seed-db.ps1 -Reset [-Database nova_upgrade_check|nova_api_test]  -> DESTROYS the target (default nova_dev) and replays its real history reproducibly:
#                                     migrate to V018 -> v2 single-vendor demo (seeds/legacy-v2)
#                                     -> migrate to latest (V027 backfills the legacy store) -> v3 marketplace demo.
# Every seed step runs in ONE transaction.
param([switch]$Reset, [ValidateSet('nova_dev', 'nova_upgrade_check', 'nova_api_test')][string]$Database = 'nova_dev')
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

function Invoke-SeedFolder([string]$Folder, [string]$Sim) {
    $files = @($Sim) + (Get-ChildItem (Join-Path $NovaRoot "database/$Folder") -Filter '0*.sql' | Sort-Object Name |
                        ForEach-Object { "/nova/database/$Folder/$($_.Name)" })
    $psqlArgs = @('--single-transaction')
    foreach ($f in $files) { $psqlArgs += @('-f', $f) }
    Invoke-NovaPsql -Database $Database -User nova_migrator -Role nova_owner -PsqlArgs $psqlArgs
}

if ($Reset) {
    Write-Step "Recreating $Database (all its data will be lost)"
    Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', "dbname=$Database", '-f', '/nova/database/scripts/recreate-database.sql')
    Write-Step "Migrating to V018 (single-vendor baseline) and loading the v2 demo history"
    $null = Invoke-NovaFlyway -Database $Database -Command migrate -Target 18
    Invoke-SeedFolder 'seeds/legacy-v2' '/nova/database/seeds/legacy-v2/_nova_sim_v2.sql'
    Write-Step "Upgrading to the marketplace schema (V019+, includes the validated legacy backfill)"
    $null = Invoke-NovaFlyway -Database $Database -Command migrate
}

if (-not $Reset) { $null = Invoke-NovaFlyway -Database $Database -Command migrate }   # pending fix migrations first
Write-Step "Adding the v3 marketplace demo to $Database (single transaction)"
Invoke-SeedFolder 'seeds' '/nova/database/tests/support/nova_sim.sql'

Write-Step "Consistency audit (expect 0 violations)"
Invoke-NovaPsql -Database $Database -PsqlArgs @('-P', 'footer=on', '-f', '/nova/database/queries/consistency_checks.sql')
