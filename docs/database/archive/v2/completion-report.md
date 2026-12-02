> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# NOVA — Database Foundation Completion Report

Phase 01 · Ngày hoàn thành: **02.12.2026**. Mọi số liệu trong báo cáo lấy từ catalog PostgreSQL, pg_prove, Flyway và EXPLAIN ANALYZE của **lần chạy cuối cùng, dựng lại từ database rỗng**, không ước lượng.

## 1. Tổng quan kiến trúc database

- **PostgreSQL 18.7** trong Docker (`nova-postgres`, cổng `127.0.0.1:55432`). **Flyway 13.12.2 OSS** quản lý schema. **pgTAP 1.3.4 + pg_prove** để kiểm thử.
- Một schema `nova`, thuộc role NOLOGIN `nova_owner`. Ứng dụng dùng `nova_app` (least privilege theo bảng/cột), báo cáo dùng `nova_readonly`, migration dùng `nova_migrator` (SET ROLE).
- Các quyết định chính:
  - Khóa `bigint identity` kèm mã công khai riêng.
  - Tiền là `bigint` VND, thời gian là `timestamptz`.
  - Tồn kho theo mô hình **sổ kho + số dư + giữ hàng**.
  - Đơn hàng là **snapshot bất biến**.
  - Các giới hạn cộng dồn dùng **bộ đếm + CHECK + khóa dòng**.
  - Database bảo vệ bất biến, backend điều phối nghiệp vụ.
- Bốn database: `nova_dev` (demo), `nova_test` (tạo lại mỗi lần test), `nova_perf` (dataset hiệu năng), `nova_restore_check` (kiểm tra khôi phục).

## 2. Domain

| Domain | Bảng |
|---|---|
| A. Identity & Access | roles, permissions, role_permissions, users, user_roles, addresses, refresh_tokens, account_tokens |
| B. Catalog | categories, brands, warranty_policies, products, product_variants, product_images |
| C. Nova Fit | device_types, device_models, compatibility_standards, device_model_standards, variant_standards, variant_compatibilities, customer_devices |
| D. Inventory | warehouses, inventory_balances, purchase_receipts, purchase_receipt_items, inventory_movements, inventory_reservations |
| E. Cart & Wishlist | carts, cart_items, wishlist_items |
| F. Orders | orders, order_items, order_status_transitions, order_status_history, order_discounts |
| G. Payment | payments, payment_events, refunds |
| H. Shipping | shipping_providers, shipments, shipment_events |
| I. Promotion | vouchers |
| J. Nova Picks | usage_scenarios, collections, collection_items, bundles, bundle_items (+ view v_bundle_pricing) |
| K. Nova Care | support_tickets, support_ticket_messages, warranty_records, warranty_claims, return_requests, return_request_items |
| L. Reviews | product_reviews |
| M. Notifications & Audit | notifications, audit_logs |

## 3–8. Số lượng đối tượng (catalog thực tế)

| Hạng mục | Số lượng |
|---|---|
| Bảng (không tính flyway_schema_history) | **56** (+1 view) |
| Cột | **555** |
| Quan hệ (khóa ngoại) | **93** (trong đó 10 FK kép, 2 ON DELETE CASCADE) |
| Ràng buộc | PRIMARY KEY **56**, UNIQUE **57**, CHECK **179**, FOREIGN KEY **93**, constraint trigger (deferred) **3**, NOT NULL **412** |
| Index | **211** tổng (98 index không thuộc PK/UNIQUE constraint) |
| Trigger | **77** |
| Hàm | **42** (14 SECURITY DEFINER) |
| Migration | **18** (V001–V018) + callback `afterConnect.sql` |

## 9. Dữ liệu mẫu (`nova_dev`, tổng 2.504 dòng)

| Nhóm | Số lượng |
|---|---|
| Danh mục / thương hiệu | 10 / 12 (6 thương hiệu phụ kiện hư cấu) |
| Sản phẩm / SKU / ảnh | 38 (1 nháp, 1 ngừng bán) / 65 / 95 |
| Model thiết bị / kết luận tương thích | 25 / 53 (đều `ILLUSTRATIVE`) |
| Người dùng | 28 (24 khách, 3 nhân viên, 1 quản trị) · 29 địa chỉ |
| Đơn hàng / dòng đơn | 80 (đủ 7 trạng thái) / 161 |
| Thanh toán / hoàn tiền / sự kiện webhook | 81 / 4 / 18 |
| Vận đơn / sự kiện vận chuyển | 57 / 197 |
| Biến động kho / giữ hàng / phiếu nhập | 189 / 161 / 3 |
| Voucher / combo / bộ sưu tập | 5 / 5 / 3 |
| Đổi trả / bảo hành (quyền / yêu cầu) / ticket | 4 / 54 / 3 / 9 |
| Đánh giá (is_sample) / thông báo / audit | 24 / 178 / 5 |
| Giỏ hàng / wishlist / thiết bị đã lưu | 10 giỏ (22 dòng) / 38 / 22 |

