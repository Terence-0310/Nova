# Shared helpers for Nova database scripts (Windows PowerShell 5.1+ / PowerShell 7).
# Dot-source:  . "$PSScriptRoot\_common.ps1"
$ErrorActionPreference = 'Stop'
$script:NovaRoot = Split-Path -Parent $PSScriptRoot
$script:Container = 'nova-postgres'
Set-Location $script:NovaRoot

function Import-NovaEnv {
    $envFile = Join-Path $script:NovaRoot '.env'
    if (-not (Test-Path $envFile)) {
        throw ".env not found. Copy .env.example to .env and set passwords (see README)."
    }
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
        $k, $v = $line -split '=', 2
        Set-Item -Path "Env:$($k.Trim())" -Value $v.Trim()
    }
}

function Assert-NovaDocker {
    docker info --format '{{.ServerVersion}}' *> $null
    if ($LASTEXITCODE -ne 0) { throw "Docker engine is not running. Start Docker Desktop and retry." }
}

function Assert-NovaContainer {
    $state = docker inspect -f '{{.State.Health.Status}}' $script:Container 2>$null
    if ($state -ne 'healthy') { throw "Container $script:Container is not healthy (state: '$state'). Run scripts/start-db.ps1." }
}

# Run psql inside the container (local socket). Extra args are passed through.
function Invoke-NovaPsql {
    param(
        [string]$Database = 'postgres',
        [string]$User = 'postgres',
        [string]$Role = '',
        [string[]]$PsqlArgs = @(),
        [string[]]$ForwardEnv = @()
    )
    $envArgs = @()
    if ($Role) { $envArgs += @('-e', "PGOPTIONS=-c role=$Role") }
    foreach ($name in $ForwardEnv) { $envArgs += @('-e', $name) }  # value taken from this process env
    # stderr (NOTICE/WARNING) is shown on the console but never treated as failure (PS 5.1 would turn it into a
    # terminating error when the caller redirects 2>&1); success/failure is decided by psql's exit code only.
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    docker exec -i @envArgs $script:Container psql -X -q -v ON_ERROR_STOP=1 -U $User -d $Database @PsqlArgs 2>&1 |
        ForEach-Object { if ($_ -is [System.Management.Automation.ErrorRecord]) { Write-Host "$_" } else { $_ } }
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    if ($code -ne 0) { throw "psql failed (exit $code) on database '$Database'." }
}

function Invoke-NovaFlyway {
    param([string]$Database, [string]$Command = 'migrate', [string]$Target = '')
    if ($Database -notin @('nova_dev', 'nova_test', 'nova_api_test', 'nova_perf', 'nova_restore_check', 'nova_upgrade_check')) { throw "Unknown database '$Database'." }
    $env:NOVA_DB_NAME = $Database
    # Docker/Flyway write progress to stderr; collect both streams as plain text (PS 5.1 safe).
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $flywayArgs = @($Command)
    if ($Target) { $flywayArgs += "-target=$Target" }
    $out = & docker compose --profile tools run --rm flyway @flywayArgs 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    $out | Where-Object { $_ -notmatch '^\s*Container ' } | ForEach-Object { Write-Host $_ }
    if ($code -ne 0) { throw "Flyway '$Command' failed on $Database (exit $code)." }
    return ($out -join "`n")
}

# Runs a native command, returns stdout+stderr as text lines, never throws on stderr output.
function Invoke-Native {
    param([string]$Exe, [string[]]$ArgList)
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $out = & $Exe @ArgList 2>&1 | ForEach-Object { "$_" }
    $script:NativeExit = $LASTEXITCODE
    $ErrorActionPreference = $prev
    return $out
}

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }
