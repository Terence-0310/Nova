# 09 — Dataset Manifest

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.8, checksum `1d0cbd3fa890ebb3…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Nguồn: `knowledge/manifests/dataset-manifest.json` (sinh bởi `npm run kb:manifest`; phiên bản patch chỉ tăng khi checksum đổi).

- **dataset_id**: nova-knowledge
- **dataset_version**: 0.1.8
- **schema_version**: 1.0.0
- **created_at**: 2026-12-16T06:27:55.215Z
- **updated_at**: 2026-12-16T07:20:02.066Z
- **scope_note**: Batch 0 — lát cắt SQL Transactions (PostgreSQL 18, SQLite 3). Không có bản ghi nào được chuyên gia phê duyệt; mọi nội dung là PREVIEW.
- **source_count**: 44
- **sources_read**: 39
- **sources_commercial_reuse**: 41
- **approved_count**: 0
- **published_count**: 0
- **rejected_count**: 0
- **checksum**: 1d0cbd3fa890ebb32d6ac393377c6edd56f439f8d07927ab2e710068be9fcaef

## Số bản ghi

```json
{
  "record_count": {
    "knowledge_units": 21,
    "claims": 101,
    "evidence": 152,
    "relationships": 36,
    "test_cases": 98,
    "assessments": 87,
    "exercises": 10
  },
  "verified_count": {
    "claims_primary_source_supported": 101,
    "claims_multiple_sources_supported": 22,
    "claims_technically_tested": 89,
    "claims_human_reviewed": 0,
    "evidence_snapshot_matched": 152
  },
  "technical_tests": {
    "executed": 98,
    "pass": 98,
    "fail": 0,
    "env_unavailable": 0,
    "engines": [
      "postgresql 18.6",
      "sqlite 3.53.4"
    ]
  },
  "review_status": {
    "knowledge_units": {
      "PENDING_REVIEW": 21
    },
    "assessments": {
      "PENDING_REVIEW": 87
    },
    "exercises": {
      "PENDING_REVIEW": 10
    }
  },
  "license_summary": {
    "COMMERCIAL_REUSE_ALLOWED": 41,
    "UNKNOWN_LICENSE": 3
  },
  "taxonomy": {
    "DOMAIN:ACTIVE": 13,
    "SUBJECT:PLANNED": 205,
    "SUBJECT:ACTIVE": 1,
    "DOMAIN:PLANNED": 2,
    "MODULE:ACTIVE": 1,
    "TOPIC:ACTIVE": 6
  },
  "sources_by_access_status": {
    "CONTENT_INSPECTED": 4,
    "METADATA_VERIFIED": 1,
    "EVIDENCE_EXTRACTED": 35,
    "ACCESSIBLE": 4
  }
}
```

## Tệp và checksum

| Tệp | sha256 | Byte |
|---|---|---|
| `knowledge/config/taxonomy.json` | `c1d02c5ba79ef0ee…` | 68072 |
| `knowledge/catalog/sources.jsonl` | `7c44d915256b100c…` | 57368 |
| `knowledge/staging/knowledge-units.jsonl` | `b1781b4c5018bc2b…` | 62333 |
| `knowledge/staging/claims.jsonl` | `f0e55d7d59c27ded…` | 60759 |
| `knowledge/evidence/evidence.jsonl` | `ea808880cc473478…` | 113742 |
| `knowledge/graph/relationships.jsonl` | `f9bced959fea79de…` | 7866 |
| `knowledge/tests/test-cases.jsonl` | `fda26db2ee5cda7c…` | 54814 |
| `knowledge/reports/technical-results.jsonl` | `f875a30f8d6a169f…` | 13562 |
| `knowledge/assessments/assessments.jsonl` | `5f7010ebfd23fc29…` | 70299 |
| `knowledge/exercises/exercises.jsonl` | `9457fc453876a3b4…` | 9176 |
