# Restore a backup from database/backup/ into a SEPARATE database and verify it.
#   .\scripts\restore-db.ps1 -File nova_dev_20261202_101500.dump -Verify
#       -> restores into nova_restore_check (disposable), then checks checksum, row counts
#          against the source database, consistency audit and Flyway validation.
#   .\scripts\restore-db.ps1 -File ... -Target nova_dev -ConfirmOverwriteDev
#       -> DISASTER RECOVERY of the dev database: replaces nova_dev completely.
param(
    [Parameter(Mandatory = $true)][string]$File,
    [ValidateSet('nova_restore_check', 'nova_dev')][string]$Target = 'nova_restore_check',
    [switch]$Verify,
    [switch]$ConfirmOverwriteDev
)
. "$PSScriptRoot\_common.ps1"
$ErrorActionPreference = 'Continue'
Import-NovaEnv
Assert-NovaContainer
if ($Target -eq 'nova_dev' -and -not $ConfirmOverwriteDev) {
    throw "Restoring over nova_dev destroys its current data. Re-run with -ConfirmOverwriteDev if that is really intended."
}

$name = Split-Path -Leaf $File
$hostFile = Join-Path $NovaRoot "database/backup/$name"
if (-not (Test-Path $hostFile)) { throw "Backup not found: database/backup/$name" }

$results = Join-Path $NovaRoot 'database/tests/results'
New-Item -ItemType Directory -Force $results | Out-Null
$tsv = Join-Path $results 'backup-results.tsv'
if ($Verify) { "id`tstatus`tactual" | Set-Content -Encoding utf8 $tsv }
function Add-Result([string]$Id, [bool]$Pass, [string]$Actual) {
    $status = if ($Pass) { 'PASS' } else { 'FAIL' }
    if ($Verify) { "$Id`t$status`t$Actual" | Add-Content -Encoding utf8 $tsv }
    Write-Host ("  {0} {1} - {2}" -f $status, $Id, $Actual)
}

Write-Step "Checking checksum"
$expected = if (Test-Path "$hostFile.sha256") { ((Get-Content "$hostFile.sha256") -split '\s+')[0] } else { '' }
$actual = (Get-FileHash -Algorithm SHA256 $hostFile).Hash.ToLower()
Add-Result 'TC-BAK-001' ($expected -eq $actual) "sha256 matches recorded checksum ($($actual.Substring(0, 12))...)"

Write-Step "Recreating $Target and restoring $name"
Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', "dbname=$Target", '-f', '/nova/database/scripts/recreate-database.sql')
$sw = [Diagnostics.Stopwatch]::StartNew()
$out = Invoke-Native docker @('exec', $Container, 'pg_restore', '-U', 'postgres', '-d', $Target, '--exit-on-error',
    '--single-transaction', "/backups/$name")
$ok = $NativeExit -eq 0
Add-Result 'TC-BAK-002' $ok ("pg_restore exit $NativeExit in {0:N1}s {1}" -f $sw.Elapsed.TotalSeconds, (($out | Select-Object -First 2) -join ' '))
if (-not $ok) { throw "Restore failed" }

if ($Verify) {
    Write-Step "Verifying restored database against its source"
    $source = ($name -split '_\d{8}_')[0]
    $countSql = "SELECT string_agg(format('%s=%s', c.relname, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM nova.%I', c.relname), false, true, '')))[1]::text), ',' ORDER BY c.relname) FROM pg_class c WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind = 'r'"
    $src = (Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $source, '-c', $countSql)) -join ''
    $dst = (Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $Target, '-c', $countSql)) -join ''
    $tables = @($src -split ',').Count
    Add-Result 'TC-BAK-003' ($src -eq $dst -and $tables -gt 50) "row counts identical in all $tables tables ($source vs $Target)"
    $v = Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $Target, '-f', '/nova/database/queries/consistency_checks.sql')
    Add-Result 'TC-BAK-004' ($NativeExit -eq 0 -and [string]::IsNullOrWhiteSpace(($v | Out-String))) "consistency audit on restored data: $(@($v | Where-Object { $_ }).Count) violation(s)"
    try {
        $flyway = Invoke-NovaFlyway -Database $Target -Command validate
        Add-Result 'TC-BAK-005' ($flyway -match 'Successfully validated') 'Flyway validate passes on restored schema (history + checksums intact)'
    } catch {
        Add-Result 'TC-BAK-005' $false 'Flyway validate FAILED on restored schema (backup taken from a different migration set?)'
    }
    $grant = (Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $Target, '-c',
        "SELECT has_table_privilege('nova_app', 'nova.orders', 'INSERT') AND NOT has_table_privilege('nova_app', 'nova.inventory_balances', 'UPDATE')")) -join ''
    Add-Result 'TC-BAK-006' ($grant.Trim() -eq 't') 'ownership and least-privilege grants restored'
}
Write-Step "Restore into $Target finished."
