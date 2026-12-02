# Backend Handoff — Spring Boot (Phase 02)

> Đối tượng: backend developer xây Phase 02 trên database v3.0 (Flyway V001–V032). Database đã thực thi phần lớn bất biến; backend **không được** viết lại hoặc bỏ qua chúng, mà phải ánh xạ lỗi của database thành phản hồi API. Backend chưa tồn tại — không có gì trong tài liệu này đã được kiểm thử ở tầng API.

## 1. Cấu hình

- `spring.jpa.hibernate.ddl-auto=validate`; Flyway là nguồn schema duy nhất (`spring.flyway.enabled=false` ở runtime production; migration chạy như bước deploy bằng `nova_migrator`).
- Datasource runtime: user `nova_app`, `currentSchema=nova`, timezone UTC; Hikari pool 10–20. Báo cáo: `nova_readonly` (datasource riêng).
- Tiền: `Long` (VND). Thời gian: `OffsetDateTime`/`Instant`. Không dùng `BigDecimal`/`double` cho tiền.

## 2. Module (bounded context)

| Module | Bảng | Ghi chú |
|---|---|---|
| identity | users, roles, permissions, user_roles, addresses, refresh_tokens, account_tokens | Spring Security, JWT |
| seller | sellers, seller_verifications, stores, store_members | Onboarding, membership |
| catalog | categories, brands, products, product_variants, product_images, warranty_policies | Master catalog (Nova quản lý) |
| listing | product_listings, listing_variants, product_moderations | Seller Center + moderation |
| fit | device_*, compatibility_standards, variant_standards, variant_compatibilities, customer_devices | Nova Fit |
| inventory | warehouses, inventories, inventory_movements, inventory_reservations, purchase_receipts(_items) | Chỉ ghi movements/reservations |
| cart | carts, cart_items, wishlist_items | |
| order | orders, seller_orders, order_items, order_address_snapshots, order_status_history, order_status_transitions | |
| payment | payments, payment_allocations, payment_events, refunds | |
| finance | commission_rules, commission_records, seller_ledger_entries, settlements, settlement_items, payouts | Chủ yếu đọc + thao tác nền tảng |
| shipping | shipping_providers, shipments, shipment_events | |
| care | support_tickets, support_ticket_messages, return_requests(_items), warranty_records, warranty_claims, product_reviews | |
| picks / system | usage_scenarios, collections, bundles, bundle_items, notifications, audit_logs | |

## 3. JPA entity mapping

- `@Id @GeneratedValue(strategy = IDENTITY)` cho `bigint` identity; `@Version` cho cột `version`.
- Cột do database tính (`inventories.available` generated, `orders.status`, `payment_status`, tổng tiền, bộ đếm, snapshot dòng đơn, `commission_records.*`) map `@Column(insertable = false, updatable = false)` hoặc `@Generated`; đọc lại sau flush (`@DynamicUpdate` + refresh) khi cần.
- `order_items`: backend chỉ gửi `seller_order_id`, `listing_variant_id`, `quantity`; giá, SKU, tên, snapshot bảo hành do trigger điền. Nếu backend gửi giá khác giá hiện tại → `order_items_price_changed` (giá trong giỏ đã cũ).
- Bảng append-only (`seller_ledger_entries`, `inventory_movements`, `product_moderations`, `order_status_history`, `audit_logs`): entity `@Immutable`.
- Enum: `@Enumerated(EnumType.STRING)` khớp CHECK.

## 4. Aggregate roots và repository scoping

| Aggregate root | Thành phần |
|---|---|
| Store | store_members, warehouses |
| ProductListing | listing_variants |
| Order (đơn cha) | order_address_snapshots, payments (đọc) |
| SellerOrder | order_items, shipments, history |
| Settlement | settlement_items, payouts |

Mọi repository của Seller Center nhận `storeId` từ context đã xác thực (không từ body request) và lọc `WHERE store_id = :storeId`. Không có endpoint seller nào truy vấn theo `id` mà không kèm `store_id`.

## 5. Store membership authorization

