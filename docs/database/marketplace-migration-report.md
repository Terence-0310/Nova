# Báo cáo chuyển đổi Single Vendor → Curated Multi-Vendor Marketplace

> Phạm vi: database (schema `nova`, PostgreSQL 18.7). Ngày thực hiện: 02.12.2026. Trình tự: INSPECT → AUDIT → ANALYZE → DESIGN → BACKUP → MIGRATE → SEED → TEST → VERIFY → DOCUMENT.
> Diff cột/ràng buộc chi tiết (sinh từ catalog): `schema-diff-v2-v3.md`. Quy trình migration: `migration-guide.md`.

## 1. Trạng thái trước chuyển đổi

| Hạng mục | Giá trị (đo trên `nova_dev` V018) |
|---|---|
| Mô hình | Single vendor: Nova là người bán duy nhất; giá, tồn, đơn, thanh toán gắn với Nova |
| Schema | Flyway V001–V018, 56 bảng nghiệp vụ, 555 cột, 93 FK, 179 CHECK, 211 index, 77 trigger |
| Dữ liệu demo | 80 đơn (tổng 61.786.800 VND), 161 dòng đơn, 81 lần thanh toán, 4 hoàn tiền, 65 SKU có tồn |
| Kiểm thử | 188/188 PASS (bộ v2, nay lưu ở `database/tests/legacy-v2/`) |
| Backup trước chuyển đổi | `database/backup/pre-v3/nova_dev_20261202_031332.dump` (đã Verify) |

## 2. Trạng thái sau chuyển đổi

| Hạng mục | Giá trị (đo trên `nova_dev` V032) |
|---|---|
| Mô hình | Curated multi-vendor marketplace: Nova duyệt nhà bán/shop/listing, thu hoa hồng, đối soát và chi trả (mô phỏng) |
| Schema | V001–V032, **73 bảng**, 801 cột, 158 FK (40 FK kép), 253 CHECK, 93 UNIQUE, 2 EXCLUDE, 342 index, 128 trigger, 2 view |
| Dữ liệu v2 | Giữ nguyên 100%, gắn vào shop "Nova Legacy Store" do nền tảng vận hành (TC-UPG-002, 003) |
| Dữ liệu demo marketplace | 5 nhà bán, 5 shop (+ shop legacy), 99 listing variant, 32 biến thể chuẩn được nhiều shop cùng bán, 15 đơn nhiều shop, 27 hoa hồng, 42 bút toán, 5 kỳ đối soát, 3 lần chi trả (TC-DAT-003) |
| Kiểm thử | 219 test case: 219 PASS, 0 FAIL, 0 NOT RUN (`test-report.md`) |

## 3. Phân loại KEEP / MODIFY / ADD / DEPRECATE / REMOVE

### 3.1 KEEP — giữ nguyên hoàn toàn (33 bảng)

`account_tokens, addresses, brands, bundle_items, bundles, carts, categories, collection_items, collections, compatibility_standards, customer_devices, device_model_standards, device_models, device_types, notifications, order_status_transitions, payment_events, permissions, product_images, products, refresh_tokens, role_permissions, roles, shipment_events, shipping_providers, usage_scenarios, user_roles, users, variant_compatibilities, variant_standards, warranty_claims, warranty_records, wishlist_items`

Lý do chính: các bảng này mô tả **catalog chuẩn, Nova Fit, tài khoản, Picks** — vốn thuộc nền tảng, không thuộc người bán. Ví dụ `products`/`variant_compatibilities` trở thành **Master Catalog**: một kết luận tương thích dùng chung cho mọi shop bán cùng biến thể (TC-FIT-006). `roles`/`permissions` giữ cấu trúc, chỉ đổi dữ liệu (đổi tên vai trò, thêm quyền) trong V019.

### 3.2 MODIFY — thêm cột/ràng buộc, không mất dữ liệu (23 bảng)