Seed tái lập được: `seed-db.ps1 -Reset` chạy trong một transaction, có setseed, guard chỉ cho phép trên `nova_dev`. Kiểm tra nhất quán: **0 vi phạm**. Dataset hiệu năng riêng (`nova_perf`): 5.000 sản phẩm, 20.000 SKU, 50.001 người dùng, 200.000 đơn, 500.000 dòng đơn.

## 10. Kiểm thử

| | Số lượng |
|---|---|
| Tổng test case | **188** (174 assertion pgTAP + 8 kiểm tra migration/dữ liệu + 6 kiểm tra backup/restore) |
| PASS / FAIL / NOT RUN | **188 / 0 / 0** |
| Test đồng thời với 2 phiên thật (dblink) | 23. Mỗi kịch bản chứng minh phiên B **bị chặn bởi khóa** trước khi kiểm tra kết quả |
| Quy tắc nghiệp vụ có test PASS | **71 / 71** |

Theo nhóm: Schema 12, Migration 7, Identity 9, Catalog 8, Nova Fit 6, Cart 3, Inventory 15, Orders 28, Payment 15, Shipping 6, Promotion 8, Nova Picks 2, Nova Care 14, Reviews 4, Audit 2, Access control 17, Concurrency 23, Data 3, Backup 6. Chi tiết: [test-report.md](test-report.md).

## 11. Hiệu năng (nova_perf, 200k đơn, laptop, cache ấm)

| Nhóm truy vấn | Kết quả |
|---|---|
| Phục vụ khách/nhân viên (Q01–Q08, Q15, Q16) | 0,1–1,2 ms, trừ Q05 combo 13 ms (view tính trên toàn bộ tồn) |
| Báo cáo (Q09–Q14) | 105–620 ms (đọc toàn bộ 500k dòng đơn, chấp nhận cho back-office) |
| Tìm kiếm không dấu từ hiếm (GIN trigram) | 0,3 ms |

Đo đạc dẫn tới hai quyết định:
- **Bỏ** một index giá vì không truy vấn nào dùng.
- **Giữ** index `placed_at` cho khung ngắn.

Không phải số liệu production. Chi tiết: [performance-report.md](performance-report.md).

## 12. Bảo mật

- 4 role tách biệt, ứng dụng không phải superuser, không có DDL hay TRUNCATE.
- Quyền UPDATE theo **cột**: không ghi được số dư kho, payment_status, tiền đơn, bộ đếm voucher, lịch sử.
- Hàm SECURITY DEFINER có `search_path` cố định.
- Mật khẩu/token chỉ lưu dạng hash (CHECK). Không có cột thẻ/CVV/OTP. CHECK chặn bí mật trong audit log và webhook payload.
- Port chỉ bind localhost. `.env` sinh ngẫu nhiên, nằm trong `.gitignore`. Mật khẩu role truyền qua biến môi trường (`\getenv`), không qua dòng lệnh.
- Quét bí mật: **0** file chứa mật khẩu thật.
- RLS đã đánh giá và **chưa bật** (có lý do, xem security-model.md).

## 13. Sao lưu & khôi phục

`nova_dev_20261202_030140.dump` (510.645 byte). Khôi phục vào `nova_restore_check` mất 0,6 s. **TC-BAK-001…006 PASS**: checksum, restore một transaction, số dòng giống hệt ở 57 bảng, 0 vi phạm nhất quán, Flyway validate, quyền còn nguyên. Có thêm bản schema-only và bản roles không kèm mật khẩu. Quy trình DR: [backup-recovery.md](backup-recovery.md).

## 14. Quyết định kiến trúc

| ADR | Quyết định |
|---|---|
| [ADR-001](adr/ADR-001-identifier-strategy.md) | `bigint identity` nội bộ + UUIDv7 / mã chứng từ công khai |
| [ADR-002](adr/ADR-002-money-and-enums.md) | Tiền `bigint` VND làm tròn xuống; trạng thái `varchar + CHECK`, ma trận đơn hàng là bảng |
| [ADR-003](adr/ADR-003-invariants-in-database.md) | Bất biến ở database (bộ đếm + CHECK + trigger), điều phối ở backend |
| [ADR-004](adr/ADR-004-platform-versions.md) | PostgreSQL 18.7, Flyway 13.12.2, pgTAP 1.3.4, Docker, locale builtin |
| [ADR-005](adr/ADR-005-inventory-ledger-and-reservations.md) | Sổ kho + số dư + giữ hàng |

