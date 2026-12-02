> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Mô hình logic (Logical Model) theo domain

- **ERD:** [diagrams/README.md](diagrams/README.md) gồm ERD tổng quan + 7 ERD theo nhóm domain, **sinh tự động từ schema thật** (file `.mmd` chỉnh được; `nova-overview.drawio` mở bằng draw.io).
- **Chi tiết từng cột/ràng buộc:** [data-dictionary.md](data-dictionary.md).
- **Quy tắc:** [business-rules.md](business-rules.md).

Quy ước chung cho mọi bảng:
- PK là `id bigint GENERATED ALWAYS AS IDENTITY` (ADR-001). Riêng bảng liên kết thuần dùng PK kép.
- Mã công khai (order_code, payment_code…) là **candidate key** có UNIQUE.
- Khóa ngoại kép (composite FK) được dùng khi cần **chứng minh hai cột thuộc cùng một cha**, ví dụ dòng trả phải thuộc cùng đơn với yêu cầu trả.
- Không dùng `ON DELETE CASCADE`, trừ 2 quan hệ "vật chứa": giỏ → dòng giỏ, bộ sưu tập → món.

---

## A. Identity

**Mô tả.** Một bảng `users` cho mọi loại tài khoản. Vai trò nghiệp vụ qua `user_roles` (N–N) và quyền chi tiết qua `role_permissions`. Địa chỉ là sổ địa chỉ có xóa mềm. Phiên đăng nhập và mã một lần chỉ lưu hash.

**Quan hệ.** users 1–N addresses, refresh_tokens, account_tokens. users N–N roles. roles N–N permissions.

**Quy tắc.** BR-IAM-001…006.

**Ví dụ dữ liệu.** `an.nguyen@example.com`, status ACTIVE, vai trò CUSTOMER, 1 địa chỉ mặc định ở "Phường Bến Thành".

**Truy vấn mẫu** (quyền của một người dùng):
```sql
SELECT DISTINCT p.code FROM nova.user_roles ur
JOIN nova.role_permissions rp ON rp.role_id = ur.role_id
JOIN nova.permissions p ON p.id = rp.permission_id
WHERE ur.user_id = :user_id;
```
**Lỗi thường gặp.**
- Lưu email có chữ hoa (bị CHECK chặn): hãy chuẩn hóa ở backend.
- Đặt địa chỉ mặc định mới mà không bỏ mặc định cũ: phải `UPDATE … SET is_default = false` trước, trong cùng transaction.
- Xóa cứng user: không cấp quyền DELETE. Dùng xóa mềm + ẩn danh.

**Mở rộng.** Đăng nhập mạng xã hội (`user_identities`), 2FA (`user_mfa_factors`).

## B. Catalog

**Mô tả.** `products` là thứ khách duyệt. `product_variants` (SKU) là thứ được định giá, tồn kho và bán. Thông số khác nhau theo loại hàng nằm trong `specifications` (JSONB). Những gì cần lọc/JOIN (danh mục, thương hiệu, giá, trạng thái) là cột riêng.

**Quan hệ.** categories (đệ quy) 1–N products. brands 1–N products. warranty_policies 0..1–N products. products 1–N product_variants, product_images. product_images N–0..1 product_variants qua FK kép `(variant_id, product_id)`.

**Quy tắc.** BR-CAT-001…006.

**Ví dụ.** Sản phẩm "Bàn phím cơ Nova K01 75%" có 3 SKU: NOVA-K01-WHITE-RED 890.000đ (giá gạch 990.000đ), NOVA-K01-BLACK-BROWN, NOVA-K01-PINK-RED 920.000đ.

**Truy vấn mẫu.** Q01–Q03 trong [business_queries.sql](../../database/queries/business_queries.sql).

**Lỗi thường gặp.**
- Đặt giá ở `products`: giá thuộc SKU.
- Nhét màu/kích thước vào tên sản phẩm thay vì tạo biến thể.
- Xóa SKU đã bán: chỉ được ARCHIVED.

**Mở rộng.** Bảng option/option_value chuẩn hóa khi cần lọc theo màu trên toàn catalog. Lịch sử giá.

## C. Nova Fit

**Mô tả.** Khách chọn model thiết bị. Hệ thống trả kết luận cho từng SKU: VERIFIED / CONDITIONAL (kèm điều kiện) / NOT (kèm lý do) hoặc UNKNOWN khi không có dòng. Mỗi kết luận có nguồn, người xác minh và thời điểm. Bảng chuẩn (`compatibility_standards`, `device_model_standards`, `variant_standards`) giúp nhân viên tìm ứng viên, **không** dùng để tự kết luận.

**Quan hệ.** device_models N–N product_variants qua `variant_compatibilities` (thực thể liên kết có thuộc tính). device_models N–N compatibility_standards. product_variants N–N compatibility_standards. users N–N device_models qua `customer_devices`.

