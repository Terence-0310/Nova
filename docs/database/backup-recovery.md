# Sao lưu và khôi phục — Nova v3.0 Marketplace

## 1. Công cụ

| Script | Việc làm |
|---|---|
| `scripts/backup-db.ps1` | `pg_dump -Fc -Z6` (custom format, nén) + `pg_dumpall --roles-only --no-role-passwords` + file `.sha256` + kiểm tra đọc mục lục (`pg_restore --list`) |
| `scripts/backup-db.ps1 -SchemaOnly` | Chỉ cấu trúc schema `nova` (SQL thuần, không dữ liệu) |
| `scripts/restore-db.ps1 -File <dump> -Verify` | Khôi phục vào database **riêng** `nova_restore_check` rồi kiểm tra (không đụng `nova_dev`) |
| `scripts/restore-db.ps1 -File <dump> -Target nova_dev -ConfirmOverwriteDev` | Khôi phục đè dev (chỉ khi thực sự cần, phải xác nhận tường minh) |
| `scripts/upgrade-check.ps1 -File <dump v2>` | Diễn tập nâng cấp v2 → v3 trên bản sao `nova_upgrade_check` (xem `marketplace-migration-report.md`) |
| `scripts/health-check.ps1` | Trạng thái container, kết nối, kích thước, cache hit, giao dịch treo, phiên bản schema, consistency, tuổi bản backup gần nhất |

Bản backup ghi vào `database/backup/` trên máy host, **ngoài volume PostgreSQL**. Thư mục nằm trong `.gitignore`: **không commit backup** (có dữ liệu cá nhân demo và dữ liệu tài chính mô phỏng). Bản chụp trước chuyển đổi v3 được giữ riêng ở `database/backup/pre-v3/`.

## 2. Quy trình

```powershell
.\scripts\backup-db.ps1                                          # full: nova_dev_<timestamp>.dump + .sha256 + roles_<timestamp>.sql
.\scripts\restore-db.ps1 -File nova_dev_<timestamp>.dump -Verify   # bắt buộc sau mỗi backup quan trọng
```

| Test | Kiểm tra tự động |
|---|---|
| TC-BAK-001 | SHA-256 của file khớp checksum đã ghi |
| TC-BAK-002 | `pg_restore --single-transaction --exit-on-error` thành công (lỗi → không có database dở dang) |
| TC-BAK-003 | Số dòng **từng bảng** giống hệt database nguồn |
| TC-BAK-004 | `consistency_checks.sql` (bất biến marketplace: tồn = sổ kho, tổng đơn cha = Σ đơn con, phân bổ, ledger, kỳ đối soát…) = 0 vi phạm |
| TC-BAK-005 | `flyway validate` hợp lệ (lịch sử + checksum migration còn nguyên) |
| TC-BAK-006 | Quyền least privilege của `nova_app` còn nguyên |

Một file backup **chỉ được coi là tốt khi đã qua Verify.**

## 3. Kết quả thực tế (02.12.2026, schema V032)

| Hạng mục | Kết quả |
|---|---|
| Nguồn | `nova_dev` (dữ liệu legacy v2 đã backfill + dữ liệu demo marketplace, 20 MB) |
| Backup | `nova_dev_20261202_110506.dump`, 830.336 byte, 1.736 mục TOC, dump 1,9 s |
| Restore vào `nova_restore_check` | Thành công, 0,9 s |
| Verify | TC-BAK-001…006: **PASS** — số dòng giống hệt ở cả **74 bảng** (73 bảng nghiệp vụ + lịch sử Flyway) |
| Backup trước chuyển đổi | `pre-v3/nova_dev_20261202_031332.dump` (V018, 510.645 byte) — được dùng cho diễn tập nâng cấp TC-UPG-001…007: **PASS** |

## 4. Disaster recovery

| Tình huống | Cách xử lý |
|---|---|
| Xóa nhầm dữ liệu dev | `restore-db.ps1 -File <dump gần nhất> -Target nova_dev -ConfirmOverwriteDev` |
| Migration v3 gây lỗi trên môi trường có dữ liệu | Không rollback bằng tay. Khôi phục bản backup chụp ngay trước migration (quy trình §2 + `upgrade-check.ps1` đã diễn tập trước) |
| Mất volume Docker | 1) `setup-db.ps1` (container, role, DB, migrate rỗng). 2) Restore dump vào `nova_dev`. File `roles_*.sql` dùng khi khôi phục sang cluster khác |
| Khôi phục sang máy/cluster mới | Cài Docker → `setup-db.ps1` → copy dump vào `database/backup/` → restore. Mật khẩu role lấy từ `.env` của máy mới (không có trong backup) |
| Production (định hướng) | Managed PostgreSQL có **PITR** (WAL archiving, ví dụ RPO ≤ 5 phút, RTO ≤ 1 giờ) + `pg_dump` hằng ngày giữ 30 ngày, sao chép sang vùng khác, mã hóa khi lưu. Diễn tập khôi phục hằng tháng bằng chính quy trình Verify. Dữ liệu tài chính (ledger, settlement) cần thời hạn lưu theo quy định kế toán — PROCESS, chưa quyết định |

## 5. Lịch đề xuất

| Môi trường | Tần suất | Lưu giữ |
|---|---|---|
| Dev | Trước mỗi lần reset/migration lớn | Tùy người dùng |
| Pilot/production | `pg_dump` hằng ngày + PITR liên tục; backup bắt buộc trước mỗi đợt đối soát/chi trả | 30 ngày dump, 7 ngày WAL |

Giới hạn hiện tại: chưa có lịch tự động (cron/Task Scheduler) và chưa có lưu trữ ngoài máy — việc của giai đoạn triển khai.