## 15. Vấn đề đã phát hiện và xử lý trong Phase 01

| Vấn đề | Xử lý |
|---|---|
| Cổng 5432 bị PostgreSQL Windows chiếm; Docker chưa chạy | Dùng 55432; khởi động Docker Desktop ở quyền user |
| CHECK dạng `length(btrim(x)) > 0` **cho qua** khi x NULL | Đổi sang `coalesce(...)` ở mọi CHECK bắt buộc nội dung |
| Thiếu luồng nhập lại hàng khi COD giao thất bại | Thêm movement `DELIVERY_RETURN` gắn vận đơn RETURNED |
| Biến PL/pgSQL trùng alias bảng; CASE tham chiếu `NEW.order_id` không tồn tại | Đổi tên biến; tách IF/ELSE |
| Flyway `initSql` deprecated; extension function không thuộc `nova_owner` | Callback `afterConnect.sql`; GRANT/REVOKE chỉ trên hàm của `nova_owner` |
| PowerShell 5.1 đọc sai ký tự Unicode, coi stderr của docker là lỗi | Script ASCII-only; wrapper `Invoke-Native` |
| Runner báo "passed" khi pg_prove "Bad plan" | Bắt buộc `Result: PASS` |
| 15 FK thiếu index theo tiêu chí ban đầu | Phân tích: FK kép đã có index cột dẫn đầu; 5 cột "người tạo" là ngoại lệ có ghi nhận |
| Index giá không được dùng | Bỏ khỏi V016 |
| Backup cũ không khớp migration mới bị Flyway từ chối (đúng thiết kế) | Dựng lại dev từ migration cuối, backup và verify lại |

## 16. Giới hạn còn tồn tại

- **Chưa khởi tạo Git** (đặc tả không cho tự commit). Thư mục sẵn sàng cho `git init`.
- Hiệu năng đo trên laptop, một người dùng, cache ấm. Chưa có load test đồng thời nhiều kết nối.
- `scripts/nova-db.sh` mới chạy thử lệnh `health` qua Git Bash trên Windows. **Chưa chạy trên máy Linux thật.**
- `nova-overview.drawio` đã kiểm tra là XML hợp lệ do chương trình sinh ra, **chưa mở bằng ứng dụng draw.io**. Các ERD Mermaid đã render thành công bằng Mermaid CLI 11.4.2.
- `nova_sim` mô phỏng backend để seed/test. Backend thật (Phase 02) cần test tích hợp riêng.
- Chưa có lịch backup tự động, lưu trữ ngoài máy hay PITR (thuộc giai đoạn triển khai).
- Ẩn danh dữ liệu khi xóa tài khoản và dọn token/thông báo hết hạn mới là **chính sách được tài liệu hóa**. Job thực thi thuộc backend.
- Tuân thủ pháp lý (Luật TMĐT 2025, Nghị định 13/2023 về dữ liệu cá nhân, hóa đơn điện tử) **chưa được xác nhận**.
- Dữ liệu tương thích/giá/thông số là minh họa. Phần ngày trong `order_code` là ngày tạo bản ghi.

## 17. Tính năng cố ý chưa triển khai

AI/ML gợi ý, AR, livestream, ví nội bộ, điểm thưởng, marketplace/multi-vendor, microservices, blockchain, Redis/Elasticsearch/partitioning, RLS, nhiều kho thực tế, nhiều kiện/vận đơn, bảng nhà cung cấp, giá vốn bình quân, lịch sử giá, ảnh đánh giá, hóa đơn điện tử, khuyến mãi tự động theo danh mục. Trigger triển khai từng mục: [future-expansion.md](future-expansion.md).

## 18. Lệnh cho thành viên khác

```powershell
Copy-Item .env.example .env          # đặt mật khẩu
.\scripts\setup-db.ps1                # container + role + database + migrate
.\scripts\seed-db.ps1                 # dữ liệu demo   (-Reset để dựng lại)
.\scripts\test-db.ps1                 # 182 kiểm thử + test-report.md
.\scripts\backup-db.ps1; .\scripts\restore-db.ps1 -File <dump> -Verify
.\scripts\perf-db.ps1                 # đo hiệu năng
.\scripts\health-check.ps1
.\scripts\generate-docs.ps1           # sinh lại tài liệu từ schema/kết quả thật
```

