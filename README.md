# Nova — Mua đúng món. Sống đúng gu.

**Nova v3.0 — sàn thương mại điện tử đa nhà bán có tuyển chọn (Curated Multi-Vendor Marketplace)** cho phụ kiện công nghệ và góc học tập/làm việc. Nhiều nhà bán đã được Nova duyệt cùng bán trên một catalog chuẩn; Nova kiểm duyệt listing, thu hộ, thu hoa hồng, đối soát và chi trả cho nhà bán (chi trả hiện là mô phỏng). Điểm khác biệt: **Nova Fit** (tương thích thiết bị có nguồn), **Nova Picks** (combo theo nhu cầu), **Nova Care** (hậu mãi theo từng shop).

Repository hiện chứa **Database Foundation v3.0** (PostgreSQL 18, Flyway V001–V033, dữ liệu demo, kiểm thử tự động, tài liệu) và **Backend Phase 02** đang xây theo từng bước — 02.1 nền tảng + Identity/Auth, 02.2 sổ địa chỉ giao hàng, 02.3 xác thực email; xem [backend/README.md](backend/README.md) — và **App Flutter Phase 03** (Android/iOS): 03.1 khung app + đăng nhập/đăng ký/xác thực email, xem [mobile/README.md](mobile/README.md).

## 1. Yêu cầu

- Windows 10/11 + **Docker Desktop** (hoặc Linux + Docker Engine/Compose v2)
- Python 3.10+ (sinh tài liệu/báo cáo; `python-docx` cho bản Word as-built)
- Không cần cài PostgreSQL. Cổng host mặc định **55432**, chỉ lắng nghe `127.0.0.1`.

## 2. Cài đặt lần đầu

```powershell
cd Nova
Copy-Item .env.example .env        # rồi sửa 4 mật khẩu trong .env (không commit file này)
.\scripts\setup-db.ps1              # build image, chạy container, tạo role + database, migrate nova_dev
.\scripts\seed-db.ps1 -Reset        # tái lập nova_dev: V018 → lịch sử v2 → nâng cấp V019+ → demo marketplace
.\scripts\test-db.ps1               # toàn bộ test (tạo lại nova_test), sinh docs/database/test-report.md
.\scripts\health-check.ps1
```

Nếu PowerShell chặn script: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Linux/macOS: `./scripts/nova-db.sh setup | seed [--reset] | test | migrate | backup | restore <file> | health | start | stop`.

## 3. Lệnh thường dùng

| Lệnh | Việc làm |
|---|---|
| `.\scripts\start-db.ps1` / `stop-db.ps1` | Bật/tắt container (dữ liệu trong volume `nova_pgdata`) |
| `.\scripts\migrate-db.ps1 [-Command info\|validate] [-Database nova_test]` | Flyway (không bao giờ `clean`) |
| `.\scripts\seed-db.ps1` | Thêm demo marketplace vào nova_dev đã nâng cấp (từ chối nếu đã có) |
| `.\scripts\seed-db.ps1 -Reset [-Database nova_upgrade_check\|nova_api_test]` | **Xóa** database đích và tái lập toàn bộ lịch sử (mặc định nova_dev) |
| `.\scripts\test-db.ps1` | 198 assertion pgTAP (7 file, gồm 30 assertion đa phiên thật) + kiểm tra migration/dữ liệu |
| `.\scripts\test-backend.ps1 [-SkipDbReset]` | Tạo lại `nova_api_test`, migrate, chạy test Spring Boot (`mvn verify`) — không đụng nova_dev |
| `.\scripts\test-api.ps1 [-SkipBuild] [-SkipSeed]` | Seed lại `nova_api_test`, bật Mailpit, chạy backend cổng 18080 + Postman collection (newman) — không đụng nova_dev |
| `.\scripts\test-mobile.ps1 [-Device emulator-5554]` | App Flutter: `flutter analyze` + unit/widget test; có `-Device` thì thêm test E2E trên thiết bị với backend (cổng 18080, `nova_api_test`) và Mailpit |
| `docker compose --profile mail up -d mailpit` | Hộp thư giả lập cho dev: SMTP `127.0.0.1:1026`, xem thư tại http://localhost:8026 |
| `.\scripts\upgrade-check.ps1 -File <dump v2>` | Diễn tập nâng cấp v2 → v3 trên bản sao `nova_upgrade_check` |
| `.\scripts\backup-db.ps1` / `restore-db.ps1 -File <dump> -Verify` | Sao lưu ra `database/backup/` (git-ignored) / khôi phục vào `nova_restore_check` và kiểm tra |
| `.\scripts\perf-db.ps1` | Dựng `nova_perf` (60 shop, 200.000 đơn cha, 400.403 đơn con) và đo EXPLAIN ANALYZE |
| `.\scripts\generate-docs.ps1` · `.\scripts\schema-diff.ps1` | Sinh lại data dictionary, logical model, ERD, business rules, traceability, báo cáo, bản Word as-built · diff v2→v3 |

Kết nối bằng DBeaver/psql: host `127.0.0.1`, port `55432`, database `nova_dev`, user `nova_readonly` (chỉ đọc) hoặc `nova_app`, mật khẩu trong `.env`.

## 4. Dữ liệu demo (người và doanh nghiệp **hư cấu**)

