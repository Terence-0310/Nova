> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Yêu cầu nghiệp vụ dữ liệu — Nova (Phase 01)

Nova là cửa hàng B2C **một người bán** chuyên phụ kiện công nghệ và đồ dùng góc học tập/làm việc cho người trẻ 18–28 tuổi, khởi đầu tại TP.HCM. Ba giá trị khác biệt đều cần dữ liệu đáng tin cậy:

- **Nova Fit**: mua đúng món, có dữ liệu tương thích đã kiểm chứng.
- **Nova Picks**: mua vừa đủ, có combo theo nhu cầu và ngân sách.
- **Nova Care**: yên tâm sau mua, có bảo hành theo đơn, đổi trả và hỗ trợ có lịch sử.

Phạm vi: chỉ **nền móng dữ liệu**. Backend, mobile và admin thuộc các phase sau.

Phân loại: **CORE** = có bảng/migration ngay. **EXTENSION** = đã thiết kế định hướng, chỉ thêm khi nghiệp vụ cần. **FUTURE** = chỉ ghi nhận (future-expansion.md).

## A. Identity & Access Management

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Tài khoản khách/nhân viên/quản trị | `users` (một bảng, vai trò quyết định quyền) | CORE |
| Vai trò CUSTOMER/STAFF/ADMIN, quyền chi tiết | `roles`, `permissions`, `role_permissions`, `user_roles` | CORE |
| Hồ sơ khách (tên, SĐT, ngày sinh, đồng ý marketing) | Cột trong `users` (1–1 nên không tách bảng) | CORE |
| Địa chỉ giao hàng (nhiều, 1 mặc định) | `addresses` (xóa mềm, partial unique mặc định) | CORE |
| Trạng thái tài khoản, khóa tạm do đăng nhập sai | `users.status`, `failed_login_attempts`, `locked_until` | CORE |
| Phiên đăng nhập (refresh token, xoay vòng) | `refresh_tokens` (chỉ hash SHA-256, `family_id`) | CORE |
| Xác minh email, khôi phục mật khẩu | `account_tokens` (hash, 1 lần dùng, hết hạn ≤ 7 ngày) | CORE |
| Guest | Không có bản ghi | — |
| Đăng nhập mạng xã hội, 2FA | — | FUTURE |

## B. Product Catalog

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Danh mục phân cấp | `categories.parent_id` (adjacency list) + trigger chống vòng lặp | CORE |
| Thương hiệu | `brands` (dùng chung cho phụ kiện và thiết bị khách) | CORE |
| Sản phẩm vs biến thể (SKU) | `products` (thứ khách xem) 1–N `product_variants` (đơn vị bán/giá/tồn) | CORE |
| Giá bán, giá gạch, giá vốn | `product_variants.price`, `compare_at_price`, `cost_price` (bigint VND) | CORE |
| Thông số linh hoạt theo loại hàng | `products.specifications` JSONB (object) | CORE |
| Thuộc tính biến thể (màu, switch) | `product_variants.option_values` JSONB nhỏ | CORE |
| Mã vạch để quét kho | `product_variants.barcode` (tùy chọn, unique) | CORE |
| Hình ảnh | `product_images` (URL, ảnh chính duy nhất) | CORE |
| Chính sách bảo hành | `warranty_policies` + snapshot vào dòng đơn | CORE |
| Trạng thái kinh doanh | `products.status` DRAFT/ACTIVE/INACTIVE/ARCHIVED; `product_variants.status` | CORE |
| Bảng tùy chọn biến thể chuẩn hóa (option/option_value) | — | EXTENSION (khi cần lọc theo màu trên toàn catalog) |
| Lịch sử giá | — | FUTURE (đơn hàng đã có snapshot giá) |

## C. Nova Fit

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Loại/hãng/model thiết bị của khách | `device_types`, `brands`, `device_models` (+ specs JSONB) | CORE |
| Chuẩn tương thích (USB-C, HDMI, Bluetooth, PD, Qi, OS, kích thước) | `compatibility_standards` + `device_model_standards`, `variant_standards` | CORE |
| Kết luận tương thích SKU × thiết bị | `variant_compatibilities`: VERIFIED / CONDITIONAL / NOT + điều kiện + nguồn + người xác minh + thời điểm | CORE |
| UNKNOWN | Không có dòng; backend trả UNKNOWN | CORE |
| Thiết bị đã lưu của khách | `customer_devices` | CORE |
| Gợi ý bằng AI/ML | — | Không làm (đặc tả) |