| Bảng | Thay đổi chính | Lý do |
|---|---|---|
| `orders` | Trở thành **đơn cha**: trạng thái dẫn xuất từ đơn con; cột địa chỉ deprecated (nullable); trigger vòng đời cũ chuyển sang `seller_orders` | Một checkout nhiều shop |
| `order_items` | + `seller_order_id`, `store_id`, `listing_variant_id`, `seller_sku`, `store_name` (snapshot); unique (seller order, listing variant) thay cho (order, variant) | Hai shop có thể bán cùng biến thể trong một đơn |
| `order_status_history` | + `seller_order_id` | Lịch sử theo từng đơn con |
| `cart_items` | + `listing_variant_id`; unique (cart, listing variant) | Giỏ chứa offer của shop, không phải biến thể chuẩn |
| `product_variants` | `price`, `compare_at_price`, `cost_price` → nullable, DEPRECATED | Giá thuộc listing variant của shop |
| `warehouses` | + `store_id` (NOT NULL), unique (store, code) | Kho thuộc shop |
| `inventory_movements`, `inventory_reservations` | + `store_id`, `inventory_id`, `listing_variant_id`, `operation_key` (unique) | Tồn theo shop; thao tác kho idempotent |
| `purchase_receipts`, `purchase_receipt_items` | + `store_id`, `listing_variant_id` | Nhập kho theo shop |
| `payments`, `refunds` | refunds + `payment_allocation_id`, `seller_order_id`, `merchandise_amount`; bỏ `payments_refund_only_succeeded_ck` | Hoàn tiền theo phần của từng shop; COD thu từng phần |
| `shipments` | + `seller_order_id`, `store_id`; một vận đơn hoạt động mỗi đơn con | Mỗi shop tự giao |
| `support_tickets`, `support_ticket_messages`, `return_requests`, `return_request_items` | + `seller_order_id`, `store_id` | Nova Care theo shop |
| `warranty_policies` | + `store_id` (NULL = chính sách nền tảng) | Shop có chính sách bảo hành riêng |
| `product_reviews` | Kiểm tra verified purchase theo trạng thái đơn con | Đơn cha có thể giao từng phần |
| `audit_logs` | + `store_id` | Kiểm toán theo shop |
| `vouchers`, `order_discounts` | Đánh dấu LEGACY / P1; ứng dụng mất quyền INSERT `order_discounts` | Mô hình voucher marketplace (shop hay nền tảng chịu) chưa thiết kế |
| `inventory_balances` | DEPRECATED, đóng băng (xem 3.4) | Thay bằng `inventories` |

### 3.3 ADD — 17 bảng mới

| Nhóm | Bảng |
|---|---|
| Nhà bán & shop | `sellers`, `seller_verifications`, `stores`, `store_members` |
| Catalog bán | `product_listings`, `listing_variants`, `product_moderations` |
| Kho theo shop | `inventories` |
| Đơn nhiều shop | `seller_orders`, `order_address_snapshots` |
| Thanh toán | `payment_allocations` |
| Tài chính nhà bán | `commission_rules`, `commission_records`, `seller_ledger_entries`, `settlements`, `settlement_items`, `payouts` |

### 3.4 DEPRECATE — giữ lại, ngừng ghi

| Cấu trúc | Trạng thái | Thay thế |
|---|---|---|
| `inventory_balances` | Đóng băng sau V027 (không trigger nào ghi; app chỉ SELECT) | `inventories` |
| `product_variants.price / compare_at_price / cost_price` | Nullable, chỉ còn giá trị v2 | `listing_variants.price_vnd / compare_at_price_vnd / cost_price_vnd` |
| `orders.recipient_* / shipping_*` | Nullable, chỉ có ở đơn v2; app mất quyền UPDATE | `order_address_snapshots` |
| `orders.confirmed_at` (và mốc thời gian tương tự) | Chỉ ý nghĩa với đơn v2 | Mốc trên `seller_orders` |
| `order_items.variant_id` / `unit_cost` | Giữ để tra cứu catalog chuẩn; `unit_cost` nullable (giá vốn là dữ liệu riêng của shop) | `listing_variant_id`, `listing_variants.cost_price_vnd` |
| `vouchers`, `order_discounts` | LEGACY v2 / P1 | Thiết kế voucher marketplace ở P1 |

### 3.5 REMOVE

