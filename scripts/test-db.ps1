# Runs the automated database test suite. Never touches nova_dev data (read-only checks only).
#   1. recreate nova_test (disposable) and apply all migrations from scratch
#   2. install pgTAP/dblink + test helpers + fixture, run pgTAP files with pg_prove
#   3. migration checks (validate, re-run, checksum tamper, failing migration rollback)
#   4. data checks on nova_test and nova_dev (consistency audit)
#   5. write results to database/tests/results/ and generate docs/database/test-report.md
param([switch]$SkipReport)
. "$PSScriptRoot\_common.ps1"
$ErrorActionPreference = 'Continue'   # failures are collected and reported, not thrown mid-run
Import-NovaEnv
Assert-NovaContainer

$results = Join-Path $NovaRoot 'database/tests/results'
New-Item -ItemType Directory -Force $results | Out-Null
$tsv = Join-Path $results 'script-results.tsv'
"id`tstatus`tactual" | Set-Content -Encoding utf8 $tsv
function Add-Result([string]$Id, [bool]$Pass, [string]$Actual) {
    $status = if ($Pass) { 'PASS' } else { 'FAIL' }
    "$Id`t$status`t$($Actual -replace "`t|`r|`n", ' ')" | Add-Content -Encoding utf8 $tsv
    Write-Host ("  {0} {1} - {2}" -f $status, $Id, $Actual)
}

Write-Step "Recreating nova_test and applying migrations from an empty database"
Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_test', '-f', '/nova/database/scripts/recreate-database.sql')
$sw = [Diagnostics.Stopwatch]::StartNew()
$out = Invoke-NovaFlyway -Database nova_test -Command migrate
Add-Result 'TC-MIG-003' ($out -match 'Successfully applied (\d+) migrations') ("fresh install: " + ($Matches[0]) + " in $([int]$sw.Elapsed.TotalSeconds)s")

Write-Step "Installing pgTAP, dblink, simulator, helpers and fixture into nova_test"
Invoke-NovaPsql -Database nova_test -PsqlArgs @('--single-transaction', '-f', '/nova/database/tests/support/nova_sim.sql',
    '-f', '/nova/database/tests/support/test_helpers.sql', '-f', '/nova/database/tests/fixtures/base_fixture.sql')

Write-Step "Running pgTAP suite (pg_prove)"
$tests = Get-ChildItem (Join-Path $NovaRoot 'database/tests') -Filter '*.sql' | Sort-Object Name | ForEach-Object { "/nova/database/tests/$($_.Name)" }
$tap = Invoke-Native docker (@('exec', $Container, 'pg_prove', '-U', 'postgres', '-d', 'nova_test', '--verbose', '--timer') + $tests)
$tap | Set-Content -Encoding utf8 (Join-Path $results 'pgtap-output.txt')
$tap | Select-String -Pattern '^(not ok|Result:|Files=|Tests=|\S+\.sql \.)' | ForEach-Object { Write-Host "  $_" }

Write-Step "Migration checks"
$out = Invoke-NovaFlyway -Database nova_test -Command validate
Add-Result 'TC-MIG-004' ($out -match 'Successfully validated') (($out -split "`n" | Select-String 'validated').Line)
$out = Invoke-NovaFlyway -Database nova_test -Command migrate
Add-Result 'TC-MIG-005' ($out -match 'is up to date. No migration necessary') 're-running migrate is a no-op'

# Tampered copy of migrations -> validate must fail with a checksum mismatch.
$tmp = Join-Path ([IO.Path]::GetTempPath()) 'nova-flyway-check'
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Copy-Item -Recurse (Join-Path $NovaRoot 'database/migrations') $tmp
Add-Content -Encoding utf8 (Join-Path $tmp 'V001__foundation.sql') "`n-- tampered"
$env:FLYWAY_PASSWORD = $env:NOVA_MIGRATOR_PASSWORD
$flywayArgs = @('run', '--rm', '--network', 'nova-db', '-v', "${tmp}:/flyway/sql:ro",
    '-e', 'FLYWAY_URL=jdbc:postgresql://postgres:5432/nova_test', '-e', 'FLYWAY_USER=nova_migrator', '-e', 'FLYWAY_PASSWORD',
    '-e', 'FLYWAY_SCHEMAS=nova', '-e', 'FLYWAY_LOCATIONS=filesystem:/flyway/sql', 'flyway/flyway:13.12.2-alpine')
$out = (Invoke-Native docker ($flywayArgs + 'validate')) -join "`n"
Add-Result 'TC-MIG-006' ($NativeExit -ne 0 -and $out -match 'checksum mismatch') 'edited applied migration detected (checksum mismatch)'

# A failing new migration must leave no trace (PostgreSQL transactional DDL).
Copy-Item -Force (Join-Path $NovaRoot 'database/migrations/V001__foundation.sql') (Join-Path $tmp 'V001__foundation.sql')
Set-Content -Encoding utf8 (Join-Path $tmp 'V900__broken_for_test.sql') "CREATE TABLE nova.should_not_exist (id int);`nSELECT 1/0;"
$out = (Invoke-Native docker ($flywayArgs + 'migrate')) -join "`n"
$migrateExit = $NativeExit
$left = (docker exec $Container psql -X -At -U postgres -d nova_test -c "SELECT (to_regclass('nova.should_not_exist') IS NULL) AND NOT EXISTS (SELECT 1 FROM nova.flyway_schema_history WHERE version = '900')").Trim()
Add-Result 'TC-MIG-007' ($migrateExit -ne 0 -and $out -match 'division by zero' -and $left -eq 't') 'failed migration rolled back completely; history unchanged'
Remove-Item -Recurse -Force $tmp
Remove-Item Env:FLYWAY_PASSWORD

Write-Step "Data checks"
$v = docker exec $Container psql -X -At -U postgres -d nova_test -f /nova/database/queries/consistency_checks.sql
Add-Result 'TC-DAT-001' ([string]::IsNullOrWhiteSpace(($v | Out-String))) "nova_test after concurrency tests: $(@($v | Where-Object { $_ }).Count) violation(s)"
$devState = (docker exec $Container psql -X -At -U postgres -d nova_dev -c "SELECT count(*) FROM nova.orders").Trim()
if ($devState -match '^\d+$' -and [int]$devState -gt 0) {
    $v = docker exec $Container psql -X -At -U postgres -d nova_dev -f /nova/database/queries/consistency_checks.sql
    Add-Result 'TC-DAT-002' ([string]::IsNullOrWhiteSpace(($v | Out-String))) "nova_dev demo data: $(@($v | Where-Object { $_ }).Count) violation(s)"
    $counts = (docker exec $Container psql -X -At -F ',' -U postgres -d nova_dev -c @"
SELECT (SELECT count(*) FROM nova.sellers WHERE NOT is_platform_operated), (SELECT count(*) FROM nova.stores WHERE seller_id IN (SELECT id FROM nova.sellers WHERE NOT is_platform_operated)),
       (SELECT count(*) FROM nova.categories), (SELECT count(*) FROM nova.products), (SELECT count(*) FROM nova.listing_variants),
       (SELECT count(*) FROM (SELECT product_variant_id FROM nova.listing_variants GROUP BY 1 HAVING count(DISTINCT store_id) > 1) x),
       (SELECT count(*) FROM (SELECT seller_sku FROM nova.listing_variants GROUP BY 1 HAVING count(DISTINCT store_id) > 1) x),
       (SELECT count(*) FROM nova.users u JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id AND r.code = 'CUSTOMER' WHERE u.email NOT LIKE '%@shop.example.com'),
       (SELECT count(*) FROM (SELECT order_id FROM nova.seller_orders GROUP BY 1 HAVING count(*) > 1) x),
       (SELECT count(*) FROM nova.orders o WHERE EXISTS (SELECT 1 FROM nova.seller_orders s WHERE s.order_id = o.id AND s.status = 'CANCELLED')
                                         AND EXISTS (SELECT 1 FROM nova.seller_orders s WHERE s.order_id = o.id AND s.status <> 'CANCELLED')),
       (SELECT count(*) FROM nova.commission_records), (SELECT count(*) FROM nova.seller_ledger_entries), (SELECT count(*) FROM nova.settlements),
       (SELECT count(*) FROM nova.payouts WHERE status = 'SUCCEEDED'), (SELECT count(*) FROM nova.return_requests WHERE store_id IN (SELECT id FROM nova.stores WHERE slug <> 'nova-legacy-store')),
       (SELECT count(*) FROM nova.support_tickets WHERE store_id IN (SELECT id FROM nova.stores WHERE slug <> 'nova-legacy-store'))
"@).Trim()
    $c = $counts -split ','
    $ok = [int]$c[0] -ge 3 -and [int]$c[0] -le 5 -and [int]$c[1] -ge 3 -and [int]$c[2] -ge 6 -and [int]$c[2] -le 10 -and
          [int]$c[3] -ge 30 -and [int]$c[3] -le 50 -and [int]$c[4] -ge 60 -and [int]$c[4] -le 100 -and [int]$c[5] -ge 1 -and [int]$c[6] -ge 1 -and
          [int]$c[7] -ge 20 -and [int]$c[7] -le 30 -and [int]$c[8] -ge 1 -and [int]$c[9] -ge 1 -and [int]$c[10] -ge 1 -and [int]$c[11] -ge 1 -and
          [int]$c[12] -ge 1 -and [int]$c[13] -ge 1 -and [int]$c[14] -ge 1 -and [int]$c[15] -ge 1
    Add-Result 'TC-DAT-003' $ok "sellers=$($c[0]) stores=$($c[1]) categories=$($c[2]) products=$($c[3]) listing_variants=$($c[4]) shared_variants=$($c[5]) shared_seller_skus=$($c[6]) customers=$($c[7]) multi_store_orders=$($c[8]) partially_cancelled=$($c[9]) commissions=$($c[10]) ledger=$($c[11]) settlements=$($c[12]) payouts=$($c[13]) returns=$($c[14]) tickets=$($c[15])"
} else {
    "TC-DAT-002`tNOT RUN`tnova_dev has no demo data (run scripts/seed-db.ps1)" | Add-Content -Encoding utf8 $tsv
    "TC-DAT-003`tNOT RUN`tnova_dev has no demo data" | Add-Content -Encoding utf8 $tsv
}

if (-not $SkipReport) {
    Write-Step "Generating docs/database/test-report.md"
    python -I (Join-Path $NovaRoot 'database/scripts/generate_test_report.py') $NovaRoot
}
$failed = ($tap | Select-String '^not ok').Count + (Get-Content $tsv | Select-String "`tFAIL`t").Count
if (-not ($tap | Select-String '^Result: PASS')) { $failed += 1; Write-Host '  pg_prove did not report Result: PASS (bad plan or aborted file)' }
if ($failed -gt 0) { throw "$failed test(s) failed - see database/tests/results/" }
Write-Step "All tests passed."
