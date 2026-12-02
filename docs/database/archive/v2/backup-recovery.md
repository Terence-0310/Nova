> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Sao lưu và khôi phục

## 1. Công cụ

| Script | Việc làm |
|---|---|
| `scripts/backup-db.ps1` | `pg_dump -Fc -Z6` (custom format, nén) + `pg_dumpall --roles-only --no-role-passwords` + file `.sha256` + kiểm tra đọc mục lục (`pg_restore --list`) |
| `scripts/backup-db.ps1 -SchemaOnly` | Chỉ cấu trúc schema `nova` (SQL thuần, không dữ liệu) |
| `scripts/restore-db.ps1 -File <dump> -Verify` | Khôi phục vào database **riêng** `nova_restore_check` rồi kiểm tra |
| `scripts/restore-db.ps1 -File <dump> -Target nova_dev -ConfirmOverwriteDev` | Khôi phục đè dev (chỉ khi thực sự cần) |
| `scripts/health-check.ps1` | Trạng thái container, kết nối, kích thước, cache hit, giao dịch treo, phiên bản schema, consistency, tuổi bản backup gần nhất |

Bản backup được ghi vào `database/backup/` trên máy host, **ngoài volume PostgreSQL**. Thư mục này nằm trong `.gitignore`, nên **không commit backup** vì có dữ liệu cá nhân.

## 2. Quy trình

### Backup
```powershell
.\scripts\backup-db.ps1                 # full: nova_dev_<timestamp>.dump + .sha256 + roles_<timestamp>.sql
.\scripts\backup-db.ps1 -SchemaOnly     # nova_dev_schema_<timestamp>.sql
```

### Restore + Verify (bắt buộc sau mỗi backup quan trọng)
```powershell
.\scripts\restore-db.ps1 -File nova_dev_20261202_030140.dump -Verify
```
Các bước kiểm tra tự động:

| Test | Kiểm tra |
|---|---|
| TC-BAK-001 | SHA-256 của file khớp checksum đã ghi |
| TC-BAK-002 | `pg_restore --single-transaction --exit-on-error` thành công (lỗi → không có database dở dang) |
| TC-BAK-003 | Số dòng **từng bảng** giống hệt database nguồn |
| TC-BAK-004 | `consistency_checks.sql` = 0 vi phạm trên bản khôi phục |
| TC-BAK-005 | `flyway validate` hợp lệ (lịch sử + checksum migration còn nguyên) |
| TC-BAK-006 | Quyền least privilege của `nova_app` còn nguyên |

Một file backup **chỉ được coi là tốt khi đã qua Verify.**

## 3. Kết quả thực tế (02.12.2026)

| Hạng mục | Kết quả |
|---|---|
| Nguồn | `nova_dev` (dữ liệu demo, 15 MB) |
| Backup | `nova_dev_20261202_030140.dump`, 510.645 byte, 1.133 mục TOC, dump < 1 s |
| Restore vào `nova_restore_check` | Thành công, khoảng 0,6 s |
| Verify | TC-BAK-001…006: **PASS** (xem test-report.md) |
| Phát hiện trong quá trình | Một bản backup cũ, chụp trước khi sửa V016, bị `flyway validate` **từ chối** vì checksum lệch. Cơ chế hoạt động đúng: bản backup không khớp bộ migration hiện tại sẽ được báo, không âm thầm dùng. |

## 4. Disaster recovery

| Tình huống | Cách xử lý |
|---|---|
| Xóa nhầm dữ liệu dev | `restore-db.ps1 -File <dump gần nhất> -Target nova_dev -ConfirmOverwriteDev` |
| Mất volume Docker | 1) `setup-db.ps1` (tạo container, role, DB, migrate rỗng). 2) Restore dump vào `nova_dev`. Role đã có nhờ bootstrap. File `roles_*.sql` dùng khi khôi phục sang cluster khác. |
| Khôi phục sang máy/cluster mới | Cài Docker → `setup-db.ps1` → copy file dump vào `database/backup/` → restore. Mật khẩu role lấy từ `.env` của máy mới (không có trong backup). |
| Production (định hướng) | Dùng managed PostgreSQL có **PITR** (WAL archiving, ví dụ RPO ≤ 5 phút, RTO ≤ 1 giờ) + `pg_dump` hằng ngày giữ 30 ngày, sao chép sang vùng khác, mã hóa khi lưu. Diễn tập khôi phục hằng tháng bằng chính quy trình Verify ở trên. |

## 5. Lịch đề xuất

| Môi trường | Tần suất | Lưu giữ |
|---|---|---|
| Dev | Trước mỗi lần reset/migration lớn | Tùy người dùng |
| Pilot/production | `pg_dump` hằng ngày + PITR liên tục | 30 ngày dump, 7 ngày WAL |

Giới hạn hiện tại: chưa có lịch tự động (cron/Task Scheduler) và chưa có lưu trữ ngoài máy. Đây là việc của giai đoạn triển khai.
