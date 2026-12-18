# 09 — Dataset Manifest

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.14, checksum `62d22aedebbabc48…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Nguồn: `knowledge/manifests/dataset-manifest.json` (sinh bởi `npm run kb:manifest`; phiên bản patch chỉ tăng khi checksum đổi).

- **dataset_id**: nova-knowledge
- **dataset_version**: 0.1.14
- **schema_version**: 1.0.0
- **created_at**: 2026-12-16T06:27:55.215Z
- **updated_at**: 2026-12-18T09:58:15.721Z
- **scope_note**: Batch 0 — lát cắt SQL Transactions (PostgreSQL 18, SQLite 3). Không có bản ghi nào được chuyên gia phê duyệt; mọi nội dung là PREVIEW.
- **source_count**: 57
- **sources_read**: 51
- **sources_commercial_reuse**: 54
- **approved_count**: 0
- **published_count**: 0
- **rejected_count**: 0
- **checksum**: 62d22aedebbabc4875b8adfe4f9280f7b7694a66cd0b2281c74eebd0c570e27c

## Số bản ghi

```json
{
  "record_count": {
    "knowledge_units": 27,
    "claims": 125,
    "evidence": 201,
    "relationships": 46,
    "test_cases": 125,
    "assessments": 108,
    "exercises": 13
  },
  "verified_count": {
    "claims_primary_source_supported": 125,
    "claims_multiple_sources_supported": 33,
    "claims_technically_tested": 110,
    "claims_human_reviewed": 0,
    "evidence_snapshot_matched": 201
  },
  "technical_tests": {
    "executed": 125,
    "pass": 125,
    "fail": 0,
    "env_unavailable": 0,
    "engines": [
      "postgresql 18.6",
      "sqlite 3.53.4"
    ]
  },
  "review_status": {
    "knowledge_units": {
      "PENDING_REVIEW": 27
    },
    "assessments": {
      "PENDING_REVIEW": 108
    },
    "exercises": {
      "PENDING_REVIEW": 13
    }
  },
  "license_summary": {
    "COMMERCIAL_REUSE_ALLOWED": 54,
    "UNKNOWN_LICENSE": 3
  },
  "taxonomy": {
    "DOMAIN:ACTIVE": 13,
    "SUBJECT:PLANNED": 205,
    "SUBJECT:ACTIVE": 1,
    "DOMAIN:PLANNED": 2,
    "MODULE:ACTIVE": 1,
    "TOPIC:ACTIVE": 8
  },
  "sources_by_access_status": {
    "CONTENT_INSPECTED": 4,
    "METADATA_VERIFIED": 1,
    "EVIDENCE_EXTRACTED": 47,
    "ACCESSIBLE": 5
  }
}
```

## Tệp và checksum

| Tệp | sha256 | Byte |
|---|---|---|
| `knowledge/config/taxonomy.json` | `15d1788f7ab58fef…` | 69239 |
| `knowledge/catalog/sources.jsonl` | `446629ab5176039a…` | 74288 |
| `knowledge/staging/knowledge-units.jsonl` | `4c147e0e2ed24476…` | 80531 |
| `knowledge/staging/claims.jsonl` | `9774b47260839cd2…` | 75729 |
| `knowledge/evidence/evidence.jsonl` | `cdb641e568720a21…` | 150024 |
| `knowledge/graph/relationships.jsonl` | `c7a1c0d1a5b0731a…` | 9991 |
| `knowledge/tests/test-cases.jsonl` | `ee00e7664ba0645e…` | 70965 |
| `knowledge/reports/technical-results.jsonl` | `37e6d52deede4c45…` | 17293 |
| `knowledge/assessments/assessments.jsonl` | `036bf38e261db8d6…` | 89350 |
| `knowledge/exercises/exercises.jsonl` | `3e6f7ffe300ab5d3…` | 11564 |
