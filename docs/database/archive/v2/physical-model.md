> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Thiết kế vật lý PostgreSQL

## 1. Quy ước đặt tên

| Đối tượng | Quy ước | Ví dụ |
|---|---|---|
| Schema | `nova` (không dùng `public`) | `nova.orders` |
| Bảng | snake_case, số nhiều, tiếng Anh | `order_items`, `inventory_movements` |
| Cột | snake_case. Khóa ngoại `<thực thể>_id`. Thời điểm `<động từ>_at`. Ngày `<...>_on` | `placed_at`, `starts_on` |
| Tiền | hậu tố `_amount`, `price`, `cost`, `_fee` | `total_amount`, `unit_cost` |
| PK / FK / UNIQUE / CHECK | `<bảng>_pk`, `<bảng>_<ý nghĩa>_fk`, `_uk`, `_ck` | `orders_idempotency_uk` |
| Index | `<bảng>_<cột/mục đích>_idx`; unique index `_uk` | `orders_open_queue_idx` |
| Trigger | `<bảng>_<mục đích>` | `orders_before_write` |
| Hàm trigger | `trg_<bảng>_<mục đích>` | `trg_inventory_movements_apply` |
| Quy tắc bị vi phạm (trigger) | lỗi `23514 check_violation`, `CONSTRAINT = '<tên quy tắc>'`, message bắt đầu bằng mã BR | `orders_status_transition` |

Không dùng từ khóa SQL làm tên (không có cột `order`, `user`, `type` đứng riêng ở bảng chính; `notifications.type` là ngoại lệ an toàn trong PostgreSQL). Không viết tắt khó hiểu. Test TC-SCH-008 kiểm tra mọi ràng buộc theo quy ước.

## 2. Chiến lược định danh — ADR-001

- PK: `bigint GENERATED ALWAYS AS IDENTITY`. Nhỏ (8 byte), index gọn, chèn tuần tự, JPA `GenerationType.IDENTITY` hỗ trợ tốt.
- Định danh công khai tách riêng:
  - `users.public_id uuid DEFAULT uuidv7()`. UUIDv7 có sẵn trong PostgreSQL 18, sắp xếp theo thời gian nên index không phân mảnh như UUIDv4.
  - Mã nghiệp vụ `ORD-/PAY-/RF-/SHP-/RT-/WC-/WR-/TKT-/PR-YYMMDD-NNNNNN` lấy từ sequence riêng, có UNIQUE.
- API **không bao giờ** nhận/trả id nội bộ của đơn/thanh toán. Khách không đoán được số đơn của người khác: quyền sở hữu vẫn kiểm tra ở backend, mã chỉ giảm rủi ro liệt kê.

## 3. Tiền tệ và số — ADR-002

- `bigint` theo **đồng** (VND không có đơn vị lẻ). Không FLOAT/REAL/DOUBLE/NUMERIC/MONEY (TC-SCH-003).
- `currency char(3) = 'VND'` trên đơn (CHECK) để mở rộng sau này mà không phải đổi kiểu.
- **Làm tròn:** giảm theo % = `floor(base × pct / 100)`, sau đó áp trần. Phân bổ giảm giá vào dòng: `floor(disc × line / subtotal)`, phần dư cộng vào dòng có `line_subtotal` lớn nhất (thứ hai theo `variant_id`). Hoàn tiền một phần dòng: `line_total / quantity × số trả` (chia nguyên, backend quyết định phần dư).
- Phạm vi: giá ≤ 1 tỷ/đơn vị (CHECK). Mọi khoản ≥ 0.
- Giá vốn: `product_variants.cost_price` (chuẩn hiện tại) → snapshot `order_items.unit_cost`. Giá nhập thực tế ở `purchase_receipt_items.unit_cost`.

## 4. Thời gian

- `timestamptz` cho mọi thời điểm (TC-SCH-004). Server `timezone = UTC`. Backend hiển thị `Asia/Ho_Chi_Minh`.
- `date` khi nghiệp vụ chỉ cần ngày: `warranty_records.starts_on/ends_on` (ngày theo giờ Việt Nam), `users.date_of_birth`.
- Tách **thời gian nghiệp vụ** và **thời gian ghi nhận** ở nơi có ý nghĩa: `inventory_movements.occurred_at` / `recorded_at`, `order_status_history.changed_at` / `recorded_at`.
- `created_at` có ở mọi bảng thực thể. `updated_at` chỉ ở bảng có cập nhật (trigger). `deleted_at` **chỉ** ở `users` và `addresses` (xóa mềm có ý nghĩa nghiệp vụ). Không thêm máy móc.

## 5. Enum — ADR-003

Trạng thái dùng `varchar + CHECK (... IN (...))` thay vì `CREATE TYPE ... AS ENUM`:
- JPA `@Enumerated(EnumType.STRING)` ánh xạ trực tiếp.
- Thêm/bớt giá trị bằng một migration `ALTER TABLE … DROP/ADD CONSTRAINT`, không vướng hạn chế của `ALTER TYPE` trong transaction.
- Ma trận chuyển trạng thái đơn hàng là **bảng** `order_status_transitions` (dữ liệu, tài liệu hóa được). Các vòng đời nhỏ hơn (vận đơn, thanh toán, ticket, đổi trả, bảo hành) dùng ma trận trong hàm trigger.

## 6. JSONB

Chỉ 4 nơi, đều là dữ liệu **mô tả, không dùng để JOIN/tính tiền/kiểm tra ràng buộc**:

