# Database health check (read-only). Exit code 1 when a critical check fails.
param([ValidateSet('nova_dev', 'nova_test')][string]$Database = 'nova_dev')
. "$PSScriptRoot\_common.ps1"
$ErrorActionPreference = 'Continue'
Import-NovaEnv
Assert-NovaDocker
$critical = 0

$state = docker inspect -f '{{.State.Status}} / health={{.State.Health.Status}} / restarts={{.RestartCount}}' $Container 2>$null
Write-Host "Container      : $state"
if ($state -notmatch 'health=healthy') { $critical++ }

$ready = Invoke-Native docker @('exec', $Container, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1')
Write-Host "pg_isready     : $ready"
if ($NativeExit -ne 0) { $critical++ }

$sql = @"
SELECT 'Server version : ' || current_setting('server_version');
SELECT 'Timezone       : ' || current_setting('TimeZone');
SELECT 'Database size  : ' || pg_size_pretty(pg_database_size(current_database()));
SELECT 'Connections    : ' || count(*) || ' / ' || current_setting('max_connections') FROM pg_stat_activity;
SELECT 'Cache hit ratio: ' || coalesce(round(100.0 * sum(blks_hit) / nullif(sum(blks_hit) + sum(blks_read), 0), 2)::text, 'n/a') || ' %' FROM pg_stat_database WHERE datname = current_database();
SELECT 'Long txns >5min: ' || count(*) FROM pg_stat_activity WHERE xact_start < now() - interval '5 minutes' AND datname = current_database();
SELECT 'Waiting on lock: ' || count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database();
SELECT 'Schema version : V' || max(version) || ' (' || count(*) FILTER (WHERE NOT success) || ' failed)' FROM nova.flyway_schema_history WHERE version IS NOT NULL;
SELECT 'Dead tuples    : ' || coalesce(sum(n_dead_tup), 0) || ' (largest: ' || coalesce((SELECT relname FROM pg_stat_user_tables WHERE schemaname = 'nova' ORDER BY n_dead_tup DESC LIMIT 1), '-') || ')' FROM pg_stat_user_tables WHERE schemaname = 'nova';
"@
$info = Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $Database, '-c', $sql)
$info | ForEach-Object { Write-Host $_ }
if ($NativeExit -ne 0) { $critical++ }

$v = Invoke-Native docker @('exec', $Container, 'psql', '-X', '-At', '-U', 'postgres', '-d', $Database, '-f', '/nova/database/queries/consistency_checks.sql')
$violations = @($v | Where-Object { $_ }).Count
Write-Host "Consistency    : $violations violation(s)"
if ($violations -gt 0) { $v | ForEach-Object { Write-Host "   $_" }; $critical++ }

$last = Get-ChildItem (Join-Path $NovaRoot 'database/backup') -Filter "${Database}_2*.dump" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($last) { Write-Host ("Last backup    : {0} ({1:N1} h ago)" -f $last.Name, ((Get-Date) - $last.LastWriteTime).TotalHours) }
else { Write-Host "Last backup    : none found in database/backup (run scripts/backup-db.ps1)" }

if ($critical -gt 0) { Write-Host "HEALTH: FAIL ($critical critical issue(s))" -ForegroundColor Red; exit 1 }
Write-Host "HEALTH: OK" -ForegroundColor Green