- Mật khẩu mọi tài khoản demo: `NovaDemo@2026` (chỉ dev). Ví dụ: khách `an.nguyen@example.com`; nền tảng `admin@nova.example.com`, `staff.cskh@nova.example.com`; nhà bán `owner.lumio@shop.example.com`, `owner.deskly@shop.example.com`, `owner.kabo@shop.example.com`, `owner.tecca@shop.example.com`, `owner.mochi@shop.example.com`; nhân viên shop `staff.lumio.cskh@shop.example.com`, `staff.deskly.kho@shop.example.com`.
- Shop: Lumio Official, Deskly Studio, Kabo Cable House (ACTIVE), Tecca Hub Shop (SUSPENDED), Mochi Gift Corner (chờ duyệt) + **Nova Legacy Store** (do nền tảng vận hành, chứa lịch sử v2).
- 38 sản phẩm chuẩn, 99 listing variant (32 biến thể được nhiều shop cùng bán), 111 đơn cha (80 đơn lịch sử v2 + đơn marketplace, 15 đơn nhiều shop, 3 đơn hủy một phần), hoa hồng, ledger, 5 kỳ đối soát, 3 lần chi trả mô phỏng, đổi trả, ticket.
- Giá, thông số, giấy tờ (`demo://…`) là **minh họa**; kết luận Nova Fit demo đánh dấu `ILLUSTRATIVE`.

## 5. Cấu trúc

```
Nova/
  docker-compose.yml       PostgreSQL 18.7 (+pgTAP), Flyway 13.12.2 (profile tools), Mailpit (profile mail)
  database/
    migrations/            V001..V018 (baseline v2, đóng băng) + V019..V032 (marketplace) + V033+ (backend) + afterConnect.sql
    seeds/                 00..03 demo marketplace; legacy-v2/ lịch sử single vendor; performance/ dataset hiệu năng
    tests/                 pgTAP 01..06 + 99_concurrency, fixtures/, support/; legacy-v2/ (bộ test v2, lưu trữ)
    queries/               business_queries.sql (Q01–Q15 marketplace), consistency_checks.sql
    scripts/               sinh tài liệu/báo cáo (Python), recreate-database.sql
    backup/                bản sao lưu (git-ignored); pre-v3/ = bản chụp trước chuyển đổi
  backend/                 Spring Boot 4.1 (Java 21) — Phase 02; postman/ = collection + environment
  mobile/                  Flutter 3.50 (Dart 3.14) — Phase 03, app khách hàng Android/iOS; docs/ = lý thuyết + kiến trúc
  docs/database/           tài liệu (bên dưới); archive/v2/ = tài liệu single vendor (SUPERSEDED)
  scripts/                 PowerShell + nova-db.sh
```

## 6. Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [completion-report](docs/database/completion-report.md) | **NOVA v3.0 — Marketplace Database Foundation Completion Report** |
| [marketplace-blueprint-v3](docs/database/marketplace-blueprint-v3.md) (+ bản Word as-built) | Đối chiếu blueprint → triển khai |
| [marketplace-migration-report](docs/database/marketplace-migration-report.md) · [schema-diff-v2-v3](docs/database/schema-diff-v2-v3.md) | KEEP/MODIFY/ADD/DEPRECATE/REMOVE, chuyển dữ liệu v2, diff sinh từ catalog |
| [business-requirements](docs/database/business-requirements.md) · [business-rules](docs/database/business-rules.md) · [requirements-traceability](docs/database/requirements-traceability.md) | Yêu cầu, quy tắc BR-01…BR-10, ma trận truy vết có kết quả test thật |
| [store-isolation](docs/database/store-isolation.md) · [security-model](docs/database/security-model.md) | Cô lập shop, phân quyền database |
| [commission-and-settlement](docs/database/commission-and-settlement.md) · [transaction-design](docs/database/transaction-design.md) | Hoa hồng, ledger, đối soát, chi trả mô phỏng; đồng thời |
| [conceptual-model](docs/database/conceptual-model.md) · [logical-model](docs/database/logical-model.md) · [physical-model](docs/database/physical-model.md) · [normalization-report](docs/database/normalization-report.md) | Mô hình, relational schema (sinh tự động), chuẩn hóa |
| [diagrams](docs/database/diagrams/README.md) · [data-dictionary](docs/database/data-dictionary.md) | 12 ERD Mermaid + Draw.io `nova-erd.drawio` (11 trang), từ điển dữ liệu (sinh từ schema) |
| [indexing-strategy](docs/database/indexing-strategy.md) · [performance-report](docs/database/performance-report.md) · [test-report](docs/database/test-report.md) | Index, hiệu năng, kiểm thử (sinh từ lần chạy thật) |
| [migration-guide](docs/database/migration-guide.md) · [backup-recovery](docs/database/backup-recovery.md) | Vận hành |
| [backend-handoff](docs/database/backend-handoff.md) · [future-expansion](docs/database/future-expansion.md) · [assumptions](docs/database/assumptions.md) · [adr/](docs/database/adr/) | Bàn giao Phase 02, mở rộng, giả định, ADR-001…010 |

## 7. Quy tắc làm việc

- Thay đổi schema **chỉ** bằng migration mới `V0NN__*.sql` (tiếp theo: V034). Không sửa migration đã chạy; không `flyway clean`.
- Không commit `.env`, file backup, kết quả test (`database/tests/results/`).
- Chạy `test-db.ps1` trước khi đẩy thay đổi database; migration chạm dữ liệu cũ phải qua `upgrade-check.ps1`.