**Nguyên tắc:** chung chuẩn cổng **không** đồng nghĩa với tương thích. Các bảng `*_standards` chỉ giúp nhân viên tìm ứng viên để kiểm tra. Khách chỉ thấy kết luận đã có nguồn.

## D. Inventory

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Kho | `warehouses` (MVP 1 kho; mọi dòng tồn có `warehouse_id`) | CORE |
| Tồn hiện tại: on_hand, reserved, available | `inventory_balances` (available là cột sinh) | CORE |
| Lịch sử mọi biến động | `inventory_movements` (sổ kho chỉ thêm, `on_hand_after`) | CORE |
| Giữ hàng cho đơn | `inventory_reservations` (ACTIVE → RELEASED/CONSUMED, một lần) | CORE |
| Điều chỉnh tồn (kiểm kê, hàng lỗi) | movement ADJUSTMENT_IN/OUT, WRITE_OFF (bắt buộc lý do) | CORE |
| Nhập hàng | `purchase_receipts`, `purchase_receipt_items` (DRAFT → POSTED) | CORE (nhẹ) |
| Hàng hoàn do giao thất bại | movement DELIVERY_RETURN gắn `shipment_id` | CORE |
| Chuyển kho, nhà cung cấp, công nợ, lô/hạn dùng | — | FUTURE |

**Bất biến:** `available = on_hand − reserved`. `on_hand ≥ 0` và `reserved ≤ on_hand`. Mọi thay đổi on_hand đều có một dòng sổ kho.

## E. Shopping Cart & Wishlist

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Giỏ hàng server cho khách đã đăng nhập | `carts` (1 giỏ/khách), `cart_items` (1 dòng/SKU, số lượng 1–99, thời điểm thêm) | CORE |
| Không giữ hàng, không tin giá từ app | Không có cột giá; checkout đọc lại giá/tồn | CORE |
| Wishlist | `wishlist_items` (mức sản phẩm) | CORE |
| Gắn nguồn combo (đo tỷ lệ mua combo) | `cart_items.source_bundle_id`, `order_items.source_bundle_id` | CORE |

## F. Orders & Checkout

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Đơn hàng với mã công khai duy nhất | `orders.order_code` (ORD-YYMMDD-NNNNNN) | CORE |
| Snapshot dòng đơn (tên, SKU, biến thể, đơn giá, giá vốn, giảm giá, bảo hành, ảnh) | `order_items` (bất biến) | CORE |
| Snapshot địa chỉ | Cột `recipient_*`, `shipping_*` trong `orders` | CORE |
| Giảm giá đơn | `order_discounts` (cũng là bản ghi sử dụng voucher) | CORE |
| Thông tin hủy | `cancelled_at`, `cancelled_by`, `cancel_reason_code`, `cancel_note` | CORE |
| Chống tạo trùng | UNIQUE `(user_id, checkout_idempotency_key)` + `checkout_request_hash` | CORE |
| Vòng đời và chuyển trạng thái hợp lệ | `order_status_transitions` (ma trận) + trigger | CORE |
| Lịch sử trạng thái | `order_status_history` (trigger ghi, chỉ thêm) | CORE |
| Trạng thái thanh toán/vận chuyển/trả hàng tách riêng | `orders.payment_status` (dẫn xuất), `shipments.status`, `return_requests.status` | CORE |

Vòng đời đơn hàng (xem transaction-design.md):

```
PENDING_CONFIRMATION → CONFIRMED → PACKING → SHIPPING → DELIVERED → COMPLETED
        │                  │          │          │
        └──────────────────┴──────────┴──────────┴──→ CANCELLED (từ SHIPPING: chỉ khi giao thất bại)
```