1. Spring Security xác thực user → `currentUserId`.
2. Seller Center: kiểm tra `store_members` (status ACTIVE, cờ quyền tương ứng) — hoặc gọi `nova.store_member_can(:user, :store, 'ORDERS')`.
3. **Mỗi transaction do người dùng khởi tạo phải chạy `SET LOCAL nova.actor_user_id = :currentUserId`** (ví dụ `TransactionSynchronization`/AOP quanh `@Transactional`). Thiếu actor → database coi là tác vụ hệ thống và bỏ qua kiểm tra quyền shop: đây là lỗi bảo mật nghiêm trọng nếu xảy ra với request người dùng.
4. Database là lưới an toàn: lỗi `42501` với constraint `store_access_denied` / `platform_role_required` → HTTP 403.

## 6. Composite foreign key mapping

FK kép (`(listing_id, store_id, product_id)`, `(seller_order_id, store_id)`, `(payment_allocation_id, seller_order_id)`…) map bằng `@ManyToOne` trên cột id + cột `store_id` thường (`@Column`) với `@JoinColumns` read-only, hoặc đơn giản: giữ id dạng `Long` và để database kiểm tra. Khuyến nghị: không dùng `@EmbeddedId` cho các bảng này (PK vẫn là `id` đơn).

## 7. Transaction boundaries

Xem `transaction-design.md` §1. Một use case = một `@Transactional`; không gọi HTTP ra ngoài khi giữ khóa.

## 8. Inventory locking

Không UPDATE `inventories`. Giữ hàng = INSERT `inventory_reservations` (trigger khóa dòng tồn). **Sắp xếp dòng theo `listing_variant_id` tăng dần** trước khi INSERT. Điều chỉnh kho = INSERT `inventory_movements` với `operation_key` duy nhất (ví dụ `ADJ:<uuid>`); gửi lại cùng key → lỗi unique → coi như đã xử lý.

## 9. Checkout idempotency

- Client gửi header `Idempotency-Key` (UUID). Backend tính `checkout_request_hash` (SHA-256 nội dung chuẩn hóa).
- Gọi `nova.find_checkout(user, key, hash)` trước: trả `order_id` nếu đã có; lỗi `orders_idempotency_conflict` nếu cùng key khác nội dung → HTTP 409.
- Race giữa hai request: request thứ hai chờ khóa unique rồi nhận unique violation → đọc lại bằng `find_checkout` → trả đơn cũ (TC-CON-004…006).

## 10. Payment allocation

Tạo một `payments` cho đơn cha và một `payment_allocations` cho mỗi đơn con (amount = tổng đơn con) trong transaction checkout. COD: allocation tự COLLECTED khi đơn con giao thành công. Online: webhook → `payment_events` (inbox, unique) → payment SUCCEEDED → allocations COLLECTED.

## 11. Commission calculation và seller ledger

Backend **không tính** hoa hồng hay ghi ledger: trigger chọn quy tắc, snapshot và ghi bút toán. Backend chỉ quản lý `commission_rules` (nền tảng) và đọc `store_finance_summary(store)` / ledger cho Seller Center. Điều chỉnh thủ công: `nova.post_ledger_adjustment(store, amount, description, event_key)` — chỉ nhân sự nền tảng.

## 12. REST resource design (gợi ý)

| Resource | Ghi chú |
|---|---|
| `GET /products`, `/products/{slug}/offers` | Từ `v_public_listing_variants` |
| `POST /checkout` (Idempotency-Key) | Trả đơn cha + danh sách đơn con |
| `GET /orders/{orderCode}` | Đơn cha + đơn con theo shop |
| `POST /orders/{orderCode}/seller-orders/{code}/cancel` | Khách hủy đơn con còn chờ |
| `/seller/stores/{storeCode}/listings`, `/inventory`, `/orders`, `/finance`, `/members` | Seller Center, scope theo store + cờ quyền |
| `/admin/sellers`, `/admin/listings/moderation`, `/admin/commission-rules`, `/admin/settlements`, `/admin/payouts` | Nền tảng |

