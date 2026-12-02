# Hướng dẫn migration (Flyway) — Nova v3.0 Marketplace

## 1. Danh sách migration

V001–V018 là **baseline v2 (single vendor) đã đóng băng** (commit `a4783ce`); checksum không đổi. Chuyển đổi marketplace được thêm bằng **migration mới V019–V032**, theo trình tự **Expand → Backfill → Validate → Contract**. Từ V033 trở đi là migration phục vụ backend Phase 02.

| Version | File | Giai đoạn | Nội dung |
|---|---|---|---|
| V001–V018 | `V001__foundation.sql` … `V018__reference_data.sql` | baseline v2 | Identity, catalog, Nova Fit, kho, giỏ, voucher, đơn, thanh toán, vận chuyển, Picks, Care, review, audit, index, quyền, dữ liệu tham chiếu (chi tiết: `archive/v2/migration-guide.md`) |
| V019 | `V019__marketplace_identity_and_stores.sql` | Expand | Đổi vai trò ADMIN/STAFF → PLATFORM_ADMIN/PLATFORM_STAFF; quyền mới (seller.review, listing.moderate, commission.manage, settlement.manage, payout.execute, marketplace.audit); `sellers`, `seller_verifications`, `stores`, `store_members`; `audit_logs.store_id`; hàm phân quyền shop |
| V020 | `V020__master_catalog_and_listings.sql` | Expand | `product_listings`, `listing_variants`, `product_moderations`, view `v_public_listing_variants`; giá trên `product_variants` thành nullable (deprecated); `warranty_policies.store_id` |
| V021 | `V021__store_inventory.sql` | Expand | `inventories` (tồn theo shop × kho × listing variant); `warehouses.store_id`; movements/reservations/receipts thêm store + listing variant + `operation_key` |
| V022 | `V022__multi_vendor_orders.sql` | Expand | `seller_orders`, `order_address_snapshots`; cột store/seller order/listing variant cho cart, order_items, history, shipments |
| V023 | `V023__payment_allocations.sql` | Expand | `payment_allocations`; refunds gắn allocation + seller order |
| V024 | `V024__commission_ledger_settlement.sql` | Expand | btree_gist; `commission_rules`, `commission_records`, `seller_ledger_entries`, `settlements`, `settlement_items`, `payouts` |
| V025 | `V025__store_scoped_care.sql` | Expand | Ticket/đổi trả gắn seller order + store |
| V026 | `V026__marketplace_business_rules.sql` | Expand | Toàn bộ trigger/hàm nghiệp vụ v3 (checkout nhiều shop, trạng thái dẫn xuất, COD theo shop, hoa hồng, ledger, đối soát, chi trả, phân quyền shop) |
| V027 | `V027__legacy_single_vendor_backfill.sql` | **Backfill + Validate** | Chuyển dữ liệu v2 vào shop "Nova Legacy Store" do nền tảng vận hành; kiểm tra số lượng/tổng tiền trong cùng transaction, lệch → RAISE và rollback |
| V028 | `V028__marketplace_contract_constraints.sql` | **Contract (an toàn)** | SET NOT NULL các cột liên kết v3 sau khi backfill đã kiểm chứng; FK reservation ↔ order_item cùng shop |
| V029 | `V029__marketplace_read_models_and_indexes.sql` | — | `v_bundle_pricing` theo offer rẻ nhất; index đọc marketplace |
| V030 | `V030__marketplace_permissions.sql` | — | GRANT cho bảng mới (cột cụ thể), thu hồi quyền ghi trạng thái dẫn xuất/địa chỉ đơn cha/voucher |
| V031 | `V031__marketplace_fixes.sql` | sửa lỗi | `post_seller_order_revenue` (biến record), trigger tác giả tin nhắn ticket bỏ qua tin STATUS_CHANGE/SYSTEM. Sửa bằng migration mới vì V026 đã chạy trên `nova_dev` |
| V032 | `V032__marketplace_report_indexes.sql` | hiệu năng | Index ledger theo thời gian và covering index theo shop (đo trước/sau trong `performance-report.md`) |
| V033 | `V033__account_token_attempts.sql` | backend 02.3 | `account_tokens.failed_attempts` (0–10, CHECK) chống dò mã OTP 6 số; index `(user_id, purpose, created_at DESC)` cho giới hạn tần suất; GRANT UPDATE cột mới cho `nova_app`. Chỉ thêm, không ghi lại bảng |
| — | `afterConnect.sql` | callback | `SET ROLE nova_owner` |

