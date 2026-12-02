# Upgrade rehearsal on a COPY: restore a v2 (pre-v3) backup into nova_upgrade_check,
# record baseline figures, migrate to the latest version, compare, run the consistency audit.
# Never touches nova_dev.
#   .\scripts\upgrade-check.ps1 -File pre-v3/nova_dev_20261202_031332.dump
param([Parameter(Mandatory = $true)][string]$File)
. "$PSScriptRoot\_common.ps1"
$ErrorActionPreference = 'Continue'
Import-NovaEnv
Assert-NovaContainer

$results = Join-Path $NovaRoot 'database/tests/results'
New-Item -ItemType Directory -Force $results | Out-Null
$tsv = Join-Path $results 'upgrade-results.tsv'
"id`tstatus`tactual" | Set-Content -Encoding utf8 $tsv
function Add-Result([string]$Id, [bool]$Pass, [string]$Actual) {
    $status = if ($Pass) { 'PASS' } else { 'FAIL' }
    "$Id`t$status`t$Actual" | Add-Content -Encoding utf8 $tsv
    Write-Host ("  {0} {1} - {2}" -f $status, $Id, $Actual)
}
function Get-Scalar([string]$Sql) {
    # psql errors come back as text: callers must never treat an error string as data
    ((Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', 'nova_upgrade_check', '-c', $Sql)) -join '').Trim()
}

Write-Step "Restoring $File into nova_upgrade_check"
Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_upgrade_check', '-f', '/nova/database/scripts/recreate-database.sql')
$out = Invoke-Native docker @('exec', $Container, 'pg_restore', '-U', 'postgres', '-d', 'nova_upgrade_check', '--exit-on-error', '--single-transaction', "/backups/$File")
if ($NativeExit -ne 0) { throw "restore failed: $out" }
$before = Get-Scalar "SELECT max(version) FROM nova.flyway_schema_history WHERE success"

$baselineSql = @"
SELECT concat_ws('|',
  (SELECT count(*) FROM nova.orders), (SELECT sum(total_amount) FROM nova.orders),
  (SELECT count(*) FROM nova.order_items), (SELECT sum(line_total) FROM nova.order_items),
  (SELECT count(*) FROM nova.payments), (SELECT sum(amount) FROM nova.payments WHERE status = 'SUCCEEDED'),
  (SELECT count(*) FROM nova.refunds), (SELECT coalesce(sum(amount), 0) FROM nova.refunds WHERE status = 'SUCCEEDED'),
  (SELECT sum(on_hand) FROM nova.inventory_balances), (SELECT sum(reserved) FROM nova.inventory_balances),
  (SELECT count(*) FROM nova.product_variants), (SELECT count(*) FROM nova.order_status_history),
  (SELECT count(*) FROM nova.shipments), (SELECT count(*) FROM nova.warranty_records),
  (SELECT count(*) FROM nova.return_requests), (SELECT count(*) FROM nova.users),
  (SELECT string_agg(order_code || ':' || status || ':' || total_amount, ',' ORDER BY id) FROM nova.orders),
  (SELECT md5(string_agg(concat_ws(':', id, unit_price, quantity, line_total, product_name, sku), ',' ORDER BY id)) FROM nova.order_items))
"@
$base = Get-Scalar $baselineSql
Write-Host "  baseline (V$before): $($base.Substring(0, [Math]::Min(120, $base.Length)))..."

Write-Step "Migrating the copy to the latest version"
try {
    $flyway = Invoke-NovaFlyway -Database nova_upgrade_check -Command migrate
    $applied = if ($flyway -match 'Successfully applied (\d+) migrations') { $Matches[1] } else { '0' }
    Add-Result 'TC-UPG-001' $true "upgrade V$before -> latest: $applied migration(s) applied, V027 backfill validation passed"
} catch {
    Add-Result 'TC-UPG-001' $false "upgrade failed: $_"
    throw
}

$afterSql = $baselineSql.Replace('(SELECT sum(on_hand) FROM nova.inventory_balances), (SELECT sum(reserved) FROM nova.inventory_balances)',
                                 '(SELECT sum(on_hand) FROM nova.inventories), (SELECT sum(reserved) FROM nova.inventories)')
$after = Get-Scalar $afterSql
Add-Result 'TC-UPG-002' ($after -eq $base -and $base -notmatch 'ERROR' -and $base.Split('|').Count -eq 18) 'orders, lines (snapshot hash), payments, refunds, stock, history, shipments, warranties, returns, users identical before/after'
$so = Get-Scalar "SELECT count(*) || '/' || (SELECT count(*) FROM nova.orders) || '/' || (SELECT count(*) FROM nova.seller_orders so JOIN nova.orders o ON o.id = so.order_id WHERE so.status = o.status AND so.total_amount = o.total_amount) FROM nova.seller_orders"
$p = $so -split '/'
Add-Result 'TC-UPG-003' ($p[0] -eq $p[1] -and $p[1] -eq $p[2]) "every v2 order -> exactly one seller order with same status/total ($so)"
$fin = Get-Scalar "SELECT (SELECT count(*) FROM nova.commission_records) + (SELECT count(*) FROM nova.seller_ledger_entries) + (SELECT count(*) FROM nova.settlements)"
Add-Result 'TC-UPG-004' ($fin -eq '0') "no historical commission/ledger/settlement invented ($fin rows)"
$legacy = Get-Scalar "SELECT count(*) || '/' || bool_and(se.is_platform_operated AND se.owner_user_id IS NULL) || '/' || (SELECT count(*) FROM nova.seller_verifications) || '/' || (SELECT count(*) FROM nova.store_members) FROM nova.stores s JOIN nova.sellers se ON se.id = s.seller_id"
Add-Result 'TC-UPG-005' ($legacy -eq '1/true/0/0') "one platform-operated legacy store, no personal account / verification / member invented ($legacy)"
$v = Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', 'nova_upgrade_check', '-f', '/nova/database/queries/consistency_checks.sql')
Add-Result 'TC-UPG-006' ($NativeExit -eq 0 -and [string]::IsNullOrWhiteSpace(($v | Out-String))) "consistency audit after upgrade: $(@($v | Where-Object { $_ }).Count) violation(s)"
try {
    $val = Invoke-NovaFlyway -Database nova_upgrade_check -Command validate
    Add-Result 'TC-UPG-007' ($val -match 'Successfully validated') 'flyway validate on upgraded copy'
} catch { Add-Result 'TC-UPG-007' $false 'flyway validate failed' }
Write-Step "Upgrade rehearsal finished (nova_dev untouched)."