**Quy tắc.** BR-FIT-001…005.

**Ví dụ.** Hub 6-in-1 × Dell Inspiron 15 3530 = CONDITIONAL, "Cổng USB-C của máy chỉ truyền dữ liệu: dùng được USB/SD, không xuất HDMI" (nguồn ILLUSTRATIVE trong demo).

**Truy vấn mẫu.** Q04 (SKU tương thích với thiết bị). Kết luận cho một cặp (UNKNOWN khi thiếu):
```sql
SELECT coalesce(vc.status, 'UNKNOWN') FROM (SELECT 1) x
LEFT JOIN nova.variant_compatibilities vc ON vc.variant_id = :variant_id AND vc.device_model_id = :device_id;
```
**Lỗi thường gặp.**
- Kết luận "tương thích" chỉ vì cùng USB-C (USB-C có thể không xuất hình/không nhận sạc).
- Hiển thị dữ liệu `ILLUSTRATIVE` như đã xác minh.

**Mở rộng.** Hàng đợi xác minh lại theo `verified_at` cũ. Gợi ý ứng viên từ bảng chuẩn.

## D. Inventory

**Mô tả.** Mô hình **sổ kho + số dư**.
- `inventory_movements` (chỉ thêm) là nguồn sự thật của on_hand. Mỗi dòng có chứng từ gốc: phiếu nhập, giữ hàng đã tiêu thụ, dòng trả, vận đơn hoàn hoặc lý do điều chỉnh.
- `inventory_balances` là số dư hiện tại do trigger cập nhật.
- `inventory_reservations` giữ hàng cho dòng đơn.

**Quan hệ.** warehouses N–N product_variants qua inventory_balances (PK kép). inventory_movements N–1 phiếu nhập / giữ hàng / dòng trả / vận đơn (FK tùy chọn, CHECK bắt buộc đúng loại). inventory_reservations 1–1 order_items (UNIQUE), FK kép `(order_item_id, variant_id)`.

**Quy tắc.** BR-INV-001…008.

**Ví dụ.** Phiếu PR-…: nhập 1 hub bạc. Đơn A giữ 1 → available 0. Đơn B checkout cùng lúc → bị từ chối (`inventory_balances_reserved_le_on_hand_ck`).

**Truy vấn mẫu** (thẻ kho một SKU):
```sql
SELECT occurred_at, movement_type, quantity_delta, on_hand_after, reason
FROM nova.inventory_movements WHERE variant_id = :variant_id ORDER BY occurred_at DESC;
```
**Lỗi thường gặp.**
- UPDATE trực tiếp on_hand: ứng dụng không có quyền. Hãy ghi một movement.
- Giữ hàng không theo thứ tự `variant_id` → nguy cơ deadlock giữa hai checkout.

**Mở rộng.** Chuyển kho (TRANSFER_IN/OUT), nhiều kho, lô/hạn, giá vốn bình quân.

## E. Cart & Wishlist

**Mô tả.** Một giỏ/khách, một dòng/SKU, không giá, không giữ hàng. Wishlist ở mức sản phẩm.

**Quy tắc.** BR-CRT-001…002.

**Ví dụ.** Giỏ của khách có 2 dòng, một dòng gắn `source_bundle_id` của combo PICK-GIFT-SV.

**Lỗi thường gặp.**
- Lưu tổng tiền giỏ trong database.
- Tin giá app gửi lên lúc checkout.

## F. Orders

**Mô tả.** Đơn = header (tiền, địa chỉ snapshot, trạng thái) + dòng đơn (snapshot) + giảm giá + lịch sử. Checkout là **một transaction** (xem transaction-design.md).

**Quan hệ.** users 1–N orders. orders 1–N order_items, order_discounts, order_status_history. vouchers 1–N order_discounts. order_status_transitions là bảng tra cứu ma trận.

**Quy tắc.** BR-ORD-001…012, BR-PRM-004.

**Ví dụ.**
- Đơn 2 × 500.000 + 1 × 200.000, voucher 10% trần 30.000, phí giao 30.000 → subtotal 1.200.000, giảm 30.000, tổng 1.200.000.
- Giảm giá phân bổ: dòng 1.000.000 nhận 25.000, dòng 200.000 nhận 5.000.

**Truy vấn mẫu.** Q07, Q08.

**Lỗi thường gặp.**
- JOIN sang `product_variants` để lấy giá cho đơn cũ (sai): dùng `order_items.unit_price`.
- Cập nhật `status` mà không kèm `version` → ghi đè cập nhật của người khác.

**Mở rộng.** Đơn nhiều kho, tách đơn, hóa đơn điện tử.

## G. Payment

**Mô tả.** `payments` = các lần thử thanh toán. `payment_events` = hộp thư webhook chống trùng. `refunds` có tổng ≤ số đã thu. `orders.payment_status` do database tính lại.