| Cột | Lý do |
|---|---|
| `products.specifications` | Thông số khác nhau theo loại hàng (công suất, chiều dài, layout…) |
| `product_variants.option_values` / `order_items.option_values` | Thuộc tính hiển thị của biến thể + snapshot |
| `device_models.specifications` | Thông tin thiết bị tham khảo |
| `payment_events.payload`, `audit_logs.changes` | Payload bên ngoài / thay đổi đã che dữ liệu |

Mọi JSONB có CHECK `jsonb_typeof = 'object'`. **Không** tạo GIN index trên JSONB vì chưa có truy vấn lọc theo JSONB. Thêm khi có (indexing-strategy.md).

## 7. Vòng đời dữ liệu

| Nhóm | Chính sách |
|---|---|
| Đơn hàng, dòng đơn, thanh toán, hoàn tiền, vận đơn, phiếu nhập, sổ kho, lịch sử trạng thái | **Không xóa** (trigger chặn DELETE, app không có quyền). Lưu tối thiểu 10 năm (chứng từ kế toán). Hủy = trạng thái, không phải xóa. |
| Sản phẩm, SKU, danh mục, thương hiệu, voucher, combo | Không xóa khi đã được tham chiếu. Dùng INACTIVE/ARCHIVED/ENDED. FK không CASCADE nên database tự chặn xóa nhầm. |
| Người dùng | Xóa mềm (`DELETED` + `deleted_at`) và **ẩn danh** PII (email → `deleted+<id>@invalid.local`, tên → "Người dùng đã xóa", SĐT/ngày sinh → NULL). Đơn hàng vẫn giữ snapshot tên/địa chỉ người nhận để thực hiện nghĩa vụ kế toán, nhưng thời hạn lưu cần tư vấn pháp lý (Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân). |
| Địa chỉ | Xóa mềm (ẩn khỏi sổ địa chỉ). Đơn đã có snapshot. |
| Refresh token, mã một lần | Xóa cứng định kỳ sau khi hết hạn/thu hồi 30 ngày (job backend). |
| Giỏ hàng, wishlist, thiết bị đã lưu | Xóa cứng khi khách bỏ. Giỏ bỏ quên > 90 ngày có thể dọn. |
| Thông báo | Xóa cứng sau 180 ngày. |
| payment_events | Giữ 2 năm rồi xóa (đã có dữ liệu tóm tắt trên payments). |
| audit_logs | Giữ ≥ 2 năm. Append-only, chặn cả TRUNCATE. |
| Bộ sưu tập | Có thể xóa cứng (không có tham chiếu giao dịch). CASCADE sang món. |

## 8. Ràng buộc — chọn tầng thực thi

| Loại quy tắc | Tầng | Ví dụ |
|---|---|---|
| Trong một dòng | `CHECK` | `total_amount = subtotal - … `, `reserved <= on_hand`, `rating BETWEEN 1 AND 5` |
| Duy nhất (kể cả có điều kiện) | `UNIQUE` / partial unique index | một địa chỉ mặc định, một thanh toán thành công/đơn |
| Hai cột cùng thuộc một cha | FK kép | dòng trả ↔ đơn của yêu cầu trả |
| Giới hạn cộng dồn nhiều dòng (tồn, voucher, hoàn tiền, số lượng trả) | **Bộ đếm trên dòng cha + CHECK**, cập nhật bằng trigger trong cùng transaction (khóa dòng cha) | `vouchers.used_count`, `payments.refunded_amount`, `order_items.return_claimed_quantity`, `inventory_balances.reserved` |
| Tổng header = Σ chi tiết | Constraint trigger **DEFERRABLE INITIALLY DEFERRED** (kiểm tra lúc COMMIT) | `orders_totals_match_lines` |
| Chuyển trạng thái | Trigger BEFORE UPDATE + ma trận | `orders_status_transition` |
| Ai được làm gì, thời hạn đổi trả, luồng nghiệp vụ | Backend | |

Không dùng CHECK gọi subquery hay hàm đọc bảng khác, vì PostgreSQL không đảm bảo ngữ nghĩa đó khi dữ liệu bảng khác thay đổi.

## 9. Kiểu dữ liệu đáng chú ý

| Kiểu | Dùng cho |
|---|---|
| `varchar(n)` | Mã, trạng thái, tên (giới hạn hợp lý để chặn dữ liệu rác) |
| `text` | Mô tả, điều khoản, nội dung tin nhắn |
| `bytea` (32 byte) | Hash SHA-256 của token |
| `uuid` | public_id (v7), idempotency key, refresh token family |
| `inet` | IP trong audit log |
| `smallint` | Điểm đánh giá, số tháng bảo hành |
| Cột sinh `GENERATED ALWAYS AS (...) STORED` | `inventory_balances.available` |

## 10. Encoding, locale, extension

- UTF-8, locale provider `builtin` `C.UTF-8` (PG17+): so sánh nhị phân ổn định, không phụ thuộc phiên bản glibc/ICU. Sắp xếp tiếng Việt khi hiển thị dùng `ORDER BY name COLLATE "vi-VN-x-icu"` nếu cần (ICU có sẵn trong image).
- Extension: `pg_trgm` (tìm kiếm chứa chuỗi), `unaccent` (bỏ dấu). Cả hai là "trusted", không cần superuser. Hàm bọc `f_search_key()` IMMUTABLE để index được.
- Database test có thêm `pgtap`, `dblink` trong schema `tap` (chỉ nova_test).
