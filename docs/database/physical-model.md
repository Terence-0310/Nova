# Physical Model — Nova v3.0 Marketplace

Chi tiết từng cột/ràng buộc/index: `data-dictionary.md` (sinh từ catalog). Tài liệu này giải thích **lựa chọn vật lý**.

## 1. Nền tảng

| Hạng mục | Giá trị |
|---|---|
| DBMS | PostgreSQL 18.7 (image `nova-postgres:18.7-pgtap1.3.4`, Debian trixie), locale `C.UTF-8` (builtin), timezone UTC |
| Schema | `nova` (owner `nova_owner`), extension `pg_trgm`, `unaccent`, `btree_gist` trong schema `nova` |
| Kết nối dev | `127.0.0.1:55432` (chỉ loopback, không public ra Internet) |
| Database | `nova_dev` (demo), `nova_test` (tạo lại mỗi lần test), `nova_perf` (dataset hiệu năng), `nova_restore_check` (kiểm tra backup), `nova_upgrade_check` (diễn tập nâng cấp) |
| Quy mô hiện tại | 73 bảng, 801 cột, 2 view, 158 FK (40 FK kép), 253 CHECK, 93 UNIQUE, 2 EXCLUDE, 342 index, 128 trigger (6 constraint trigger deferred), 83 hàm (30 SECURITY DEFINER) |

## 2. Kiểu dữ liệu

| Dữ liệu | Kiểu | Lý do |
|---|---|---|
| Khóa | `bigint GENERATED ALWAYS AS IDENTITY`; `users.public_id uuid` (UUIDv7) | Nhỏ, nhanh, không lộ ra API (ADR-001) |
| Tiền VND | `bigint` (đồng), tên `*_amount`, `price_vnd`, `fee_amount`, `signed_amount` | Không sai số làm tròn; TC-SCH-003/005 |
| Hoa hồng | `rate_bps integer` 0–10000 + `floor()` | Không dùng số thực; công thức kiểm tra bằng CHECK |
| Thời điểm | `timestamptz` | TC-SCH-004 |
| Kỳ đối soát | `date` + `daterange` trong EXCLUDE | Chống chồng kỳ |
| Enum nghiệp vụ | `varchar` + CHECK | Thêm giá trị bằng migration đơn giản (ADR-002) |
| Hash bí mật | `bytea` (SHA-256 32 byte) / chuỗi bcrypt | Không lưu dạng dùng được |
| Tham chiếu giấy tờ nhà bán | `varchar` CHECK `^(vault|demo)://` | Không lưu file/số giấy tờ |
| Thuộc tính linh hoạt | `jsonb` CHECK là object | Chỉ cho thông số không lọc/JOIN |

## 3. Kỹ thuật bảo đảm toàn vẹn

| Kỹ thuật | Dùng cho | Ví dụ |
|---|---|---|
| **FK kép** `(id, store_id)` / `(id, order_id)` / `(id, product_id)` + UNIQUE `(id, store_id)` ở bảng cha | Không thể liên kết chéo shop/đơn/sản phẩm | `listing_variants (listing_id, store_id, product_id) → product_listings`, `order_items (seller_order_id, store_id) → seller_orders`, `settlement_items (ledger_entry_id, store_id) → seller_ledger_entries` |
| **Bộ đếm + CHECK + row lock** | Bất biến nhiều dòng an toàn khi đồng thời | `inventories.reserved ≤ on_hand`, `payment_allocations.refunded_amount ≤ amount`, `settlements.paid_amount ≤ approved_amount`, `commission_records.reversed_amount ≤ fee_amount`, `order_items.return_claimed_quantity ≤ quantity` |
| **Constraint trigger DEFERRABLE INITIALLY DEFERRED** | Bất biến chỉ đúng sau cả transaction | Tổng đơn cha = Σ đơn con = Σ dòng; Σ allocation = payment |
| **EXCLUDE (btree_gist)** | Không chồng khoảng thời gian | `commission_rules` cùng phạm vi; `settlements` của một shop |
| **Partial UNIQUE** | Duy nhất có điều kiện | một OWNER / shop; một vận đơn hoạt động / đơn con; một địa chỉ mặc định |
| **Append-only trigger** | Sổ không sửa/xóa | `seller_ledger_entries`, `inventory_movements`, `product_moderations`, `order_status_history`, `audit_logs` |
| **SECURITY DEFINER + `SET search_path = nova, pg_temp`** | Trigger ghi bảng mà `nova_app` không có quyền ghi | Cập nhật tồn, trạng thái dẫn xuất, ledger |
| **Idempotency key UNIQUE** | Không xử lý trùng | `orders (user_id, checkout_idempotency_key)`, `inventory_movements.operation_key`, `seller_ledger_entries.event_key`, `payment_events` inbox, `payouts.idempotency_key`, `refunds.idempotency_key` |

## 4. Mã chứng từ

`nova.make_document_code(prefix)` sinh mã đọc được: `ORD-YYMMDD-NNNNNN`; đơn con = mã đơn cha + `-A/-B/…`; `SEL-00001`, `S0001`, `STL-YYMMDD-NNNNNN` cho nhà bán/shop/kỳ đối soát. Mã là AK (UNIQUE), API dùng mã thay cho `id`.

## 5. Xóa dữ liệu

Không xóa cứng dữ liệu giao dịch/tài chính (không có ON DELETE CASCADE trên các bảng này, TC-SCH-009; chỉ `cart_items` và `collection_items` cascade theo container). Đối tượng nghiệp vụ dùng trạng thái (SUSPENDED, CLOSED, DISCONTINUED, REMOVED) thay cho DELETE; người dùng xóa mềm + ẩn danh.

## 6. Kích thước đo được

`nova_dev` 20 MB (legacy + demo). `nova_perf`: 200.000 đơn cha, 400.403 đơn con, 500.000 dòng, 640.906 bút toán — dùng cho `performance-report.md`. Chưa có số liệu production.