**Quan hệ.** orders 1–N payments (FK kép `(order_id, method)` → `orders(id, payment_method)`). payments 1–N refunds (FK kép `(payment_id, order_id)`). payment_events N–0..1 payments.

**Quy tắc.** BR-PAY-001…007.

**Ví dụ.** Đơn chuyển khoản 280.000đ: hoàn 100.000 → PARTIALLY_REFUNDED. Hoàn 180.000 thất bại thì hạn mức được trả lại. Hoàn tiếp 180.000 thành công → REFUNDED.

**Lỗi thường gặp.**
- Xử lý webhook trước khi ghi inbox → xử lý hai lần.
- Ghi `payment_status` từ backend: không có quyền, đây là cột dẫn xuất.

## H. Shipping

**Mô tả.** Vận đơn gắn với đơn (MVP: ≤ 1 vận đơn đang hoạt động). Sự kiện vận chuyển được ghi tự động khi đổi trạng thái. Sự kiện từ hãng chống trùng bằng `external_event_id`.

**Quy tắc.** BR-SHP-001…003, BR-ORD-008, BR-INV-008.

**Ví dụ.** GHN: PENDING → PICKED_UP (mã TRK…) → IN_TRANSIT → DELIVERED. Giao thất bại: FAILED → RETURNED → đơn CANCELLED + DELIVERY_RETURN.

## I–J. Promotion & Nova Picks

**Mô tả.**
- Voucher có bộ đếm lượt dùng được khóa dòng, nên không vượt giới hạn khi đồng thời.
- `order_discounts` là bản ghi sử dụng.
- Combo do nhân viên cấu hình. Giá combo luôn là tổng giá SKU hiện tại (`v_bundle_pricing`).

**Quan hệ.** vouchers 1–N order_discounts. usage_scenarios 1–N bundles/collections. bundles N–N product_variants qua bundle_items. collections N–N products qua collection_items.

**Quy tắc.** BR-PRM-001…004, BR-PCK-001…002.

**Truy vấn mẫu.** Q05, Q16.

**Lỗi thường gặp.**
- Lưu giá combo cố định (sẽ lệch khi giá SKU đổi).
- Kiểm tra giới hạn voucher bằng `SELECT count(*)` rồi mới INSERT (race condition). Database đã dùng UPDATE bộ đếm + CHECK.

## K. Nova Care

**Mô tả.**
- Mỗi đổi trả/bảo hành **sở hữu một ticket**. Luồng ticket là nơi duy nhất chứa hội thoại và lịch sử trạng thái (STATUS_CHANGE tự động).
- `warranty_records` tự tạo khi đơn DELIVERED theo điều khoản snapshot.

**Quan hệ.**
- support_tickets 1–N support_ticket_messages.
- support_tickets 1–0..1 return_requests / warranty_claims (UNIQUE ticket_id).
- order_items 1–0..1 warranty_records 1–N warranty_claims.
- return_requests 1–N return_request_items N–1 order_items (FK kép theo `order_id`).

**Quy tắc.** BR-CARE-001…006, BR-INV-007.

**Ví dụ.** Trả 1 hub do NOT_COMPATIBLE:
1. Ticket RETURN, yêu cầu REQUESTED → APPROVED → RECEIVED.
2. Hàng OPENED_GOOD → RESTOCK (movement RETURN_RESTOCK).
3. Hoàn tiền một đơn vị theo `line_total/quantity` → COMPLETED.

**Truy vấn mẫu.** Q14 (tỷ lệ trả), Q15 (bảo hành còn hiệu lực).

**Lỗi thường gặp.**
- Coi bảo hành là hoàn tiền.
- Nhập lại kho hàng lỗi (bị CHECK chặn).
- Tính thời hạn bảo hành theo chính sách hiện tại thay vì snapshot.

## L–M. Reviews, Notifications, Audit

- Đánh giá chỉ từ người mua của dòng đơn đã giao.
- Thông báo gắn `reference_code` công khai (không lộ id nội bộ).
- Audit log chỉ thêm và chặn khóa bí mật.

**Quy tắc.** BR-REV-001…002, BR-SYS-001…002.

---

## Toàn vẹn tham chiếu — tổng hợp

| Kiểu | Số lượng (thực tế) | Ghi chú |
|---|---|---|
| Khóa ngoại | 93 | Mọi FK có index hỗ trợ, trừ 5 cột "người tạo" (xem indexing-strategy.md) |
| FK kép đảm bảo "cùng cha" | 10 | product_images, order_items, inventory_reservations, payments, refunds, product_reviews (2), return_request_items (2), support_tickets |
| ON DELETE CASCADE | 2 | cart_items, collection_items |
| Thực thể liên kết N–N | role_permissions, user_roles, device_model_standards, variant_standards, variant_compatibilities, customer_devices, inventory_balances, wishlist_items, order_discounts, bundle_items, collection_items | |