## 19. File đã tạo

101 file trong `Nova/` (không tính `.env`, backup, kết quả test):
- **Hạ tầng:** `docker-compose.yml`, `.env.example`, `.gitignore`, `README.md`, `database/docker/Dockerfile`, `database/config/bootstrap-cluster.sql`
- **Migration:** `database/migrations/V001…V018`, `afterConnect.sql`
- **Seed:** `database/seeds/00…08`, `seeds/performance/perf_dataset.sql`
- **Test:** `database/tests/01…07`, `99_concurrency.sql`, `fixtures/base_fixture.sql`, `support/nova_sim.sql`, `support/test_helpers.sql`
- **Truy vấn:** `database/queries/business_queries.sql`, `consistency_checks.sql`
- **Công cụ:** `database/scripts/recreate-database.sql`, `generate_docs.py`, `generate_test_report.py`, `generate_perf_report.py`, `run_queries.py`, `rules_catalog.py`
- **Script:** `scripts/_common.ps1`, `setup/start/stop/migrate/seed/test/backup/restore/perf/generate-docs/health-check(-db).ps1`, `nova-db.sh`
- **Tài liệu:** `docs/database/` (19 tài liệu + `diagrams/` gồm 8 ERD Mermaid, README, Draw.io + `adr/` gồm 5 ADR)

Không sửa/xóa file có sẵn ngoài `Nova/` (`Nova_Product.docx`, `Thuyết trình LTDD.pdf` giữ nguyên).

## 20. Mức độ sẵn sàng chuyển sang Backend Foundation

### Definition of Done

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| PostgreSQL hoạt động ổn định | **PASS** | health-check: healthy, 0 restart |
| Docker Compose khởi động thành công | **PASS** | setup/start-db |
| Healthcheck thành công | **PASS** | `pg_isready` + healthcheck container |
| Migration chạy từ database sạch | **PASS** | TC-MIG-003 |
| Migration được validate | **PASS** | TC-MIG-001, 002, 004–007 |
| ERD khớp schema thực tế | **PASS** | Sinh từ catalog; 8 sơ đồ render thành công |
| Data Dictionary khớp schema | **PASS** | Sinh từ catalog (56 bảng, 555 cột) |
| Dữ liệu mẫu hợp lệ | **PASS** | TC-DAT-002, 003 |
| Không có orphan record | **PASS** | 93 FK + consistency 0 vi phạm |
| Không có tồn kho âm | **PASS** | CHECK + TC-INV-004, TC-CON-003, TC-DAT-* |
| Không tạo đơn trùng | **PASS** | TC-ORD-014, 015, TC-CON-004..006 |
| Không ghi nhận thanh toán trùng | **PASS** | TC-PAY-002, 004, 005, 007, TC-CON-007..010 |
| Không vượt giới hạn voucher | **PASS** | TC-PRM-006, 007, TC-CON-011..013 |
| Không hoàn tiền vượt mức | **PASS** | TC-PAY-009..014, TC-CON-020, 021 |
| Lịch sử đơn được bảo toàn | **PASS** | TC-ORD-018..020, TC-SEC-009 |
| Phân quyền database đúng | **PASS** | TC-SEC-001..017 |
| Truy vấn nghiệp vụ chính đã chạy | **PASS** | Q01–Q16 trên nova_perf và nova_dev |
| Backup và restore đã kiểm tra | **PASS** | TC-BAK-001..006 |
| Bộ test bắt buộc có kết quả thật | **PASS** | 188/188 |
| Không có secret trong mã nguồn | **PASS** | Quét giá trị `.env`: 0 file |
| Hướng dẫn setup cho thành viên mới | **PASS** | README.md |
| Tài liệu bàn giao Phase 02 | **PASS** | backend-handoff.md |

**Kết luận:** Phase 01 đạt toàn bộ 22 tiêu chí Definition of Done, với các giới hạn đã nêu ở mục 16. Nền móng database **sẵn sàng cho Phase 02 — Backend Foundation**.

Ba việc nên làm đầu Phase 02:
1. `git init` và commit baseline V001–V018. Từ đó không sửa migration cũ.
2. Ánh xạ entity theo backend-handoff.md §3 (chú ý quyền UPDATE theo cột → `@DynamicUpdate` / `updatable=false`).
3. Viết test tích hợp backend cho checkout và luồng đổi trạng thái, dùng lại các kịch bản trong `nova_sim` và `99_concurrency.sql`.
