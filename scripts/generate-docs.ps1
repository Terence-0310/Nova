# Regenerate documentation that is derived from the live schema and from real test/perf results.
#   data-dictionary.md, business-rules.md, diagrams/* (from nova_dev catalog)
#   test-report.md (from database/tests/results), performance-report.md (from perf json)
. "$PSScriptRoot\_common.ps1"
Import-NovaEnv
Assert-NovaContainer
$env:PYTHONIOENCODING = 'utf-8'
python -I (Join-Path $NovaRoot 'database/scripts/generate_docs.py') $NovaRoot nova_dev
if ($LASTEXITCODE -ne 0) { throw "generate_docs.py failed" }
python -I (Join-Path $NovaRoot 'database/scripts/generate_test_report.py') $NovaRoot
if ($LASTEXITCODE -ne 0) { throw "generate_test_report.py failed" }
if (Test-Path (Join-Path $NovaRoot 'database/tests/results/perf_nova_perf.json')) {
    python -I (Join-Path $NovaRoot 'database/scripts/generate_perf_report.py') $NovaRoot
    if ($LASTEXITCODE -ne 0) { throw "generate_perf_report.py failed" }
} else {
    Write-Host "  (skip performance-report.md: run scripts/perf-db.ps1 first)"
}
Write-Step "Docs regenerated under docs/database/"
