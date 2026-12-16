# 08 — Data Quality Report

> Tệp này được sinh tự động bởi `npm run kb:reports` từ dữ liệu trong `knowledge/` (dataset 0.1.2, checksum `1fc73947e5cf92e5…`). Không sửa tay — sửa dữ liệu rồi chạy lại.

Quality gate chạy lúc: 2026-12-16T06:40:19.452Z · Lỗi: **0** · Cảnh báo: **0**

## Bằng chứng

- Evidence record: 43; khớp nguyên văn với snapshot tài liệu gốc: 43 / 43 (kiểm lúc 2026-12-16T06:40:18.732Z).
- Người đánh giá mức hỗ trợ: AI_AGENT — **chưa có chuyên gia (HUMAN_EXPERT)**.

## Mức xác minh của claim (31 claim)

- PRIMARY_SOURCE_SUPPORTED: 31
- TECHNICALLY_TESTED: 25
- Claim chưa có test kỹ thuật: `CL-SQL-TXN-001-05`, `CL-SQL-TXN-002-01`, `CL-SQL-TXN-002-05`, `CL-SQL-TXN-005-03`, `CL-SQL-TXN-005-04`, `CL-SQL-TXN-005-05`
- MULTIPLE_SOURCES_SUPPORTED = 0: các trang của cùng một bộ tài liệu (cùng nhà xuất bản) không được tính là nguồn độc lập.

## Trạng thái kiểm duyệt

- Knowledge unit: PENDING_REVIEW 5
- Câu hỏi: PENDING_REVIEW 27
- Bài thực hành: PENDING_REVIEW 4
- Quan hệ graph: PENDING_REVIEW 9

## Gate theo đơn vị kiến thức

| KU | Trạng thái tự động | Test PASS | Claim chưa test |
|---|---|---|---|
| `KU-SQL-TXN-001` | PENDING_REVIEW | 4/4 | 1 |
| `KU-SQL-TXN-002` | PENDING_REVIEW | 4/4 | 2 |
| `KU-SQL-TXN-003` | PENDING_REVIEW | 6/6 | 0 |
| `KU-SQL-TXN-004` | PENDING_REVIEW | 7/7 | 0 |
| `KU-SQL-TXN-005` | PENDING_REVIEW | 4/4 | 3 |

## Vấn đề còn mở

Không có lỗi hay cảnh báo.
