# 08 — Data Quality Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.4, checksum `e4cb68ab83edd6ce…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Quality gate chạy lúc: 2026-12-16T06:53:13.583Z · Lỗi: **0** · Cảnh báo: **0**

## Bằng chứng

- Evidence record: 85; khớp nguyên văn với snapshot tài liệu gốc: 85 / 85 (kiểm lúc 2026-12-16T06:53:12.774Z).
- Người đánh giá mức hỗ trợ: AI_AGENT — **chưa có chuyên gia (HUMAN_EXPERT)**.

## Mức xác minh của claim (59 claim)

- PRIMARY_SOURCE_SUPPORTED: 59
- TECHNICALLY_TESTED: 51
- MULTIPLE_SOURCES_SUPPORTED: 8
- Claim chưa có test kỹ thuật: `CL-SQL-TXN-001-05`, `CL-SQL-TXN-002-01`, `CL-SQL-TXN-002-05`, `CL-SQL-TXN-005-03`, `CL-SQL-TXN-005-04`, `CL-SQL-TXN-005-05`, `CL-SQL-QUERY-001-03`, `CL-SQL-QUERY-001-04`
- MULTIPLE_SOURCES_SUPPORTED = 8: các trang của cùng một bộ tài liệu (cùng nhà xuất bản) không được tính là nguồn độc lập.

## Trạng thái kiểm duyệt

- Knowledge unit: PENDING_REVIEW 14
- Câu hỏi: PENDING_REVIEW 56
- Bài thực hành: PENDING_REVIEW 7
- Quan hệ graph: PENDING_REVIEW 22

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

## Vấn đề còn mở

Không có lỗi hay cảnh báo.