## G. Payment & Refund

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| COD, chuyển khoản, cổng thanh toán sandbox | `payments.method` | CORE |
| Nhiều lần thử thanh toán | Mỗi dòng `payments` là một attempt (tối đa 1 attempt mở, 1 attempt thành công) | CORE |
| Mã giao dịch bên ngoài, idempotency | `provider_reference` UNIQUE theo phương thức; `idempotency_key` UNIQUE | CORE |
| Webhook/sự kiện | `payment_events` (inbox chống trùng) | CORE |
| Hoàn tiền | `refunds` (tổng ≤ đã trả) | CORE |
| Trạng thái thanh toán đơn | UNPAID / PENDING / PAID / FAILED / PARTIALLY_REFUNDED / REFUNDED (dẫn xuất) | CORE |
| Thẻ, CVV, OTP | **Không lưu** | — |
| Ví nội bộ, trả góp | — | Không làm / FUTURE |

## H. Shipping

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Đơn vị vận chuyển | `shipping_providers` (kể cả NOVA_SELF) | CORE |
| Vận đơn, mã vận đơn, phí, trạng thái | `shipments` (phí hãng thu của Nova, tiền COD cần thu) | CORE |
| Lịch sử vận chuyển | `shipment_events` (tự ghi khi đổi trạng thái + sự kiện hãng, chống trùng) | CORE |
| Nhiều kiện/nhiều lần giao | Bỏ partial unique + thêm `shipment_items` | EXTENSION |
| Tối ưu tuyến, GPS | — | Không làm |

## I. Promotion & Voucher

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Giảm cố định / theo % | `vouchers.discount_type`, `discount_value`, trần `max_discount_amount` | CORE |
| Thời hạn, đơn tối thiểu, đối tượng (hàng/phí giao) | `starts_at`, `ends_at`, `min_order_amount`, `target` | CORE |
| Giới hạn tổng lượt và lượt mỗi khách (an toàn khi đồng thời) | `usage_limit_total` + bộ đếm `used_count` (CHECK), `usage_limit_per_user` | CORE |
| Lượt sử dụng | `order_discounts` | CORE |
| Khuyến mãi tự động, giới hạn theo danh mục/sản phẩm | — | EXTENSION |
| Flash sale, xếp chồng nhiều chương trình | — | Không làm |

## J. Nova Picks

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Bộ sưu tập theo nhu cầu/ngân sách | `collections`, `collection_items`, `usage_scenarios` | CORE |
| Combo SKU cụ thể, bỏ được món tùy chọn | `bundles`, `bundle_items.is_optional` | CORE |
| Giá combo theo SKU hiện tại | View `v_bundle_pricing` (không lưu giá) | CORE |
| Cá nhân hóa/AI | — | Không làm |

## K. Nova Care

| Yêu cầu | Thiết kế | Loại |
|---|---|---|
| Chính sách bảo hành theo thời điểm mua | Snapshot trên `order_items` | CORE |
| Quyền bảo hành theo dòng đơn | `warranty_records` (tự tạo khi giao) | CORE |
| Yêu cầu bảo hành | `warranty_claims` | CORE |
| Đổi trả (không vượt số đã mua) | `return_requests`, `return_request_items` + bộ đếm `return_claimed_quantity` | CORE |
| Ticket hỗ trợ + hội thoại + lịch sử xử lý | `support_tickets`, `support_ticket_messages` (STATUS_CHANGE tự động) | CORE |

Bảo hành, đổi trả và hoàn tiền là **ba khái niệm riêng**. Một đổi trả có thể dẫn tới hoàn tiền (`refunds.return_request_id`). Một yêu cầu bảo hành có thể kết thúc bằng sửa chữa/đổi mới mà không có dòng tiền nào.

## L. Reviews

`product_reviews`: chỉ người mua của dòng đơn đã giao, mỗi dòng một đánh giá, điểm 1–5, kiểm duyệt (PENDING/APPROVED/REJECTED/HIDDEN), `is_sample` cho dữ liệu demo. Ảnh đánh giá là EXTENSION.

## M. Notifications & Administration

`notifications` (đã đọc = `read_at`) và `audit_logs` (chỉ thêm, chặn khóa bí mật). Không tạo bảng "system settings" chung vì chưa có cấu hình nào cần lưu trong database. Các giá trị như thời hạn đổi trả để ở cấu hình backend.