Dùng mã nghiệp vụ (`order_code`, `seller_order_code`, `store_code`, `public_id`) trên URL, không dùng `id`.

## 13. Settlement

Job (actor nền tảng hoặc system) tạo kỳ DRAFT cho shop, thêm bút toán có `available_at ≤ period_end` chưa thuộc kỳ nào, duyệt (chỉ khi tổng > 0), tạo payout mô phỏng. Không có tích hợp ngân hàng.

## 14. Refund handling

Refund luôn gắn `payment_allocation_id` + `seller_order_id`; tách `merchandise_amount` (phần hàng, dùng để đảo hoa hồng) khỏi phần phí giao. Vượt số đã thu → lỗi CHECK → HTTP 422. Dùng `idempotency_key` cho mỗi yêu cầu hoàn.

## 15. Constraint-to-error mapping

Lấy `ConstraintViolationException.getConstraintName()` (Hibernate) hoặc `PSQLException.getServerErrorMessage().getConstraint()`.

| SQLSTATE | Constraint (ví dụ) | HTTP | Mã lỗi API gợi ý |
|---|---|---|---|
| 42501 | `store_access_denied`, `platform_role_required`, `support_tickets_actor_allowed`, `support_ticket_messages_author_allowed` | 403 | `FORBIDDEN` |
| 23505 | `orders_idempotency_conflict` | 409 | `IDEMPOTENCY_CONFLICT` |
| 23505 | `listing_variants_store_sku_uk`, `product_listings_store_product_uk`, `store_members_store_user_uk`, `users_email_uk` | 409 | `DUPLICATE` |
| 23514 | `inventories_reserved_le_on_hand_ck` | 409 | `OUT_OF_STOCK` |
| 23514 | `order_items_listing_not_sellable`, `seller_orders_store_active` | 409 | `NOT_SELLABLE` |
| 23514 | `order_items_price_changed` | 409 | `PRICE_CHANGED` (client tải lại giỏ) |
| 23514 | `*_status_transition`, `seller_orders_cancel_in_transit`, `seller_orders_*_requires_*` | 409 | `INVALID_STATE` |
| 23514 | `*_immutable`, `*_append_only` | 409 | `IMMUTABLE` |
| 23514 | `payment_allocations_refunded_ck`, `payment_allocations_refund_only_collected_ck`, `refunds_payment_succeeded` | 422 | `REFUND_EXCEEDS_COLLECTED` |
| 23514 | `product_listings_reason_required`, `*_required` | 422 | `VALIDATION` |
| 23P01 | `commission_rules_no_overlap_ck`, `settlements_no_overlap_ck` | 409 | `PERIOD_OVERLAP` |
| 40P01 / 40001 | — | retry (tối đa 3) rồi 503 | `RETRY_LATER` |

Danh sách đầy đủ constraint: `data-dictionary.md` (khai báo) và các `CONSTRAINT = '…'` trong V026/V031 (trigger).

## 16. Pagination

Keyset pagination theo index sẵn có: lịch sử đơn `(user_id, placed_at DESC, id)`, hàng đợi shop `(store_id, status, placed_at)`, ledger `(store_id, available_at)`. Tránh `OFFSET` lớn trên `seller_orders`, `seller_ledger_entries`.

## 17. Audit logging

Ghi `audit_logs` (action, entity_type, entity_id, store_id, changes) cho thao tác nhạy cảm: đổi giá, điều chỉnh kho, duyệt/từ chối, đổi quy tắc hoa hồng, đối soát, chi trả, thay đổi thành viên shop. Không ghi mật khẩu/token/OTP (CHECK chặn). Bảng append-only.

## 18. Việc database chưa làm (backend/vận hành phải làm)

Phí giao theo shop (backend tính và gửi), thời hạn đổi trả, giới hạn tần suất, thông báo, gửi email, upload ảnh/giấy tờ (lưu ở kho bảo mật, DB chỉ giữ tham chiếu), tích hợp cổng thanh toán/vận chuyển, lịch job đối soát.
