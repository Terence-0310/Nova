# Nova — Mua đúng món. Sống đúng gu.

Ứng dụng thương mại điện tử B2C (một người bán) cho người trẻ: phụ kiện công nghệ và góc học tập/làm việc.
Repository này hiện chứa **Phase 01 — Database Foundation**: PostgreSQL 18, Flyway, dữ liệu mẫu, kiểm thử tự động và tài liệu.
Backend (Spring Boot) và app Flutter thuộc các phase sau.

## 1. Yêu cầu

- Windows 10/11 + **Docker Desktop** (hoặc Linux + Docker Engine/Compose v2)
- Python 3.10+ (chỉ để sinh tài liệu và báo cáo)
- Không cần cài PostgreSQL. Mọi thứ chạy trong container. Cổng host mặc định **55432** để tránh đụng PostgreSQL có sẵn trên máy (5432).

## 2. Cài đặt lần đầu (thành viên mới)

```powershell
cd Nova
Copy-Item .env.example .env        # rồi sửa 4 mật khẩu trong .env (không commit file này)
.\scripts\setup-db.ps1              # build image, chạy container, tạo role + database, migrate nova_dev
.\scripts\seed-db.ps1               # nạp dữ liệu demo (chỉ nova_dev, một transaction)
.\scripts\test-db.ps1               # chạy toàn bộ test (tạo lại nova_test), sinh docs/database/test-report.md
.\scripts\health-check.ps1          # kiểm tra sức khỏe
```

Nếu PowerShell chặn script: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` (hoặc `powershell -ExecutionPolicy Bypass -File .\scripts\setup-db.ps1`).

Linux/macOS: `./scripts/nova-db.sh setup | seed | test | migrate | backup | restore <file> | health | start | stop`.

## 3. Lệnh thường dùng

| Lệnh | Việc làm |
|---|---|
| `.\scripts\start-db.ps1` / `stop-db.ps1` | Bật/tắt container (dữ liệu giữ trong volume `nova_pgdata`) |
| `.\scripts\migrate-db.ps1 [-Command info\|validate] [-Database nova_test]` | Flyway (không bao giờ `clean`) |
| `.\scripts\seed-db.ps1 -Reset` | **Xóa** nova_dev, migrate lại từ đầu và seed (tái lập 100%) |
| `.\scripts\test-db.ps1` | 174 assertion pgTAP + 8 kiểm tra migration/dữ liệu |
| `.\scripts\backup-db.ps1 [-SchemaOnly]` | Sao lưu ra `database/backup/` (git-ignored) |
| `.\scripts\restore-db.ps1 -File <tên.dump> -Verify` | Khôi phục vào `nova_restore_check` và kiểm tra |
| `.\scripts\perf-db.ps1` | Dựng `nova_perf` (200k đơn) và đo EXPLAIN ANALYZE |
| `.\scripts\generate-docs.ps1` | Sinh lại data dictionary, ERD, business rules, test/performance report |

Kết nối bằng DBeaver/psql: host `127.0.0.1`, port `55432`, database `nova_dev`, user `nova_readonly` (chỉ đọc) hoặc `nova_app`, mật khẩu trong `.env`.

## 4. Dữ liệu demo

- 24 khách hàng + 3 nhân viên + 1 quản trị, **người không có thật** (email `@example.com`).
- Mật khẩu mọi tài khoản demo: `NovaDemo@2026` (chỉ môi trường dev). Ví dụ: `an.nguyen@example.com`, `staff.cskh@nova.example.com`, `admin@nova.example.com`.
- 10 danh mục, 12 thương hiệu (6 phụ kiện **hư cấu**, 6 hãng thiết bị), 38 sản phẩm, 65 SKU, 25 model thiết bị, 53 kết luận tương thích đánh dấu `ILLUSTRATIVE`, 80 đơn đủ 7 trạng thái, thanh toán/vận chuyển/đổi trả/bảo hành/đánh giá mẫu (`is_sample`).
- Giá và thông số là **minh họa**, không phải báo giá hay dữ liệu kinh doanh thật.

## 5. Cấu trúc

```
Nova/
  docker-compose.yml       PostgreSQL 18.7 (+pgTAP) và Flyway 13.12.2 (profile tools)
  .env.example             biến môi trường mẫu
  database/
    docker/                Dockerfile image dev/test
    config/                bootstrap-cluster.sql (role + database, idempotent)
    migrations/            V001..V018 + afterConnect.sql (Flyway)
    seeds/                 dữ liệu demo (chỉ nova_dev); performance/ = dataset hiệu năng
    tests/                 pgTAP (01..07, 99_concurrency), fixtures/, support/ (nova_sim, helpers)
    queries/               business_queries.sql (Q01–Q16), consistency_checks.sql
    scripts/               recreate-database.sql, sinh tài liệu/báo cáo (Python)
    backup/                bản sao lưu (git-ignored)
  docs/database/           tài liệu thiết kế (xem bên dưới)
  scripts/                 PowerShell + nova-db.sh
```

## 6. Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [environment-audit](docs/database/environment-audit.md) | Kiểm tra môi trường, lựa chọn phiên bản |
| [business-requirements](docs/database/business-requirements.md) · [assumptions](docs/database/assumptions.md) | Yêu cầu theo domain (CORE/EXTENSION/FUTURE), giả định, mâu thuẫn |
| [business-rules](docs/database/business-rules.md) | 71 quy tắc nghiệp vụ, tầng thực thi, test tương ứng |
| [conceptual-model](docs/database/conceptual-model.md) · [logical-model](docs/database/logical-model.md) · [diagrams](docs/database/diagrams/README.md) | Thực thể, quan hệ, ERD theo domain (sinh từ schema) |
| [physical-model](docs/database/physical-model.md) · [data-dictionary](docs/database/data-dictionary.md) · [normalization-report](docs/database/normalization-report.md) | Thiết kế PostgreSQL, từ điển dữ liệu (sinh tự động), chuẩn hóa |
| [transaction-design](docs/database/transaction-design.md) · [indexing-strategy](docs/database/indexing-strategy.md) · [security-model](docs/database/security-model.md) | Đồng thời, index, phân quyền |
| [migration-guide](docs/database/migration-guide.md) · [backup-recovery](docs/database/backup-recovery.md) | Vận hành |
| [test-report](docs/database/test-report.md) · [performance-report](docs/database/performance-report.md) | Kết quả kiểm thử và hiệu năng (sinh từ lần chạy thật) |
| [future-expansion](docs/database/future-expansion.md) · [backend-handoff](docs/database/backend-handoff.md) · [adr/](docs/database/adr/) | Định hướng mở rộng, bàn giao Phase 02, quyết định kiến trúc |
| [completion-report](docs/database/completion-report.md) | Báo cáo tổng kết Phase 01 |

## 7. Quy tắc làm việc

- Thay đổi schema **chỉ** bằng migration mới `V0NN__*.sql`. Không sửa migration đã chia sẻ.
- Không commit `.env`, file backup, kết quả test (`database/tests/results/`).
- Chạy `test-db.ps1` trước khi đẩy thay đổi database.
