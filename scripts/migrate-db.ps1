# Run a Flyway command against a Nova database.
#   .\scripts\migrate-db.ps1                       -> migrate nova_dev
#   .\scripts\migrate-db.ps1 -Command info         -> show history
#   .\scripts\migrate-db.ps1 -Command validate -Database nova_test
# `clean` is disabled on purpose (FLYWAY_CLEAN_DISABLED=true).
param(
    [ValidateSet('nova_dev', 'nova_test', 'nova_perf')][string]$Database = 'nova_dev',
    [ValidateSet('migrate', 'info', 'validate')][string]$Command = 'migrate'
)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer
$null = Invoke-NovaFlyway -Database $Database -Command $Command
