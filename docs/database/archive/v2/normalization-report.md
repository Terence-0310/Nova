> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Báo cáo chuẩn hóa

## 1. 1NF — giá trị nguyên tố, không nhóm lặp

| Kiểm tra | Kết quả |
|---|---|
| Không có cột chứa danh sách phân tách bằng dấu phẩy | Đạt. Vai trò, quyền, chuẩn tương thích, món combo, thiết bị khách đều tách thành bảng liên kết. |
| Không có nhóm cột lặp (`image1`, `image2`…) | Đạt. `product_images`, `order_items`. |
| JSONB | `specifications`, `option_values`, `payload`, `changes`: là **thuộc tính mô tả đa dạng**, không bao giờ dùng làm khóa, điều kiện JOIN hay tính toán. Đây là ngoại lệ có chủ đích (thuộc tính bán cấu trúc), không vi phạm 1NF ở mức nghiệp vụ. Mọi dữ liệu cần lọc/ràng buộc đều có cột riêng. |

## 2. 2NF — không phụ thuộc bộ phận vào khóa kép

Các bảng có PK kép:

| Bảng | PK | Thuộc tính không khóa | Phụ thuộc |
|---|---|---|---|
| role_permissions, user_roles, device_model_standards, variant_standards, wishlist_items, collection_items, bundle_items | (a, b) | `granted_at/by`, `detail`, `created_at`, `sort_order`, `note`, `quantity`, `is_optional` | Toàn bộ khóa (thuộc tính của **cặp**, không của riêng a hay b) |
| inventory_balances | (warehouse_id, variant_id) | on_hand, reserved, available | Toàn bộ khóa (tồn của SKU **tại kho đó**) |
| order_status_transitions | (from_status, to_status) | actor_scope, description | Toàn bộ khóa |

Các bảng còn lại có PK đơn (`id`), nên 2NF tự thỏa.

## 3. 3NF / BCNF — không phụ thuộc bắc cầu

| Bảng | Phụ thuộc hàm được xem xét | Kết luận |
|---|---|---|
| products | id → category_id, brand_id, slug…; slug → id (candidate key) | BCNF: mọi định thức là siêu khóa |
| product_variants | id → product_id, sku…; sku → id; (id, product_id) unique chỉ để làm đích FK kép | BCNF |
| variant_compatibilities | id → …; (variant_id, device_model_id) → status, conditions, source… | BCNF (cả hai định thức là khóa ứng viên) |
| vouchers | code → mọi thuộc tính; used_count phụ thuộc dữ liệu bảng khác (xem mục 4) | 3NF, có cột dẫn xuất có kiểm soát |
| order_items | id → …; (order_id, variant_id) → … | Thuộc tính snapshot (product_name, sku, unit_price…) phụ thuộc **dòng đơn tại thời điểm mua**, không phụ thuộc `variant_id` ở thời điểm hiện tại. Không phải phụ thuộc bắc cầu theo nghĩa nghiệp vụ (xem mục 4). |
| warranty_records | order_item_id → quantity, provider, ngày | `quantity`, `provider` lặp lại từ dòng đơn: denormalization có kiểm soát (mục 4) |
| return_request_items | id → …; `order_id` suy ra từ return_request_id | **Cố ý** lặp `order_id` để dùng 2 FK kép (đảm bảo dòng trả thuộc đúng đơn). Nhất quán vì cả hai FK cùng ép giá trị. |
| product_reviews | `product_id` suy ra từ `variant_id` | Lặp có kiểm soát bằng FK kép `(variant_id, product_id)`, phục vụ liệt kê đánh giá theo sản phẩm |
| orders | `recipient_*`, `shipping_*` (snapshot) | Không phụ thuộc `addresses` (có thể khác/thay đổi sau) |
| warehouses, addresses | `province`, `ward` lưu text | Không có bảng hành chính. Phụ thuộc "phường → tỉnh" tồn tại trong thực tế nhưng không cần ràng buộc ở MVP (EXTENSION) |

## 4. Denormalization có kiểm soát

| Dữ liệu lặp | Nguồn gốc | Vì sao lặp | Cơ chế giữ nhất quán |
|---|---|---|---|
| `order_items`: tên, SKU, biến thể, thuộc tính, ảnh, đơn giá, giá vốn, điều khoản bảo hành | catalog lúc checkout | Đơn lịch sử không được đổi theo catalog (BR-ORD-001) | Ghi một lần lúc checkout; trigger chặn sửa; app không có UPDATE |
| `orders`: địa chỉ người nhận | `addresses` lúc checkout | Đơn độc lập với sổ địa chỉ (BR-ORD-007) | Chỉ sửa được trước PACKING (trigger) |
| `orders`: subtotal, discount, total | Σ `order_items`, Σ `order_discounts` | Đọc nhanh, tái hiện hóa đơn | CHECK công thức + deferred trigger lúc COMMIT; bất biến sau checkout |
| `order_items.line_subtotal`, `line_total` | `unit_price × quantity − discount` | Đọc nhanh, tính hoàn tiền | CHECK trong dòng |
| `orders.payment_status` | payments + refunds | Hiển thị/lọc đơn theo trạng thái thanh toán | Chỉ hàm `refresh_order_payment_status()` (SECURITY DEFINER) được ghi; app không có quyền UPDATE cột |
| `inventory_balances` | Σ `inventory_movements`, Σ giữ hàng ACTIVE | Kiểm tra tồn O(1), khóa dòng để chống oversell | Trigger duy nhất cập nhật; truy vấn `consistency_checks.sql` đối chiếu |
| `inventory_movements.on_hand_after` | Số dư sau biến động | Thẻ kho, kiểm toán | Trigger ghi từ kết quả UPDATE |
| `vouchers.used_count` | Đếm `order_discounts` chưa trả lượt | Khóa dòng + CHECK giới hạn khi đồng thời | Trigger tăng/giảm; consistency check đối chiếu |
| `payments.refunded_amount` | Σ `refunds` PENDING/SUCCEEDED | Khóa dòng + CHECK ≤ amount | Trigger |
| `order_items.return_claimed_quantity` | Σ dòng trả đang mở/đã xong | Khóa dòng + CHECK ≤ quantity | Trigger |
| `support_tickets.first_response_at` | Tin nhắn STAFF_REPLY đầu tiên | KPI hỗ trợ | Trigger |
| `warranty_records.quantity/provider` | Dòng đơn | Bảo hành là thực thể độc lập có thể bị VOID | Tạo bằng trigger từ snapshot |
| `product_reviews.product_id`, `return_request_items.order_id` | Suy ra từ cột khác | Index liệt kê; ép "cùng cha" bằng FK kép | FK kép |

Mọi cột dẫn xuất đều được kiểm chứng tự động: [consistency_checks.sql](../../database/queries/consistency_checks.sql) trả 0 vi phạm sau seed, sau toàn bộ test (kể cả concurrency) và sau khi khôi phục backup (TC-DAT-001/002, TC-BAK-004).

## 5. Không chuẩn hóa máy móc

- Không tách `customer_profiles` khỏi `users`: quan hệ 1–1, vòng đời giống nhau, ít cột.
- Không tạo `order_addresses` riêng: snapshot 1–1 với đơn, nằm luôn trong `orders`.
- Không tạo bảng `voucher_usages` riêng: `order_discounts` vừa là khoản giảm trên đơn vừa là lượt dùng voucher, tránh hai bảng phải đồng bộ.
- Không tạo bảng lịch sử riêng cho đổi trả và bảo hành: luồng ticket chứa lịch sử (STATUS_CHANGE) và hội thoại.
