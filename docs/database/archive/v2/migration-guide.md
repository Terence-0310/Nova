> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Hướng dẫn migration (Flyway)

## 1. Danh sách migration hiện tại

| Version | File | Nội dung |
|---|---|---|
| V001 | `V001__foundation.sql` | Extension pg_trgm/unaccent, hàm chung (search key, updated_at, append-only, mã chứng từ, actor) |
| V002 | `V002__identity.sql` | roles, permissions, users, user_roles, addresses, refresh_tokens, account_tokens |
| V003 | `V003__catalog.sql` | categories (chống vòng lặp), brands, warranty_policies, products, product_variants, product_images |
| V004 | `V004__compatibility.sql` | Nova Fit |
| V005 | `V005__inventory.sql` | warehouses, balances, purchase receipts, movements (ledger + trigger) |
| V006 | `V006__shopping_cart.sql` | carts, cart_items, wishlist_items |
| V007 | `V007__promotions.sql` | vouchers + hàm `voucher_max_discount` |
| V008 | `V008__orders.sql` | orders, order_items, transitions, history, order_discounts, inventory_reservations + trigger |
| V009 | `V009__payments.sql` | payments, payment_events, refunds, payment_status dẫn xuất |
| V010 | `V010__shipping.sql` | shipping_providers, shipments, shipment_events, DELIVERY_RETURN |
| V011 | `V011__order_lifecycle.sql` | Ràng buộc liên domain của vòng đời đơn |
| V012 | `V012__collections_and_bundles.sql` | Nova Picks + view `v_bundle_pricing` |
| V013 | `V013__customer_care.sql` | Ticket, bảo hành, đổi trả |
| V014 | `V014__reviews.sql` | product_reviews |
| V015 | `V015__notifications_and_audit.sql` | notifications, audit_logs |
| V016 | `V016__query_indexes.sql` | Index truy vấn (đã kiểm chứng EXPLAIN) |
| V017 | `V017__database_permissions.sql` | Phân quyền least privilege |
| V018 | `V018__reference_data.sql` | Dữ liệu tham chiếu bắt buộc mọi môi trường (vai trò, quyền, loại thiết bị, chuẩn, kịch bản) |
| — | `afterConnect.sql` | Callback Flyway: `SET ROLE nova_owner` |

Thứ tự theo phụ thuộc khóa ngoại. Những FK "đi ngược" (ví dụ `inventory_movements.reservation_id`) được thêm bằng `ALTER TABLE` ở migration tạo bảng đích.

## 2. Cấu hình

Flyway 13.12.2 chạy trong container (`docker-compose.yml`, profile `tools`):
- `FLYWAY_SCHEMAS=nova`, `FLYWAY_CLEAN_DISABLED=true` (**không bao giờ** `flyway clean`).
- `VALIDATE_ON_MIGRATE=true`, `OUT_OF_ORDER=false`, `VALIDATE_MIGRATION_NAMING=true`.
- Đăng nhập `nova_migrator`, callback `afterConnect.sql` chuyển sang `nova_owner`, nên mọi đối tượng thuộc `nova_owner`.

Backend Phase 02: `spring.jpa.hibernate.ddl-auto=validate`. Có thể để Spring chạy Flyway khi khởi động, **nhưng** production nên chạy migration như một bước deploy riêng bằng `nova_migrator`, còn ứng dụng chạy bằng `nova_app`.

## 3. Quy trình thêm thay đổi schema

1. Tạo file mới `V0NN__mo_ta_ngan.sql` (số tiếp theo, chữ thường, gạch dưới).
2. Viết DDL. Bảng mới phải có: PK `<bảng>_pk`, tên ràng buộc theo quy ước, `COMMENT ON TABLE` và cột quan trọng, index cho FK, và **GRANT tường minh cho `nova_app`** (default privileges chỉ cấp SELECT cho `nova_readonly`).
3. Nếu đổi dữ liệu lớn, viết theo kiểu **backward-compatible** (expand → migrate → contract):
   - Thêm cột NULL/DEFAULT trước, backend ghi cả hai, backfill, rồi mới thêm NOT NULL/xóa cột cũ ở migration sau.
   - Tạo index trên bảng lớn: `CREATE INDEX CONCURRENTLY` cần file riêng và Flyway `executeInTransaction=false` (đặt bằng comment `-- flyway:executeInTransaction=false`).
4. Chạy `.\scripts\test-db.ps1`. Bộ test cài đặt sạch toàn bộ migration và kiểm tra schema/quy tắc.
5. Chạy `.\scripts\migrate-db.ps1` cho `nova_dev`, rồi `.\scripts\generate-docs.ps1` để cập nhật data dictionary/ERD.
6. Commit migration cùng test và tài liệu.

## 4. Quy tắc bất biến

- **Không sửa migration đã chia sẻ/đã chạy ở môi trường khác.** Flyway phát hiện checksum lệch (TC-MIG-006) và từ chối. Thay đổi bằng migration mới.
  Trong Phase 01, khi chưa chia sẻ, các migration đã được chỉnh và database dev/test được tạo lại từ đầu. Từ khi bàn giao, V001–V018 là **baseline cố định**.
- Không dùng `IF NOT EXISTS` để che sai lệch schema. Migration phải chạy đúng một lần trên trạng thái đã biết.
- Dữ liệu demo **không** nằm trong migration (thư mục `database/seeds/`). Chỉ dữ liệu tham chiếu bắt buộc (V018).
- Không chạy `flyway repair` khi chưa hiểu nguyên nhân lệch.

## 5. Kiểm chứng đã chạy

| Kiểm tra | Kết quả | Test |
|---|---|---|
| Cài đặt sạch V001–V018 | PASS | TC-MIG-003 |
| Thứ tự liên tục, không lỗi | PASS | TC-MIG-001, 002 |
| `flyway validate` | PASS | TC-MIG-004 |
| Chạy lại migrate không làm gì | PASS | TC-MIG-005 |
| Sửa migration đã áp dụng bị phát hiện (checksum) | PASS | TC-MIG-006 |
| Migration lỗi không để lại dấu vết (DDL trong transaction) | PASS | TC-MIG-007 |
| Khôi phục backup giữ nguyên lịch sử migration | PASS | TC-BAK-005 |

## 6. Khôi phục khi migration lỗi

PostgreSQL chạy DDL trong transaction, nên migration lỗi được **rollback hoàn toàn** và không ghi vào `flyway_schema_history` (TC-MIG-007).

1. Đọc lỗi.
2. Sửa file migration **chưa từng chạy thành công** ở bất kỳ đâu.
3. Chạy lại `migrate`.

Ngoại lệ là migration `executeInTransaction=false` (ví dụ `CREATE INDEX CONCURRENTLY`). Nếu lỗi giữa chừng, có thể còn index INVALID: xóa nó, sau đó `flyway repair` để gỡ dòng lỗi khỏi history rồi chạy lại.

## 7. Nâng cấp (upgrade path)

Môi trường đang ở V0xx chỉ cần `migrate`: Flyway áp các version lớn hơn theo thứ tự. Trước khi nâng cấp production:
1. Chạy `backup-db.ps1`.
2. Chạy `restore-db.ps1 -Verify`.
3. Chạy migrate trên bản khôi phục để đo thời gian và khóa.
4. Áp dụng thật.