**Contract phá hủy chưa thực hiện** (xóa `inventory_balances`, cột giá/địa chỉ deprecated): xem điều kiện chặn trong `marketplace-migration-report.md` §6.

## 2. Cấu hình

Flyway 13.12.2 trong container (`docker-compose.yml`, profile `tools`): `FLYWAY_SCHEMAS=nova`, `FLYWAY_CLEAN_DISABLED=true` (**không bao giờ** `flyway clean`), `VALIDATE_ON_MIGRATE=true`, `OUT_OF_ORDER=false`. Đăng nhập `nova_migrator`, callback chuyển sang `nova_owner`. `scripts/migrate-db.ps1` (và hàm `Invoke-NovaFlyway -Target <n>`) hỗ trợ dừng ở một version — dùng để tái tạo baseline V018 khi diễn tập nâng cấp.

Backend Phase 02: `spring.jpa.hibernate.ddl-auto=validate`; Flyway vẫn là cơ chế quản lý schema. Production chạy migration như bước deploy riêng bằng `nova_migrator`, ứng dụng chạy bằng `nova_app`.

## 3. Quy trình thêm thay đổi schema

1. File mới `V0NN__mo_ta_ngan.sql` (số tiếp theo: V034).
2. Bảng mới: PK `<bảng>_pk`, tên ràng buộc theo quy ước, `COMMENT ON`, index cho FK, **GRANT tường minh cho `nova_app`**; bảng thuộc shop phải có `store_id` + FK kép tới cha cùng shop và trigger gọi `nova.assert_store_access`.
3. Thay đổi phá dữ liệu → Expand (cột NULL) → Backfill có kiểm tra trong migration → Validate (test + consistency) → Contract ở migration sau, chỉ khi backend đã ngừng dùng cấu trúc cũ.
4. `.\scripts\test-db.ps1` (cài sạch + pgTAP + concurrency + consistency), `.\scripts\upgrade-check.ps1 -File <dump>` nếu migration chạm dữ liệu cũ.
5. `.\scripts\migrate-db.ps1`, rồi `.\scripts\generate-docs.ps1` và `.\scripts\schema-diff.ps1`.

## 4. Quy tắc bất biến

- **Không sửa migration đã chạy.** Flyway phát hiện checksum lệch (TC-MIG-006). V026 có lỗi được sửa bằng V031, không sửa V026.
- Không `IF NOT EXISTS` để che sai lệch; dữ liệu demo không nằm trong migration (`database/seeds/`).
- Không `flyway repair` khi chưa hiểu nguyên nhân; không `flyway clean`; không DROP DATABASE/volume tự động (script chỉ tạo lại các database trong danh sách cho phép: `nova_test`, `nova_perf`, `nova_restore_check`, `nova_upgrade_check`, và `nova_dev` chỉ khi `seed-db.ps1 -Reset`).

## 5. Kiểm chứng đã chạy (02.12.2026)

| Kiểm tra | Kết quả | Test |
|---|---|---|
| Cài đặt sạch V001–V032 (32 migration, ~5–6 s) | PASS | TC-MIG-003 |
| Lịch sử liên tục, mọi migration thành công | PASS | TC-MIG-001, 002 |
| `flyway validate`; chạy lại migrate không làm gì | PASS | TC-MIG-004, 005 |
| Sửa migration đã áp dụng bị phát hiện | PASS | TC-MIG-006 |
| Migration lỗi rollback hoàn toàn | PASS | TC-MIG-007 |
| Cột liên kết v3 NOT NULL sau backfill | PASS | TC-MIG-008 |
| Nâng cấp bản sao dữ liệu v2 (V018 → V032, 14 migration) bảo toàn lịch sử | PASS | TC-UPG-001…007 |
| Khôi phục backup giữ lịch sử migration | PASS | TC-BAK-005 |

## 6. Quy trình nâng cấp một môi trường đang chạy v2

1. `backup-db.ps1` → `restore-db.ps1 -Verify`.
2. `upgrade-check.ps1 -File <dump vừa tạo>`: khôi phục vào `nova_upgrade_check`, chụp 18 chỉ số (đơn, tổng tiền, hash snapshot dòng đơn, thanh toán, hoàn tiền, tồn, lịch sử, vận đơn, bảo hành, đổi trả, user…), migrate, so sánh, chạy consistency + validate.
3. Chỉ khi TC-UPG-001…007 PASS mới `migrate-db.ps1` trên môi trường thật. Đã làm đúng thứ tự này với `nova_dev` ngày 02.12.2026.
