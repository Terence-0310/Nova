# 08 — Data Quality Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.8, checksum `1d0cbd3fa890ebb3…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Quality gate chạy lúc: 2026-12-16T07:20:01.495Z · Lỗi: **0** · Cảnh báo: **0**

## Bằng chứng

- Evidence record: 152; khớp nguyên văn với snapshot tài liệu gốc: 152 / 152 (kiểm lúc 2026-12-16T07:20:00.651Z).
- Người đánh giá mức hỗ trợ: AI_AGENT — **chưa có chuyên gia (HUMAN_EXPERT)**.

## Mức xác minh của claim (101 claim)

- PRIMARY_SOURCE_SUPPORTED: 101
- TECHNICALLY_TESTED: 89
- MULTIPLE_SOURCES_SUPPORTED: 22
- Claim chưa có test kỹ thuật: `CL-SQL-TXN-001-05`, `CL-SQL-TXN-002-01`, `CL-SQL-TXN-002-05`, `CL-SQL-TXN-005-03`, `CL-SQL-TXN-005-04`, `CL-SQL-TXN-005-05`, `CL-SQL-QUERY-001-03`, `CL-SQL-QUERY-001-04`, `CL-SQL-DML-002-06`, `CL-SQL-DML-003-06`, `CL-SQL-DML-003-07`, `CL-SQL-DML-004-06`
- MULTIPLE_SOURCES_SUPPORTED = 22: các trang của cùng một bộ tài liệu (cùng nhà xuất bản) không được tính là nguồn độc lập.

## Trạng thái kiểm duyệt

- Knowledge unit: PENDING_REVIEW 21
- Câu hỏi: PENDING_REVIEW 87
- Bài thực hành: PENDING_REVIEW 10
- Quan hệ graph: PENDING_REVIEW 36

## Gate theo đơn vị kiến thức

| KU | Trạng thái tự động | Test PASS | Claim chưa test |
|---|---|---|---|
| `KU-SQL-TXN-001` | PENDING_REVIEW | 4/4 | 1 |
| `KU-SQL-TXN-002` | PENDING_REVIEW | 4/4 | 2 |
| `KU-SQL-TXN-003` | PENDING_REVIEW | 6/6 | 0 |
| `KU-SQL-TXN-004` | PENDING_REVIEW | 7/7 | 0 |
| `KU-SQL-TXN-005` | PENDING_REVIEW | 4/4 | 3 |
| `KU-SQL-QUERY-001` | PENDING_REVIEW | 1/1 | 2 |
| `KU-SQL-QUERY-002` | PENDING_REVIEW | 4/4 | 0 |
| `KU-SQL-QUERY-003` | PENDING_REVIEW | 2/2 | 0 |
| `KU-SQL-JOIN-001` | PENDING_REVIEW | 2/2 | 0 |
| `KU-SQL-JOIN-002` | PENDING_REVIEW | 5/5 | 0 |
| `KU-SQL-JOIN-003` | PENDING_REVIEW | 1/1 | 0 |
| `KU-SQL-CONSTRAINT-001` | PENDING_REVIEW | 3/3 | 0 |
| `KU-SQL-CONSTRAINT-002` | PENDING_REVIEW | 4/4 | 0 |
| `KU-SQL-CONSTRAINT-003` | PENDING_REVIEW | 4/4 | 0 |
| `KU-SQL-DML-001` | PENDING_REVIEW | 5/5 | 0 |
| `KU-SQL-DML-002` | PENDING_REVIEW | 6/6 | 1 |
| `KU-SQL-DML-003` | PENDING_REVIEW | 3/3 | 2 |
| `KU-SQL-DML-004` | PENDING_REVIEW | 5/5 | 1 |
| `KU-SQL-AGG-001` | PENDING_REVIEW | 6/6 | 0 |
| `KU-SQL-AGG-002` | PENDING_REVIEW | 5/5 | 0 |
| `KU-SQL-AGG-003` | PENDING_REVIEW | 5/5 | 0 |

## Vấn đề còn mở

Không có lỗi hay cảnh báo.
