# 09 — Dataset Manifest

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.2, checksum `1fc73947e5cf92e5…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Nguồn: `knowledge/manifests/dataset-manifest.json` (sinh bởi `npm run kb:manifest`; phiên bản patch chỉ tăng khi checksum đổi).

- **dataset_id**: nova-knowledge
- **dataset_version**: 0.1.2
- **schema_version**: 1.0.0
- **created_at**: 2026-12-16T06:27:55.215Z
- **updated_at**: 2026-12-16T06:40:20.174Z
- **scope_note**: Batch 0 — lát cắt SQL Transactions (PostgreSQL 18, SQLite 3). Không có bản ghi nào được chuyên gia phê duyệt; mọi nội dung là PREVIEW.
- **source_count**: 17
- **sources_read**: 16
- **sources_commercial_reuse**: 14
- **approved_count**: 0
- **published_count**: 0
- **rejected_count**: 0
- **checksum**: 1fc73947e5cf92e5e7a887f71cf7c4ce1f7316b70af1c537d806861b40f594e1

## Số bản ghi

```json
{
  "record_count": {
    "knowledge_units": 5,
    "claims": 31,
    "evidence": 43,
    "relationships": 9,
    "test_cases": 29,
    "assessments": 27,
    "exercises": 4
  },
  "verified_count": {
    "claims_primary_source_supported": 31,
    "claims_multiple_sources_supported": 0,
    "claims_technically_tested": 25,
    "claims_human_reviewed": 0,
    "evidence_snapshot_matched": 43
  },
  "technical_tests": {
    "executed": 29,
    "pass": 29,
    "fail": 0,
    "env_unavailable": 0,
    "engines": [
      "postgresql 18.6",
      "sqlite 3.53.4"
    ]
  },
  "review_status": {
    "knowledge_units": {
      "PENDING_REVIEW": 5
    },
    "assessments": {
      "PENDING_REVIEW": 27
    },
    "exercises": {
      "PENDING_REVIEW": 4
    }
  },
  "license_summary": {
    "COMMERCIAL_REUSE_ALLOWED": 14,
    "UNKNOWN_LICENSE": 3
  },
  "taxonomy": {
    "DOMAIN:ACTIVE": 13,
    "SUBJECT:PLANNED": 205,
    "SUBJECT:ACTIVE": 1,
    "DOMAIN:PLANNED": 2,
    "MODULE:ACTIVE": 1,
    "TOPIC:PLANNED": 4,
    "TOPIC:ACTIVE": 1
  },
  "sources_by_access_status": {
    "CONTENT_INSPECTED": 4,
    "METADATA_VERIFIED": 1,
    "EVIDENCE_EXTRACTED": 12
  }
}
```

## Tệp và checksum

| Tệp | sha256 | Byte |
|---|---|---|
| `knowledge/config/taxonomy.json` | `1f5eb413d1d39ea2…` | 66552 |
| `knowledge/catalog/sources.jsonl` | `37a66d8b136a9362…` | 21941 |
| `knowledge/staging/knowledge-units.jsonl` | `066a59e843480dee…` | 16287 |
| `knowledge/staging/claims.jsonl` | `2f54eff78cd74385…` | 17861 |
| `knowledge/evidence/evidence.jsonl` | `fa259daa41d56102…` | 32485 |
| `knowledge/graph/relationships.jsonl` | `0dcbe2a663e642b7…` | 2104 |
| `knowledge/tests/test-cases.jsonl` | `c81e8dd35efd5b66…` | 14079 |
| `knowledge/reports/technical-results.jsonl` | `29f798dd63a2fea0…` | 4021 |
| `knowledge/assessments/assessments.jsonl` | `f23c6b20f300ecee…` | 21735 |
| `knowledge/exercises/exercises.jsonl` | `a7dd7e14aeb805c1…` | 3571 |
