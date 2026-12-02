# Logical Model & Relational Schema — Nova v3.0 Marketplace

> Phần mô tả do người viết; phần **Relational Schema** bên dưới được **sinh tự động** từ catalog PostgreSQL (`database/scripts/generate_docs.py`), nên luôn khớp database. Template: `database/scripts/templates/logical-model.head.md`.

## 1. Thực thể chính và vai trò

| Thực thể | Bảng | Ghi chú thiết kế |
|---|---|---|
| Người dùng | `users` | Một tài khoản cho cả khách, nhân sự nền tảng và thành viên shop |
| Nhà bán | `sellers` | Pháp nhân/cá nhân bán hàng; `is_platform_operated` cho shop legacy của Nova |
| Shop | `stores` | Mặt tiền bán hàng của nhà bán (MVP: 1 shop / nhà bán, cấu trúc cho phép nhiều) |
| Thành viên shop | `store_members` | Bảng kết hợp user × shop với cờ quyền |
| Sản phẩm chuẩn | `products`, `product_variants` | **Master catalog** do Nova quản lý; Nova Fit gắn vào biến thể chuẩn |
| Listing | `product_listings` | Shop đăng bán một sản phẩm chuẩn (1 listing / shop / sản phẩm), qua kiểm duyệt |
| Offer / SKU của shop | `listing_variants` | Đơn vị bán: seller SKU, giá, giá vốn riêng của shop |
| Tồn kho | `inventories` | Shop × kho × listing variant; thay đổi chỉ qua `inventory_movements` và `inventory_reservations` |
| Đơn cha | `orders` | Một lần checkout của khách, một payment, trạng thái **dẫn xuất** |
| Đơn con | `seller_orders` | Phần của một shop trong đơn cha; vòng đời, vận đơn, hủy, đổi trả riêng |
| Dòng đơn | `order_items` | Snapshot giá/SKU/tên shop/bảo hành; thuộc đúng một đơn con |
| Phân bổ thanh toán | `payment_allocations` | Payment × đơn con: số tiền, trạng thái thu, bộ đếm hoàn |
| Hoa hồng | `commission_rules`, `commission_records` | Quy tắc theo thời gian; snapshot cho mỗi đơn con |
| Sổ công nợ nhà bán | `seller_ledger_entries` | Append-only, mỗi sự kiện một lần (`event_key`) |
| Đối soát & chi trả | `settlements`, `settlement_items`, `payouts` | Kỳ theo shop; chi trả mô phỏng |

## 2. Quan hệ then chốt (cardinality / optionality)

| Quan hệ | Bản số | Ràng buộc thực thi |
|---|---|---|
| seller 1 — N store | bắt buộc phía store | FK `stores.seller_id` NOT NULL |
| store 1 — N store_members N — 1 user | một dòng / (store, user), đúng một OWNER | UNIQUE + partial UNIQUE |
| product 1 — N product_listings N — 1 store | 0..1 listing / (store, product) | UNIQUE (store_id, product_id) |
| product_listing 1 — N listing_variants N — 1 product_variant | biến thể phải thuộc cùng sản phẩm, listing phải cùng shop | FK kép (listing_id, store_id, product_id), (product_variant_id, product_id) |
| listing_variant 1 — N inventories | tồn cùng shop | FK kép (listing_variant_id, store_id) |
| order 1 — N seller_orders | 1..N, tối đa một đơn con / shop / đơn cha | UNIQUE (order_id, store_id); deferred trigger: tổng đơn cha = Σ đơn con |
| seller_order 1 — N order_items | ≥ 1 dòng (kiểm tra lúc COMMIT) | FK kép (seller_order_id, store_id), deferred trigger |
| payment 1 — N payment_allocations N — 1 seller_order | Σ allocation = payment; allocation = tổng đơn con | deferred trigger + FK kép |
| seller_order 1 — 0..1 commission_record | 0 cho shop legacy | UNIQUE seller_order_id |
| seller_ledger_entry 1 — 0..1 settlement_item | một bút toán vào tối đa một kỳ | UNIQUE ledger_entry_id |
| settlement 1 — N payouts | Σ payout thành công ≤ approved | bộ đếm + CHECK |

## 3. Quyết định chuẩn hóa / phi chuẩn hóa có chủ đích

Xem `normalization-report.md`. Tóm tắt: snapshot trên dòng đơn/địa chỉ/hoa hồng (giá trị tại thời điểm giao dịch), bộ đếm (`reserved`, `refunded_amount`, `paid_amount`, `return_claimed_quantity`, `reversed_amount`) được duy trì bằng trigger để kiểm tra bất biến bằng CHECK, `store_id` lặp lại ở bảng con để FK kép chặn liên kết chéo shop.
