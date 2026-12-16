# 09 — Dataset Manifest

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.4, checksum `e4cb68ab83edd6ce…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Nguồn: `knowledge/manifests/dataset-manifest.json` (sinh bởi `npm run kb:manifest`; phiên bản patch chỉ tăng khi checksum đổi).

- **dataset_id**: nova-knowledge
- **dataset_version**: 0.1.4
- **schema_version**: 1.0.0
- **created_at**: 2026-12-16T06:27:55.215Z
- **updated_at**: 2026-12-16T06:53:14.257Z
- **scope_note**: Batch 0 — lát cắt SQL Transactions (PostgreSQL 18, SQLite 3). Không có bản ghi nào được chuyên gia phê duyệt; mọi nội dung là PREVIEW.
- **source_count**: 29
- **sources_read**: 26
- **sources_commercial_reuse**: 26
- **approved_count**: 0
- **published_count**: 0
- **rejected_count**: 0
- **checksum**: e4cb68ab83edd6ce50a1da450834b50efc1eccb3b190540f24160c74672b3096

## Số bản ghi

```json
{
  "record_count": {
    "knowledge_units": 14,
    "claims": 59,
    "evidence": 85,
    "relationships": 22,
    "test_cases": 59,
    "assessments": 56,
    "exercises": 7
  },
  "verified_count": {
    "claims_primary_source_supported": 59,
    "claims_multiple_sources_supported": 8,
    "claims_technically_tested": 51,
    "claims_human_reviewed": 0,
    "evidence_snapshot_matched": 85
  },
  "technical_tests": {
    "executed": 59,
    "pass": 59,
    "fail": 0,
    "env_unavailable": 0,
    "engines": [
      "postgresql 18.6",
      "sqlite 3.53.4"
    ]
  },
  "review_status": {
    "knowledge_units": {
      "PENDING_REVIEW": 14
    },
    "assessments": {
      "PENDING_REVIEW": 56
    },
    "exercises": {
      "PENDING_REVIEW": 7
    }
  },
  "license_summary": {
    "COMMERCIAL_REUSE_ALLOWED": 26,
    "UNKNOWN_LICENSE": 3
  },
  "taxonomy": {
    "DOMAIN:ACTIVE": 13,
    "SUBJECT:PLANNED": 205,
    "SUBJECT:ACTIVE": 1,
    "DOMAIN:PLANNED": 2,
    "MODULE:ACTIVE": 1,
    "TOPIC:ACTIVE": 4,
    "TOPIC:PLANNED": 1
  },
  "sources_by_access_status": {
    "CONTENT_INSPECTED": 4,
    "METADATA_VERIFIED": 1,
    "EVIDENCE_EXTRACTED": 22,
    "ACCESSIBLE": 2
  }
}
```

## Tệp và checksum

| Tệp | sha256 | Byte |
|---|---|---|
| `knowledge/config/taxonomy.json` | `0937333012f9f489…` | 67082 |
| `knowledge/catalog/sources.jsonl` | `dbd1440dacbdbed3…` | 38075 |
| `knowledge/staging/knowledge-units.jsonl` | `312e7114ce2fddfb…` | 41483 |
| `knowledge/staging/claims.jsonl` | `b8406d7097c45cbe…` | 35489 |
| `knowledge/evidence/evidence.jsonl` | `3996b0000b5f20b4…` | 64035 |
| `knowledge/graph/relationships.jsonl` | `450a86a306044999…` | 4898 |
| `knowledge/tests/test-cases.jsonl` | `aabdc7176b374b16…` | 31231 |
| `knowledge/reports/technical-results.jsonl` | `b7884ac3195ddacd…` | 8171 |
| `knowledge/assessments/assessments.jsonl` | `19966ee2394f3910…` | 44731 |
| `knowledge/exercises/exercises.jsonl` | `aff1849a5090ef67…` | 6337 |
