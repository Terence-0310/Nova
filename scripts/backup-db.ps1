# Back up a Nova database to database/backup/ (outside the PostgreSQL volume; git-ignored).
#   .\scripts\backup-db.ps1                      -> full custom-format dump of nova_dev (+ roles, + checksum)
#   .\scripts\backup-db.ps1 -SchemaOnly          -> schema-only plain SQL (safe to share: no data)
#   .\scripts\backup-db.ps1 -Database nova_test
# A backup is NOT considered good until restore-db.ps1 -Verify succeeded on it.
param(
    [ValidateSet('nova_dev', 'nova_test')][string]$Database = 'nova_dev',
    [switch]$SchemaOnly
)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$hostDir = Join-Path $NovaRoot 'database/backup'
New-Item -ItemType Directory -Force $hostDir | Out-Null

if ($SchemaOnly) {
    $name = "${Database}_schema_${stamp}.sql"
    Write-Step "Schema-only backup -> database/backup/$name"
    $out = Invoke-Native docker @('exec', $Container, 'pg_dump', '-U', 'postgres', '-d', $Database, '--schema-only',
        '--schema=nova', '--no-owner', '--no-privileges', '-f', "/backups/$name")
    if ($NativeExit -ne 0) { throw "pg_dump failed: $out" }
} else {
    $name = "${Database}_${stamp}.dump"
    Write-Step "Full backup (custom format, compressed) -> database/backup/$name"
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $out = Invoke-Native docker @('exec', $Container, 'pg_dump', '-U', 'postgres', '-d', $Database, '-Fc', '-Z', '6',
        '--exclude-schema=tap', '--exclude-schema=nova_test', '--exclude-schema=nova_sim', '-f', "/backups/$name")
    if ($NativeExit -ne 0) { throw "pg_dump failed: $out" }
    Write-Host ("  dump finished in {0:N1}s" -f $sw.Elapsed.TotalSeconds)
    # Roles without passwords (needed to restore ownership/grants on a new cluster).
    $roles = "roles_${stamp}.sql"
    $out = Invoke-Native docker @('exec', $Container, 'pg_dumpall', '-U', 'postgres', '--roles-only', '--no-role-passwords', '-f', "/backups/$roles")
    if ($NativeExit -ne 0) { throw "pg_dumpall --roles-only failed: $out" }
    # Quick readability check of the archive's table of contents.
    $toc = Invoke-Native docker @('exec', $Container, 'pg_restore', '--list', "/backups/$name")
    if ($NativeExit -ne 0) { throw "Backup archive is not readable: $toc" }
    Write-Host ("  archive readable: {0} TOC entries" -f @($toc | Where-Object { $_ -notmatch '^;' -and $_ }).Count)
}

$file = Join-Path $hostDir $name
$hash = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLower()
"$hash  $name" | Set-Content -Encoding ascii "$file.sha256"
Write-Host ("  size {0:N0} bytes, sha256 {1}" -f (Get-Item $file).Length, $hash)
Write-Step "Backup written: database/backup/$name  (verify with: .\scripts\restore-db.ps1 -File $name -Verify)"
