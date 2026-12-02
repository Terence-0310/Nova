> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Bàn giao cho Phase 02 — Backend Foundation (Spring Boot)

Tài liệu này chỉ mô tả **cách tích hợp**. Không có mã Spring Boot trong Phase 01.

## 1. Kết nối

| Mục | Giá trị (dev) |
|---|---|
| PostgreSQL | 18.7 (image `postgres:18.7-trixie` + pgTAP cho dev/test) |
| JDBC URL | `jdbc:postgresql://localhost:55432/nova_dev?currentSchema=nova&ApplicationName=nova-backend` |
| User runtime | `nova_app` (mật khẩu `NOVA_APP_PASSWORD` trong `.env`) |
| User migration | `nova_migrator` (chỉ cho Flyway) |
| Schema | `nova` (search_path của `nova_app` đã đặt sẵn) |
| Driver | `org.postgresql:postgresql` 42.7.x |
| Pool (HikariCP) | `maximumPoolSize` ≤ 20 (role giới hạn 50 kết nối), `connectionTimeout` 5 s |

```properties
spring.datasource.url=jdbc:postgresql://localhost:55432/nova_dev?currentSchema=nova
spring.datasource.username=nova_app
spring.datasource.password=${NOVA_APP_PASSWORD}
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
spring.jpa.properties.hibernate.jdbc.time_zone=UTC
spring.jpa.properties.hibernate.default_schema=nova
spring.flyway.enabled=false   # migration chạy riêng bằng nova_migrator (scripts/migrate-db.ps1)
```

Nếu muốn Flyway chạy cùng app ở môi trường dev, dùng datasource riêng cho Flyway với `nova_migrator` và `locations=filesystem:../database/migrations`. Phiên bản `flyway-core` + `flyway-database-postgresql` phải tương thích PostgreSQL 18; Flyway OSS 13.x đã được kiểm chứng.

## 2. Ranh giới domain → module Modular Monolith

| Module | Bảng sở hữu (chỉ module này ghi) |
|---|---|
| `identity` | users, roles, permissions, role_permissions, user_roles, addresses, refresh_tokens, account_tokens |
| `catalog` | categories, brands, warranty_policies, products, product_variants, product_images |
| `fit` | device_types, device_models, compatibility_standards, device_model_standards, variant_standards, variant_compatibilities, customer_devices |
| `inventory` | warehouses, inventory_balances (chỉ đọc), purchase_receipts(+items), inventory_movements, inventory_reservations |
| `cart` | carts, cart_items, wishlist_items |
| `ordering` | orders, order_items, order_status_transitions (đọc), order_status_history (đọc), order_discounts |
| `promotion` | vouchers |
| `payment` | payments, payment_events, refunds |
| `shipping` | shipping_providers, shipments, shipment_events |
| `picks` | usage_scenarios, collections, collection_items, bundles, bundle_items |
| `care` | support_tickets, support_ticket_messages, warranty_records (đọc + VOID), warranty_claims, return_requests, return_request_items |
| `review` | product_reviews |
| `notification`, `audit` | notifications, audit_logs |

Module khác chỉ đọc hoặc gọi service của module sở hữu. Không JOIN ghi chéo.

## 3. Ánh xạ JPA

