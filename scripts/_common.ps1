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
    docker exec -i @envArgs $script:Container psql -X -q -v ON_ERROR_STOP=1 -U $User -d $Database @PsqlArgs
    if ($LASTEXITCODE -ne 0) { throw "psql failed (exit $LASTEXITCODE) on database '$Database'." }
}

function Invoke-NovaFlyway {
    param([string]$Database, [string]$Command = 'migrate')
    if ($Database -notin @('nova_dev', 'nova_test', 'nova_perf', 'nova_restore_check')) { throw "Unknown database '$Database'." }
    $env:NOVA_DB_NAME = $Database
    # Docker/Flyway write progress to stderr; collect both streams as plain text (PS 5.1 safe).
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $out = & docker compose --profile tools run --rm flyway $Command 2>&1 | ForEach-Object { "$_" }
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
