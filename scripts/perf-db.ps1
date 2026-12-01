# Performance validation on a SEPARATE database (nova_perf) with a synthetic dataset.
#   .\scripts\perf-db.ps1            -> (re)build nova_perf, load dataset, EXPLAIN ANALYZE all business queries
#   .\scripts\perf-db.ps1 -SkipLoad  -> only re-run the queries
#   .\scripts\perf-db.ps1 -Database nova_dev -SkipLoad  -> run the same queries on the demo data
param(
    [ValidateSet('nova_perf', 'nova_dev')][string]$Database = 'nova_perf',
    [switch]$SkipLoad,
    [int]$Runs = 5
)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

if ($Database -eq 'nova_perf' -and -not $SkipLoad) {
    Write-Step "Recreating nova_perf and applying migrations"
    Invoke-NovaPsql -Database postgres -PsqlArgs @('-v', 'dbname=nova_perf', '-f', '/nova/database/scripts/recreate-database.sql')
    $null = Invoke-NovaFlyway -Database nova_perf -Command migrate
    Write-Step "Loading synthetic performance dataset (a few minutes)"
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Invoke-NovaPsql -Database nova_perf -PsqlArgs @('-f', '/nova/database/seeds/performance/perf_dataset.sql')
    Write-Host ("  loaded in {0:N0}s" -f $sw.Elapsed.TotalSeconds)
}

Write-Step "EXPLAIN ANALYZE business queries on $Database ($Runs runs each, median reported)"
python -I (Join-Path $NovaRoot 'database/scripts/run_queries.py') $NovaRoot $Database $Runs
if ($LASTEXITCODE -ne 0) { throw "Query run failed" }