| Chủ đề | Khuyến nghị |
|---|---|
| PK | `@Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;` (cột `GENERATED ALWAYS`, **không** set id khi insert) |
| Mã công khai | `order_code`, `payment_code`… có DEFAULT trong DB: `@Column(insertable = false, updatable = false) @Generated(event = EventType.INSERT)` (Hibernate 6.2+) |
| `users.public_id` | `UUID`, `insertable = false, updatable = false`, `@Generated` |
| Money | `long`/`Long` (VND). Không dùng `BigDecimal`/`double`. Có thể bọc value object `Money(long vnd)` |
| Enum | `@Enumerated(EnumType.STRING)`. Tên hằng Java = giá trị CHECK (ví dụ `PENDING_CONFIRMATION`) |
| Thời gian | `Instant`/`OffsetDateTime` cho `timestamptz`; `LocalDate` cho `date`. Hiển thị theo `Asia/Ho_Chi_Minh` ở tầng API |
| JSONB | Hibernate 6: `@JdbcTypeCode(SqlTypes.JSON) Map<String, Object>` hoặc record |
| `bytea` (token hash) | `byte[]` |
| `inet` | `String` + `@ColumnTransformer(write = "?::inet")` |
| Optimistic lock | `@Version Long version;` có ở users, products, product_variants, variant_compatibilities, vouchers, orders, payments, refunds, shipments, bundles, support_tickets, warranty_claims, return_requests, product_reviews |
| Cột do DB quản lý | Đánh dấu `insertable = false, updatable = false`: `inventory_balances.*` (entity chỉ đọc `@Immutable`), `inventory_balances.available`, `orders.payment_status`, `orders.confirmed_at/packing_at/shipped_at/delivered_at/completed_at/cancelled_at`, `vouchers.used_count`, `payments.refunded_amount`, `order_items.return_claimed_quantity`, `support_tickets.first_response_at`, `inventory_movements.on_hand_after`, mọi `created_at/updated_at` |
| Bảng chỉ thêm | `order_status_history`, `inventory_movements`, `shipment_events`, `support_ticket_messages`, `audit_logs`: entity `@Immutable` |
| Quan hệ | `@ManyToOne(fetch = LAZY)` mặc định. Tránh `@OneToMany` hai chiều trên bảng lớn (orders → order_items: dùng query riêng). **Không** dùng `CascadeType.REMOVE` / `orphanRemoval`, vì DB chặn xóa và không có CASCADE |
| N–N có thuộc tính | Map thành entity riêng (`VariantCompatibility`, `BundleItem`, `UserRole`…), không dùng `@ManyToMany` |
| PK kép | `@EmbeddedId` / `@IdClass` cho inventory_balances, bundle_items, collection_items, wishlist_items, user_roles… |
| Column-level privileges | `nova_app` chỉ được UPDATE một số cột (V017). Bật `@DynamicUpdate` cho các entity có cột DB quản lý, hoặc khai báo `updatable = false` đầy đủ. Nếu không, Hibernate sẽ cập nhật cả cột không có quyền và nhận lỗi 42501 |

## 4. Transaction boundaries

| Use case | Một transaction gồm | Ghi chú |
|---|---|---|
| Checkout | orders + order_items + inventory_reservations (theo `variant_id` tăng dần) + order_discounts + payments + xóa cart_items | Xem transaction-design.md §4. Đọc giá từ DB. Không gọi API ngoài bên trong |
| Đổi trạng thái đơn | UPDATE orders (status, version) + shipments nếu cần | Trigger tự ghi lịch sử, giữ/xuất/giải phóng kho, voucher, thanh toán |
| Xử lý webhook thanh toán | INSERT payment_events ON CONFLICT DO NOTHING → nếu mới: UPDATE payments → cập nhật event | Xem `nova_sim.process_payment_webhook` |
| Hoàn tiền | INSERT refunds (PENDING) → gọi cổng (ngoài transaction) → UPDATE status | Idempotency key gửi kèm cổng |
| Đổi trả | INSERT ticket + return_request + items; UPDATE trạng thái; RETURN_RESTOCK; refund | |

Đầu mỗi transaction ghi dữ liệu: `SET LOCAL nova.actor_user_id = '<user id>'` (ví dụ qua `TransactionSynchronization` hoặc aspect). Trigger dùng giá trị này cho lịch sử/hủy/kiểm duyệt.

## 5. Concurrency

- Không cần `SELECT … FOR UPDATE` thủ công cho tồn/voucher/hoàn tiền/trả hàng: trigger đã khóa dòng cha.
- Trạng thái do người thao tác → `@Version` (409 khi lệch).
- Retry `40001`/`40P01`/`55P03` theo transaction-design.md §7 (Spring Retry hoặc vòng lặp quanh service, **không** retry trong cùng transaction).

## 6. Phân trang

- Danh sách sản phẩm/đơn: **keyset pagination** theo `(published_at, id)` / `(placed_at, id)` khớp index. `OFFSET` chỉ dùng cho trang nhỏ (< 1.000 dòng).
- Spring Data: `Slice`/`Window` (ScrollPosition) thay vì `Page` khi không cần tổng số.

## 7. Ánh xạ lỗi (constraint → API)

Mọi quy tắc trong trigger báo `SQLSTATE 23514` với `CONSTRAINT = <tên>`. Backend đọc `PSQLException.getServerErrorMessage().getConstraint()`.