**Không xóa bảng hay cột nào.** Các đối tượng bị bỏ là **ràng buộc/trigger/index đã được thay thế** (không chứa dữ liệu): `cart_items_cart_variant_uk`, `order_items_order_variant_uk`, `warehouses_code_uk`, `shipments_one_active_per_order_uk`, `payments_refund_only_succeeded_ck`, 5 trigger vòng đời của `orders` (chuyển sang `seller_orders`), `listing_variants_product_variant_idx` (thay bằng index offer công khai), `seller_ledger_entries_store_idx` (thay bằng covering index V032).

## 4. Chuyển dữ liệu v2 (V027)

| Quyết định | Lý do |
|---|---|
| Tạo **một** seller `is_platform_operated = true` + shop "Nova Legacy Store" (`nova-legacy-store`), không có `owner_user_id` | Dữ liệu v2 do chính Nova bán. **Không tạo tài khoản cá nhân, hồ sơ xác minh hay thành viên giả** để hợp thức hóa (TC-UPG-005: `1/true/0/0`) |
| Mỗi sản phẩm v2 → 1 listing APPROVED; mỗi SKU v2 → 1 listing variant (seller SKU = SKU cũ, giá = giá v2) | Không đổi giá, không đổi mã khách đã thấy |
| Tồn `inventory_balances` → `inventories`; movements/reservations/receipts gắn shop legacy, `operation_key = LEGACY:<id>` | Sổ kho liên tục, tồn = Σ sổ kho |
| Mỗi đơn v2 → **đúng một** đơn con cùng trạng thái, cùng tiền, cùng mốc thời gian; địa chỉ → `order_address_snapshots`; thanh toán → một allocation | Đơn lịch sử đọc được bằng mô hình mới (TC-UPG-003: 80/80/80) |
| **Không** tạo `commission_records`, `seller_ledger_entries`, `settlements` cho giao dịch cũ | Không có căn cứ hoa hồng lịch sử; Nova là người bán nên không có công nợ nhà bán (TC-UPG-004: 0 dòng) |
| Validate trong cùng transaction: so số listing/variant/tồn/đơn/dòng/allocation và tổng tiền; lệch → `RAISE` → rollback toàn bộ V027 | Backfill không bao giờ để lại trạng thái nửa vời |

Kết quả trên `nova_dev`: `store 1, 37 listings, 65 listing variants, 64 inventories, 80 seller orders, 161 lines, 81 allocations`. Trên bản sao nâng cấp, 18 chỉ số (gồm hash MD5 của toàn bộ snapshot dòng đơn) giống hệt trước/sau (TC-UPG-002).

## 5. Rủi ro đã gặp và cách xử lý

| Vấn đề | Xử lý |
|---|---|
| Lỗi biến record trong `post_seller_order_revenue` (V026) phát hiện khi seed | Sửa bằng migration mới V031 (không sửa V026 đã chạy) |
| Script so sánh nâng cấp ban đầu cho PASS giả (cả hai chuỗi baseline đều là cùng một thông báo lỗi) | Sửa truy vấn + thêm điều kiện "không chứa ERROR, đủ 18 trường"; chạy lại PASS thật |
| Trigger tác giả tin nhắn ticket chặn tin STATUS_CHANGE do hệ thống sinh | V031 |
| Báo cáo công nợ/hoa hồng chậm trên 640.000 bút toán | V032 + viết lại truy vấn (744 ms → 73 ms) |

## 6. Contract phá hủy — CHƯA thực hiện (blocker)

| Việc | Điều kiện trước khi làm |
|---|---|
| DROP `inventory_balances` | Backend Phase 02 không đọc bảng này; hết thời gian giữ để đối chiếu; backup + upgrade-check PASS |
| DROP cột giá trên `product_variants` | Không màn hình/báo cáo nào đọc giá v2; báo cáo lịch sử dùng `order_items.unit_price` |
| DROP cột địa chỉ trên `orders` | Đã đủ dữ liệu thay thế (02.12.2026: 111/111 đơn trên `nova_dev` có `order_address_snapshots`); còn chờ backend chỉ đọc bảng snapshot và chạy lại kiểm tra này ngay trước khi xóa |
| Thay voucher legacy | Thiết kế voucher marketplace (shop/nền tảng chịu chi phí) |

Không có bước nào ở trên được tự động thực hiện trong phase này.
