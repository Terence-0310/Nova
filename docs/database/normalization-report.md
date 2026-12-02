# Normalization Report — Nova v3.0 Marketplace

## 1. Kết luận

Schema đạt **3NF**, và **BCNF** cho mọi bảng thực thể/kết hợp, ngoại trừ các **phi chuẩn hóa có chủ đích** liệt kê ở §4 (snapshot lịch sử, bộ đếm bất biến, `store_id` lặp lại để FK kép). Mỗi trường hợp có lý do nghiệp vụ và có cơ chế giữ nhất quán.

## 2. 1NF

Mọi cột nguyên tử; không có danh sách trong cột (danh sách dùng bảng con: `listing_variants`, `settlement_items`, `payment_allocations`, `store_members`). `jsonb` chỉ dùng cho thông số linh hoạt không lọc/JOIN (`products.specifications`, payload webhook đã lọc bí mật, `audit_logs.changes`), có CHECK là object. Mọi bảng có PK (TC-SCH-002).

## 3. 2NF, 3NF, BCNF trên các bảng v3

| Bảng | Khóa | Phân tích |
|---|---|---|
| `sellers` | id; AK seller_code | Thuộc tính mô tả nhà bán; trạng thái duyệt phụ thuộc toàn khóa |
| `stores` | id; AK store_code, slug | Không lặp thông tin nhà bán (chỉ `seller_id`) |
| `store_members` | id; AK (store_id, user_id) | Cờ quyền phụ thuộc cặp (shop, user) → BCNF |
| `product_listings` | id; AK (store_id, product_id), listing_code | Trạng thái kiểm duyệt phụ thuộc listing, không phụ thuộc riêng shop/sản phẩm |
| `listing_variants` | id; AK (store_id, seller_sku), (listing_id, product_variant_id) | `store_id`, `product_id` có thể suy ra từ listing → lặp có chủ đích (§4.3); giá thuộc offer → đúng chỗ |
| `inventories` | id; AK (warehouse_id, listing_variant_id) | `store_id` lặp có chủ đích; `available` là cột generated (không lưu riêng) |
| `seller_orders` | id; AK (order_id, store_id), code | Tổng tiền là snapshot (§4.1); `store_name` snapshot |
| `payment_allocations` | id; AK (payment_id, seller_order_id) | `amount` phụ thuộc cặp; `order_id`, `store_id` lặp cho FK kép |
| `commission_rules` | id; AK rule_code | Khoảng hiệu lực không chồng (EXCLUDE) |
| `commission_records` | id; AK seller_order_id | Snapshot rule/bps/base (§4.1) |
| `seller_ledger_entries` | id; AK event_key | Sự kiện bất biến; không có phụ thuộc bắc cầu |
| `settlements` | id; AK settlement_code | `total_amount`, `paid_amount` là tổng hợp có kiểm soát (§4.2) |
| `settlement_items` | id; AK ledger_entry_id | `amount` lặp `signed_amount` của bút toán (§4.1, kỳ đóng băng) |
| `payouts` | id; AK idempotency_key, external_ref | — |

## 4. Phi chuẩn hóa có chủ đích

### 4.1 Snapshot (giá trị tại thời điểm nghiệp vụ)

| Snapshot | Lý do | Bảo vệ |
|---|---|---|
| `order_items`: giá, SKU, seller SKU, tên sản phẩm/biến thể, tên shop, bảo hành | Đơn lịch sử không đổi khi giá/tên đổi (BR-07) | DB tự điền lúc INSERT; không UPDATE được (TC-SNP-001…006) |
| `order_address_snapshots` | Địa chỉ giao không theo sổ địa chỉ | bất biến (TC-SNP-004) |
| `seller_orders` tổng tiền, `store_name` | Chứng từ của shop | bất biến sau tạo (TC-SNP-005) |
| `commission_records` rule, bps, base, fee | Hoa hồng không đổi khi quy tắc đổi | CHECK công thức + không UPDATE (TC-FIN-025) |
| `settlement_items.amount` | Kỳ đối soát là chứng từ đóng băng | items bất biến; kỳ đóng băng khi APPROVED |

### 4.2 Bộ đếm (tổng hợp duy trì bằng trigger)

`inventories.on_hand/reserved`, `payments.refunded_amount`, `payment_allocations.refunded_amount`, `commission_records.reversed_amount`, `settlements.total_amount/paid_amount`, `order_items.return_claimed_quantity`. Chúng **là dữ liệu dẫn xuất**, nhưng được lưu để CHECK có thể bảo đảm bất biến dưới đồng thời (khóa một dòng thay vì đếm nhiều dòng). Nhất quán với nguồn được kiểm tra bởi `consistency_checks.sql` (TC-DAT-001/002, TC-BAK-004, TC-UPG-006).

### 4.3 `store_id` lặp lại

`listing_variants`, `inventories`, `order_items`, `payment_allocations`, `refunds`, `seller_ledger_entries`, `settlement_items`, `payouts`, `shipments`, `support_tickets`, `return_requests`… đều mang `store_id` dù có thể suy ra qua bảng cha. Mục đích: **FK kép** `(parent_id, store_id)` để database chặn mọi liên kết chéo shop, và truy vấn Seller Center lọc trực tiếp theo shop. Giá trị không thể lệch vì FK kép bắt buộc trùng với bảng cha.

### 4.4 Trạng thái dẫn xuất của đơn cha

`orders.status` được tính lại từ đơn con bởi `nova.refresh_order_status` (ứng dụng không có quyền UPDATE cột này, TC-SEC-009). Lưu để truy vấn lịch sử đơn của khách không phải tổng hợp mỗi lần.

## 5. Cấu trúc deprecated (không tính vào đánh giá)

`inventory_balances` (đóng băng), cột giá trên `product_variants`, cột địa chỉ trên `orders` vẫn tồn tại vì dữ liệu v2 (xem `marketplace-migration-report.md` §3.4, §6). Chúng không còn được ghi nên không tạo bất thường cập nhật.