| Constraint | HTTP | Mã lỗi API đề xuất |
|---|---|---|
| `inventory_balances_reserved_le_on_hand_ck` | 409 | `OUT_OF_STOCK` |
| `orders_idempotency_uk` | 200 | Trả đơn đã có (không phải lỗi) |
| `orders_status_transition`, `*_status_transition` | 409 | `INVALID_STATUS_TRANSITION` |
| `orders_totals_match_lines` | 500 | Lỗi lập trình backend (tính tổng sai) |
| `orders_immutable_snapshot`, `order_items_immutable` | 409 | `ORDER_LOCKED` |
| `orders_address_locked` | 409 | `ADDRESS_LOCKED` |
| `orders_shipping_requires_shipment`, `orders_delivered_requires_shipment` | 409 | `SHIPMENT_REQUIRED` |
| `orders_completed_requires_payment` | 409 | `PAYMENT_REQUIRED` |
| `orders_cancel_in_transit` | 409 | `CANNOT_CANCEL_IN_TRANSIT` |
| `vouchers_used_count_ck` | 409 | `VOUCHER_EXHAUSTED` |
| `order_discounts_per_user_limit` | 409 | `VOUCHER_ALREADY_USED` |
| `order_discounts_voucher_active`, `order_discounts_min_order`, `order_discounts_voucher_target` | 422 | `VOUCHER_NOT_APPLICABLE` |
| `order_discounts_amount_le_allowed` | 500 | Lỗi tính giảm giá ở backend |
| `payments_one_succeeded_per_order_uk`, `payments_provider_reference_uk` | 200/409 | Giao dịch đã ghi nhận (idempotent) |
| `payments_amount_equals_order_total` | 422 | `PAYMENT_AMOUNT_MISMATCH` |
| `payments_refunded_ck`, `refunds_payment_succeeded`, `payments_refund_only_succeeded_ck` | 422 | `REFUND_EXCEEDS_PAID` / `NOT_REFUNDABLE` |
| `order_items_return_claimed_ck` | 422 | `RETURN_QUANTITY_EXCEEDED` |
| `return_requests_order_delivered` | 422 | `ORDER_NOT_DELIVERED` |
| `warranty_claims_within_period` | 422 | `WARRANTY_EXPIRED` |
| `support_tickets_order_owner` | 403 | `FORBIDDEN` |
| `product_reviews_verified_purchase` | 403 | `NOT_A_VERIFIED_BUYER` |
| `product_reviews_order_item_uk` | 409 | `ALREADY_REVIEWED` |
| `users_email_uk` | 409 | `EMAIL_TAKEN` |
| `*_fk` (23503) | 422 | `REFERENCE_NOT_FOUND` |
| `42501` (permission denied) | 500 | Lỗi cấu hình quyền/mapping (thiếu `updatable=false`) |

## 8. Mô hình dữ liệu xác thực

- Đăng ký: INSERT users (`PENDING_VERIFICATION`, email lowercase, BCrypt cost ≥ 10) + user_roles CUSTOMER + account_tokens (EMAIL_VERIFICATION, SHA-256 của token ngẫu nhiên ≥ 128 bit, hạn ≤ 7 ngày).
- Đăng nhập: kiểm tra `status = ACTIVE`, `locked_until`, tăng `failed_login_attempts` khi sai. Thành công → `last_login_at`, cấp access JWT ngắn hạn (subject = `public_id`, **không** dùng id) + refresh token (lưu hash, `family_id`).
- Refresh: xoay vòng. Token cũ `revoked_at` + `ROTATED`. Dùng lại token đã xoay → thu hồi cả family (`REUSE_DETECTED`).
- Quyền: `roles.code` → `ROLE_<code>`, `permissions.code` → authority chi tiết cho STAFF.

## 9. Quy trình migration cho backend developer

1. `.\scripts\start-db.ps1`
2. Thêm `V019__....sql` (migration-guide.md §3)
3. `.\scripts\test-db.ps1`
4. `.\scripts\migrate-db.ps1`
5. Cập nhật entity
6. Chạy app với `ddl-auto=validate`: Hibernate báo ngay nếu entity lệch schema

## 10. Công cụ hỗ trợ có sẵn

- `database/queries/business_queries.sql`: SQL tham chiếu cho repository/báo cáo (Q01–Q16, định nghĩa doanh thu).
- `database/queries/consistency_checks.sql`: chạy định kỳ (job) để phát hiện dữ liệu lệch.
- `database/tests/support/nova_sim.sql`: luồng SQL mẫu của checkout/vòng đời đơn/webhook, đã chạy qua mọi trigger.
