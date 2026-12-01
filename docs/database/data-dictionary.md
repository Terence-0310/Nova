# Data Dictionary — Nova (schema `nova`)

> **Sinh tự động** từ catalog PostgreSQL bởi `database/scripts/generate_docs.py`. Không chỉnh tay: sửa `COMMENT ON` trong migration rồi chạy lại `scripts/generate-docs.ps1`.
> Nguồn: database `nova_dev`. 56 bảng, 555 cột. Giá trị ví dụ lấy từ dữ liệu demo (người thật không tồn tại; dữ liệu nhạy cảm đã che).

Quy ước chung: tiền là `bigint` VND (đồng, không có phần lẻ); thời điểm là `timestamptz` (lưu UTC, hiển thị Asia/Ho_Chi_Minh); PK = khóa chính, FK = khóa ngoại, UK = duy nhất, CK = có CHECK liên quan, IX = nằm trong index.

## Mục lục

- **A. Identity & Access**: [roles](#roles), [permissions](#permissions), [role_permissions](#role_permissions), [users](#users), [user_roles](#user_roles), [addresses](#addresses), [refresh_tokens](#refresh_tokens), [account_tokens](#account_tokens)
- **B. Product Catalog**: [categories](#categories), [brands](#brands), [warranty_policies](#warranty_policies), [products](#products), [product_variants](#product_variants), [product_images](#product_images)
- **C. Nova Fit (Compatibility)**: [device_types](#device_types), [device_models](#device_models), [compatibility_standards](#compatibility_standards), [device_model_standards](#device_model_standards), [variant_standards](#variant_standards), [variant_compatibilities](#variant_compatibilities), [customer_devices](#customer_devices)
- **D. Inventory**: [warehouses](#warehouses), [inventory_balances](#inventory_balances), [purchase_receipts](#purchase_receipts), [purchase_receipt_items](#purchase_receipt_items), [inventory_movements](#inventory_movements), [inventory_reservations](#inventory_reservations)
- **E. Cart & Wishlist**: [carts](#carts), [cart_items](#cart_items), [wishlist_items](#wishlist_items)
- **F. Orders & Checkout**: [orders](#orders), [order_items](#order_items), [order_status_transitions](#order_status_transitions), [order_status_history](#order_status_history), [order_discounts](#order_discounts)
- **G. Payment & Refund**: [payments](#payments), [payment_events](#payment_events), [refunds](#refunds)
- **H. Shipping**: [shipping_providers](#shipping_providers), [shipments](#shipments), [shipment_events](#shipment_events)
- **I. Promotion**: [vouchers](#vouchers)
- **J. Nova Picks**: [usage_scenarios](#usage_scenarios), [collections](#collections), [collection_items](#collection_items), [bundles](#bundles), [bundle_items](#bundle_items)
- **K. Nova Care**: [support_tickets](#support_tickets), [support_ticket_messages](#support_ticket_messages), [warranty_records](#warranty_records), [warranty_claims](#warranty_claims), [return_requests](#return_requests), [return_request_items](#return_request_items)
- **L. Reviews**: [product_reviews](#product_reviews)
- **M. Notifications & Audit**: [notifications](#notifications), [audit_logs](#audit_logs)

## A. Identity & Access

### roles

**Mục đích & vòng đời dữ liệu:** Business roles of the application (CUSTOMER, STAFF, ADMIN). Reference data; never hard-deleted while assigned.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Stable code used by the backend (Spring Security authority ROLE_<code>). | CUSTOMER |
| `name` | character varying(100) | NO |  |  | Tên hiển thị. | Khách hàng |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Mua hàng, quản lý đơn, giỏ, địa chỉ, thiết bị, yêu cầu hậu m… |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:13.405099+00:00 |

**Ràng buộc:**

- `roles_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z][A-Z_]*$'::text))`
- `roles_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `roles_code_uk` (UNIQUE): `UNIQUE (code)`

### permissions

**Mục đích & vòng đời dữ liệu:** Fine-grained permissions (e.g. order.update_status) so STAFF can be granted only what they handle.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(64) | NO |  | UK CK IX | Format <resource>.<action>, e.g. inventory.adjust. | catalog.manage |
| `description` | text | NO |  |  | Mô tả cho người dùng/nhân viên. | Tạo/sửa danh mục, thương hiệu, sản phẩm, SKU, giá |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:13.405099+00:00 |

**Ràng buộc:**

- `permissions_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[a-z]+(\.[a-z_]+)+$'::text))`
- `permissions_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `permissions_code_uk` (UNIQUE): `UNIQUE (code)`

### role_permissions

**Mục đích & vòng đời dữ liệu:** N–N: which permissions each business role has.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `role_id` | bigint | NO |  | PK FK→roles UK IX | Tham chiếu roles. | 2 |
| `permission_id` | bigint | NO |  | PK FK→permissions UK IX | Tham chiếu permissions. | 2 |

**Ràng buộc:**

- `role_permissions_permission_fk` (FOREIGN KEY): `FOREIGN KEY (permission_id) REFERENCES nova.permissions(id)`
- `role_permissions_role_fk` (FOREIGN KEY): `FOREIGN KEY (role_id) REFERENCES nova.roles(id)`
- `role_permissions_pk` (PRIMARY KEY): `PRIMARY KEY (role_id, permission_id)`

**Index bổ sung:**

- `role_permissions_permission_idx`: `INDEX role_permissions_permission_idx USING btree (permission_id)`

### users

**Mục đích & vòng đời dữ liệu:** Accounts of customers, staff and admins (one table; role decides). Lifecycle: PENDING_VERIFICATION → ACTIVE ↔ LOCKED/DISABLED → DELETED (soft delete + PII anonymisation, row kept for order history).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `public_id` | uuid | NO | uuidv7() | UK IX | UUIDv7 identifier safe to expose in APIs/JWT subject; the bigint id stays internal. | 01a23332-7411-7d70-98d1-4422bf08bebf |
| `email` | character varying(254) | NO |  | UK CK IX | Login identifier, stored lower-case (normalised by backend). | admin@nova.example.com |
| `phone` | character varying(15) | YES |  | UK CK IX | Vietnamese/international phone, digits with optional leading +. | 0900000001 |
| `password_hash` | character varying(255) | NO |  | CK | BCrypt or Argon2id hash. Plaintext passwords are never stored (CHECK on hash prefix). | $2a$10$… (bcrypt, đã che) |
| `full_name` | character varying(120) | NO |  |  |  | Quản trị Nova |
| `date_of_birth` | date | YES |  | CK |  | 2005-03-14 |
| `status` | character varying(24) | NO | 'PENDING_VERIFICATION'::character varying | CK | PENDING_VERIFICATION \| ACTIVE \| LOCKED \| DISABLED \| DELETED. | ACTIVE |
| `email_verified_at` | timestamp with time zone | YES |  |  |  | 2026-08-01T01:00:00+00:00 |
| `failed_login_attempts` | smallint | NO | 0 | CK |  | 0 |
| `locked_until` | timestamp with time zone | YES |  |  | Temporary lock after too many failed logins (brute-force protection). | 2026-12-30T17:00:00+00:00 |
| `last_login_at` | timestamp with time zone | YES |  |  |  |  |
| `marketing_opt_in` | boolean | NO | false |  |  | false |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-01T01:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `deleted_at` | timestamp with time zone | YES |  | CK | Set when the account is deleted; PII is then anonymised by the backend. |  |
| `version` | bigint | NO | 0 |  | Optimistic-locking version (JPA @Version). | 0 |

**Ràng buộc:**

- `users_deleted_consistency_ck` (CHECK): `CHECK ((((status)::text = 'DELETED'::text) = (deleted_at IS NOT NULL)))`
- `users_dob_ck` (CHECK): `CHECK (((date_of_birth IS NULL) OR ((date_of_birth >= '1900-01-01'::date) AND (date_of_birth <= '2100-01-01'::date))))`
- `users_email_format_ck` (CHECK): `CHECK (((email)::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text))`
- `users_email_lowercase_ck` (CHECK): `CHECK (((email)::text = lower((email)::text)))`
- `users_failed_login_ck` (CHECK): `CHECK (((failed_login_attempts >= 0) AND (failed_login_attempts <= 100)))`
- `users_password_hash_ck` (CHECK): `CHECK (((password_hash)::text ~ '^\$(2[aby]\|argon2id)\$'::text))`
- `users_phone_format_ck` (CHECK): `CHECK (((phone IS NULL) OR ((phone)::text ~ '^\+?[0-9]{9,14}$'::text)))`
- `users_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING_VERIFICATION'::character varying, 'ACTIVE'::character varying, 'LOCKED'::character varying, 'DISABLED'::character varying, 'DELETED'::character varying])::text[])))`
- `users_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `users_email_uk` (UNIQUE): `UNIQUE (email)`
- `users_public_id_uk` (UNIQUE): `UNIQUE (public_id)`

**Index bổ sung:**

- `users_phone_uk`: `UNIQUE INDEX users_phone_uk USING btree (phone) WHERE ((phone IS NOT NULL) AND (deleted_at IS NULL))`

**Trigger:** `users_set_updated_at`

### user_roles

**Mục đích & vòng đời dữ liệu:** N–N: business roles assigned to each user.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `user_id` | bigint | NO |  | PK FK→users UK IX | Tham chiếu users. | 1 |
| `role_id` | bigint | NO |  | PK FK→roles UK IX | Tham chiếu roles. | 3 |
| `granted_at` | timestamp with time zone | NO | now() |  |  | 2026-12-01T20:01:14.237993+00:00 |
| `granted_by` | bigint | YES |  | FK→users | Tham chiếu users. |  |

**Ràng buộc:**

- `user_roles_granted_by_fk` (FOREIGN KEY): `FOREIGN KEY (granted_by) REFERENCES nova.users(id)`
- `user_roles_role_fk` (FOREIGN KEY): `FOREIGN KEY (role_id) REFERENCES nova.roles(id)`
- `user_roles_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `user_roles_pk` (PRIMARY KEY): `PRIMARY KEY (user_id, role_id)`

**Index bổ sung:**

- `user_roles_role_idx`: `INDEX user_roles_role_idx USING btree (role_id)`

### addresses

**Mục đích & vòng đời dữ liệu:** Customer address book. Soft-deleted (deleted_at) so the UI hides it; orders keep their own snapshot, so editing/deleting never changes past orders.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `user_id` | bigint | NO |  | UK FK→users IX | Tham chiếu users. | 5 |
| `label` | character varying(40) | YES |  |  | Nhãn do người dùng đặt. | Nhà |
| `recipient_name` | character varying(120) | NO |  |  |  | Nguyễn Hoài An |
| `recipient_phone` | character varying(15) | NO |  | CK |  | 0912000001 |
| `province` | character varying(80) | NO |  |  | Province/city (cấp tỉnh), e.g. Thành phố Hồ Chí Minh. | Thành phố Hồ Chí Minh |
| `ward` | character varying(80) | NO |  |  | Ward/commune (cấp xã/phường). No district level after the 2025 reform. | Phường Phú Nhuận |
| `address_line` | character varying(255) | NO |  |  |  | 45 Đường Số 6 (địa chỉ minh họa) |
| `is_default` | boolean | NO | false | CK | At most one active default address per user (partial unique index). | true |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-20T12:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `deleted_at` | timestamp with time zone | YES |  | CK | Thời điểm xóa mềm (NULL = đang dùng). | 2026-10-01T03:00:00+00:00 |

**Ràng buộc:**

- `addresses_default_not_deleted_ck` (CHECK): `CHECK ((NOT (is_default AND (deleted_at IS NOT NULL))))`
- `addresses_phone_format_ck` (CHECK): `CHECK (((recipient_phone)::text ~ '^\+?[0-9]{9,14}$'::text))`
- `addresses_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `addresses_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `addresses_one_default_per_user_uk`: `UNIQUE INDEX addresses_one_default_per_user_uk USING btree (user_id) WHERE (is_default AND (deleted_at IS NULL))`
- `addresses_user_idx`: `INDEX addresses_user_idx USING btree (user_id) WHERE (deleted_at IS NULL)`

**Trigger:** `addresses_set_updated_at`

### refresh_tokens

**Mục đích & vòng đời dữ liệu:** Login sessions (refresh-token rotation). Stores SHA-256 hash only. Expired/revoked rows may be purged after 30 days.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. |  |
| `user_id` | bigint | NO |  | IX FK→users | Tham chiếu users. |  |
| `token_hash` | bytea | NO |  | UK CK IX | SHA-256 (32 bytes) of the opaque refresh token. Raw token never stored. | \x… (SHA-256 32 byte, đã che) |
| `family_id` | uuid | NO |  | IX | Rotation family: reuse of a rotated token revokes the whole family. |  |
| `device_label` | character varying(120) | YES |  |  |  |  |
| `issued_at` | timestamp with time zone | NO | now() | CK |  |  |
| `expires_at` | timestamp with time zone | NO |  | CK |  |  |
| `last_used_at` | timestamp with time zone | YES |  |  |  |  |
| `revoked_at` | timestamp with time zone | YES |  | CK |  |  |
| `revoke_reason` | character varying(32) | YES |  | CK |  |  |

**Ràng buộc:**

- `refresh_tokens_expiry_ck` (CHECK): `CHECK ((expires_at > issued_at))`
- `refresh_tokens_hash_len_ck` (CHECK): `CHECK ((octet_length(token_hash) = 32))`
- `refresh_tokens_revoke_ck` (CHECK): `CHECK (((revoked_at IS NULL) = (revoke_reason IS NULL)))`
- `refresh_tokens_revoke_reason_ck` (CHECK): `CHECK (((revoke_reason IS NULL) OR ((revoke_reason)::text = ANY ((ARRAY['LOGOUT'::character varying, 'ROTATED'::character varying, 'REUSE_DETECTED'::character varying, 'PASSWORD_CHANGED'::character varying, 'ADMIN'::character varying])::text[]))))`
- `refresh_tokens_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `refresh_tokens_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `refresh_tokens_hash_uk` (UNIQUE): `UNIQUE (token_hash)`

**Index bổ sung:**

- `refresh_tokens_family_idx`: `INDEX refresh_tokens_family_idx USING btree (family_id)`
- `refresh_tokens_user_active_idx`: `INDEX refresh_tokens_user_active_idx USING btree (user_id) WHERE (revoked_at IS NULL)`

### account_tokens

**Mục đích & vòng đời dữ liệu:** Single-use tokens/OTP for email verification and password reset. Hash only; consumed_at makes them single-use. Purge after expiry.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. |  |
| `user_id` | bigint | NO |  | IX FK→users | Tham chiếu users. |  |
| `purpose` | character varying(24) | NO |  | CK IX |  |  |
| `token_hash` | bytea | NO |  | UK CK IX | SHA-256 of the token/OTP sent by email. Never store the usable value. | \x… (SHA-256 32 byte, đã che) |
| `created_at` | timestamp with time zone | NO | now() | CK | Thời điểm tạo bản ghi (UTC, timestamptz). |  |
| `expires_at` | timestamp with time zone | NO |  | CK |  |  |
| `consumed_at` | timestamp with time zone | YES |  | CK |  |  |

**Ràng buộc:**

- `account_tokens_consumed_ck` (CHECK): `CHECK (((consumed_at IS NULL) OR (consumed_at >= created_at)))`
- `account_tokens_expiry_ck` (CHECK): `CHECK (((expires_at > created_at) AND (expires_at <= (created_at + '7 days'::interval))))`
- `account_tokens_hash_len_ck` (CHECK): `CHECK ((octet_length(token_hash) = 32))`
- `account_tokens_purpose_ck` (CHECK): `CHECK (((purpose)::text = ANY ((ARRAY['EMAIL_VERIFICATION'::character varying, 'PASSWORD_RESET'::character varying])::text[])))`
- `account_tokens_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `account_tokens_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `account_tokens_hash_uk` (UNIQUE): `UNIQUE (token_hash)`

**Index bổ sung:**

- `account_tokens_user_purpose_idx`: `INDEX account_tokens_user_purpose_idx USING btree (user_id, purpose) WHERE (consumed_at IS NULL)`

## B. Product Catalog

### categories

**Mục đích & vòng đời dữ liệu:** Hierarchical product categories (adjacency list via parent_id). Deactivated (INACTIVE), not deleted, once products reference them.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK CK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `parent_id` | bigint | YES |  | CK FK→categories IX | Tham chiếu categories. | 1 |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | Phụ kiện công nghệ |
| `slug` | character varying(140) | NO |  | UK CK IX | URL-friendly unique key, e.g. phu-kien-laptop. | phu-kien-cong-nghe |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Cáp, sạc, hub và phụ kiện cho thiết bị |
| `sort_order` | integer | NO | 0 |  | Thứ tự hiển thị (nhỏ trước). | 1 |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `categories_not_own_parent_ck` (CHECK): `CHECK (((parent_id IS NULL) OR (parent_id <> id)))`
- `categories_slug_format_ck` (CHECK): `CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `categories_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `categories_parent_fk` (FOREIGN KEY): `FOREIGN KEY (parent_id) REFERENCES nova.categories(id)`
- `categories_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `categories_slug_uk` (UNIQUE): `UNIQUE (slug)`

**Index bổ sung:**

- `categories_parent_idx`: `INDEX categories_parent_idx USING btree (parent_id)`
- `categories_sibling_name_uk`: `UNIQUE INDEX categories_sibling_name_uk USING btree (COALESCE(parent_id, (0)::bigint), lower((name)::text))`

**Trigger:** `categories_no_cycle`, `categories_set_updated_at`

### brands

**Mục đích & vòng đời dữ liệu:** Manufacturer brands of products sold by Nova and of customer devices (Nova Fit). Deactivated, not deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `name` | character varying(80) | NO |  |  | Tên hiển thị. | Nova Basics |
| `slug` | character varying(100) | NO |  | UK CK IX | Khóa URL duy nhất (chữ thường, gạch nối). | nova-basics |
| `country` | character varying(60) | YES |  |  |  | Việt Nam |
| `website_url` | character varying(255) | YES |  |  |  | https://www.apple.com |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `brands_slug_format_ck` (CHECK): `CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `brands_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `brands_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `brands_slug_uk` (UNIQUE): `UNIQUE (slug)`

**Index bổ sung:**

- `brands_name_uk`: `UNIQUE INDEX brands_name_uk USING btree (lower((name)::text))`

**Trigger:** `brands_set_updated_at`

### warranty_policies

**Mục đích & vòng đời dữ liệu:** Warranty policy master data (who warrants, how long, conditions). Snapshotted into order_items at checkout.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(40) | NO |  | UK IX | Mã nghiệp vụ duy nhất, ổn định. | NOVA-6M |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | Nova đổi mới 6 tháng |
| `provider` | character varying(16) | NO |  | CK |  | NOVA |
| `duration_months` | smallint | NO |  | CK | 0 = no warranty (only the legal return window applies). | 6 |
| `terms` | text | NO |  |  |  | Đổi sản phẩm mới cùng loại nếu lỗi do nhà sản xuất trong 6 t… |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `warranty_policies_duration_ck` (CHECK): `CHECK (((duration_months >= 0) AND (duration_months <= 60)))`
- `warranty_policies_provider_ck` (CHECK): `CHECK (((provider)::text = ANY ((ARRAY['NOVA'::character varying, 'MANUFACTURER'::character varying, 'DISTRIBUTOR'::character varying])::text[])))`
- `warranty_policies_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `warranty_policies_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `warranty_policies_code_uk` (UNIQUE): `UNIQUE (code)`

**Trigger:** `warranty_policies_set_updated_at`

### products

**Mục đích & vòng đời dữ liệu:** Sellable product (what customers browse). Never hard-deleted once sold: DRAFT → ACTIVE ↔ INACTIVE → ARCHIVED.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `category_id` | bigint | NO |  | IX FK→categories | Tham chiếu categories. | 9 |
| `brand_id` | bigint | NO |  | IX FK→brands | Tham chiếu brands. | 4 |
| `warranty_policy_id` | bigint | YES |  | IX FK→warranty_policies | Default warranty policy for all variants of this product (NULL = no warranty). | 3 |
| `name` | character varying(200) | NO |  |  | Tên hiển thị. | Hub USB-C ra 4 cổng USB-A 3.0 |
| `slug` | character varying(220) | NO |  | UK CK IX | Khóa URL duy nhất (chữ thường, gạch nối). | hub-usb-c-4-usb-a |
| `short_description` | character varying(500) | YES |  |  |  | Mở rộng 4 cổng USB-A cho laptop mỏng |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Mở rộng 4 cổng USB-A cho laptop mỏng. Thông tin minh họa cho… |
| `specifications` | jsonb | NO | '{}'::jsonb | CK | Flexible technical specs that differ per product type (JSON object), e.g. {"chuan_ket_noi":"USB-C","cong_suat_w":65}. Not used for joins/pricing/stock. | {"cong": ["USB-A 3.0 x4"], "toc_do": "5Gbps"} |
| `status` | character varying(16) | NO | 'DRAFT'::character varying | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `published_at` | timestamp with time zone | YES |  | CK IX |  | 2026-08-24T20:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-22T20:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `products_published_ck` (CHECK): `CHECK ((((status)::text <> 'ACTIVE'::text) OR (published_at IS NOT NULL)))`
- `products_slug_format_ck` (CHECK): `CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `products_specifications_object_ck` (CHECK): `CHECK ((jsonb_typeof(specifications) = 'object'::text))`
- `products_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'ACTIVE'::character varying, 'INACTIVE'::character varying, 'ARCHIVED'::character varying])::text[])))`
- `products_brand_fk` (FOREIGN KEY): `FOREIGN KEY (brand_id) REFERENCES nova.brands(id)`
- `products_category_fk` (FOREIGN KEY): `FOREIGN KEY (category_id) REFERENCES nova.categories(id)`
- `products_warranty_policy_fk` (FOREIGN KEY): `FOREIGN KEY (warranty_policy_id) REFERENCES nova.warranty_policies(id)`
- `products_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `products_slug_uk` (UNIQUE): `UNIQUE (slug)`

**Index bổ sung:**

- `products_active_category_idx`: `INDEX products_active_category_idx USING btree (category_id, published_at DESC) WHERE ((status)::text = 'ACTIVE'::text)`
- `products_active_published_idx`: `INDEX products_active_published_idx USING btree (published_at DESC, id DESC) WHERE ((status)::text = 'ACTIVE'::text)`
- `products_brand_idx`: `INDEX products_brand_idx USING btree (brand_id)`
- `products_category_status_idx`: `INDEX products_category_status_idx USING btree (category_id, status)`
- `products_name_search_trgm_idx`: `INDEX products_name_search_trgm_idx USING gin (nova.f_search_key((name)::text) nova.gin_trgm_ops)`
- `products_warranty_policy_idx`: `INDEX products_warranty_policy_idx USING btree (warranty_policy_id)`

**Trigger:** `products_set_updated_at`

### product_variants

**Mục đích & vòng đời dữ liệu:** SKU = unit of sale, price and stock. Never hard-deleted once ordered (ARCHIVED instead). Order lines keep their own snapshot.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `product_id` | bigint | NO |  | UK FK→products IX | Tham chiếu products. | 1 |
| `sku` | character varying(64) | NO |  | UK CK IX | Unique stock keeping unit, upper-case with dashes, e.g. NOVA-K01-WHITE-RED. | TECCA-HUB4A-GRY |
| `variant_name` | character varying(120) | NO |  |  |  | Xám |
| `option_values` | jsonb | NO | '{}'::jsonb | CK | Variant option values shown to the customer, e.g. {"mau":"Trắng","switch":"Red"}. | {"mau": "Xám"} |
| `barcode` | character varying(32) | YES |  | UK CK IX | Optional EAN/UPC/internal barcode for scanning at the warehouse. | 8930000000013 |
| `price` | bigint | NO |  | CK | Current selling price, VND (integer đồng), VAT included. | 249000 |
| `compare_at_price` | bigint | YES |  | CK | Optional "original" price shown struck-through; must be greater than price. | 990000 |
| `cost_price` | bigint | NO |  | CK | Current standard unit cost, VND. Copied to order_items.unit_cost at checkout for gross-margin reports. Internal only. | 140000 |
| `weight_grams` | integer | YES |  | CK |  | 345 |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-22T20:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `product_variants_barcode_format_ck` (CHECK): `CHECK (((barcode IS NULL) OR ((barcode)::text ~ '^[0-9A-Z]{6,32}$'::text)))`
- `product_variants_compare_at_ck` (CHECK): `CHECK (((compare_at_price IS NULL) OR (compare_at_price > price)))`
- `product_variants_cost_ck` (CHECK): `CHECK ((cost_price >= 0))`
- `product_variants_option_values_object_ck` (CHECK): `CHECK ((jsonb_typeof(option_values) = 'object'::text))`
- `product_variants_price_ck` (CHECK): `CHECK (((price > 0) AND (price <= 1000000000)))`
- `product_variants_sku_format_ck` (CHECK): `CHECK (((sku)::text ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'::text))`
- `product_variants_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'ARCHIVED'::character varying])::text[])))`
- `product_variants_weight_ck` (CHECK): `CHECK (((weight_grams IS NULL) OR (weight_grams > 0)))`
- `product_variants_product_fk` (FOREIGN KEY): `FOREIGN KEY (product_id) REFERENCES nova.products(id)`
- `product_variants_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `product_variants_id_product_uk` (UNIQUE): `UNIQUE (id, product_id)`
- `product_variants_sku_uk` (UNIQUE): `UNIQUE (sku)`

**Index bổ sung:**

- `product_variants_barcode_uk`: `UNIQUE INDEX product_variants_barcode_uk USING btree (barcode) WHERE (barcode IS NOT NULL)`
- `product_variants_product_idx`: `INDEX product_variants_product_idx USING btree (product_id)`

**Trigger:** `product_variants_set_updated_at`

### product_images

**Mục đích & vòng đời dữ liệu:** Product/variant images (URL only, files live in object storage/CDN). Hard delete allowed (orders keep image_url snapshot).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `product_id` | bigint | NO |  | UK FK→products/product_variants IX | Tham chiếu products, product_variants. | 1 |
| `variant_id` | bigint | YES |  | IX FK→product_variants | Tham chiếu product_variants. | 1 |
| `url` | character varying(500) | NO |  | CK |  | /media/products/hub-usb-c-4-usb-a/main.webp |
| `alt_text` | character varying(200) | NO |  |  |  | Hub USB-C ra 4 cổng USB-A 3.0 |
| `sort_order` | integer | NO | 0 | IX | Thứ tự hiển thị (nhỏ trước). | 0 |
| `is_primary` | boolean | NO | false |  | Thumbnail shown in listings; at most one per product. | true |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `product_images_url_ck` (CHECK): `CHECK (((url)::text ~ '^(https://\|/)'::text))`
- `product_images_product_fk` (FOREIGN KEY): `FOREIGN KEY (product_id) REFERENCES nova.products(id)`
- `product_images_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants(id, product_id)`
- `product_images_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `product_images_one_primary_uk`: `UNIQUE INDEX product_images_one_primary_uk USING btree (product_id) WHERE is_primary`
- `product_images_product_idx`: `INDEX product_images_product_idx USING btree (product_id, sort_order)`
- `product_images_variant_idx`: `INDEX product_images_variant_idx USING btree (variant_id) WHERE (variant_id IS NOT NULL)`

## C. Nova Fit (Compatibility)

### device_types

**Mục đích & vòng đời dữ liệu:** Kinds of customer devices: PHONE, TABLET, LAPTOP, ... Reference data.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | PHONE |
| `name` | character varying(80) | NO |  |  | Tên hiển thị. | Điện thoại |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:13.405099+00:00 |

**Ràng buộc:**

- `device_types_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z][A-Z_]*$'::text))`
- `device_types_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `device_types_code_uk` (UNIQUE): `UNIQUE (code)`

### device_models

**Mục đích & vòng đời dữ liệu:** Customer devices Nova knows about (e.g. MacBook Air M2 13"). Customers pick one to check compatibility.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `brand_id` | bigint | NO |  | UK FK→brands IX | Tham chiếu brands. | 9 |
| `device_type_id` | bigint | NO |  | IX FK→device_types | Tham chiếu device_types. | 1 |
| `name` | character varying(120) | NO |  | UK IX | Tên hiển thị. | Redmi Note 13 |
| `model_code` | character varying(60) | YES |  |  |  | 23129RAA4G |
| `release_year` | smallint | YES |  | CK |  | 2024 |
| `specifications` | jsonb | NO | '{}'::jsonb | CK | Flexible device facts (screen size, OS, max charging W...). Informational only. | {"cong_sac": "USB-C", "sac_khong_day": "Không"} |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `device_models_release_year_ck` (CHECK): `CHECK (((release_year IS NULL) OR ((release_year >= 2000) AND (release_year <= 2100))))`
- `device_models_specifications_object_ck` (CHECK): `CHECK ((jsonb_typeof(specifications) = 'object'::text))`
- `device_models_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `device_models_brand_fk` (FOREIGN KEY): `FOREIGN KEY (brand_id) REFERENCES nova.brands(id)`
- `device_models_type_fk` (FOREIGN KEY): `FOREIGN KEY (device_type_id) REFERENCES nova.device_types(id)`
- `device_models_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `device_models_brand_name_uk` (UNIQUE): `UNIQUE (brand_id, name)`

**Index bổ sung:**

- `device_models_search_idx`: `INDEX device_models_search_idx USING gin (nova.f_search_key((name)::text) nova.gin_trgm_ops)`
- `device_models_type_idx`: `INDEX device_models_type_idx USING btree (device_type_id)`

**Trigger:** `device_models_set_updated_at`

### compatibility_standards

**Mục đích & vòng đời dữ liệu:** Standards used to describe devices and accessories (USB_C, HDMI_2_0, BLUETOOTH_5, USB_PD, MACOS...). Helps staff find candidates; never a verdict by itself.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(40) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | USB_A |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | USB-A |
| `kind` | character varying(16) | NO |  | CK |  | PORT |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Cổng USB Type-A |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:13.405099+00:00 |

**Ràng buộc:**

- `compatibility_standards_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z0-9][A-Z0-9_]*$'::text))`
- `compatibility_standards_kind_ck` (CHECK): `CHECK (((kind)::text = ANY ((ARRAY['PORT'::character varying, 'WIRELESS'::character varying, 'CHARGING'::character varying, 'OS'::character varying, 'SIZE'::character varying])::text[])))`
- `compatibility_standards_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `compatibility_standards_code_uk` (UNIQUE): `UNIQUE (code)`

### device_model_standards

**Mục đích & vòng đời dữ liệu:** N–N: standards a device model supports (e.g. MacBook Air M2 → USB_C, USB_PD). detail = e.g. "2 cổng, sạc tối đa 70W".

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `device_model_id` | bigint | NO |  | PK FK→device_models UK IX | Tham chiếu device_models. | 1 |
| `standard_id` | bigint | NO |  | PK FK→compatibility_standards UK IX | Tham chiếu compatibility_standards. | 2 |
| `detail` | character varying(200) | YES |  |  |  |  |

**Ràng buộc:**

- `device_model_standards_device_fk` (FOREIGN KEY): `FOREIGN KEY (device_model_id) REFERENCES nova.device_models(id)`
- `device_model_standards_standard_fk` (FOREIGN KEY): `FOREIGN KEY (standard_id) REFERENCES nova.compatibility_standards(id)`
- `device_model_standards_pk` (PRIMARY KEY): `PRIMARY KEY (device_model_id, standard_id)`

**Index bổ sung:**

- `device_model_standards_standard_idx`: `INDEX device_model_standards_standard_idx USING btree (standard_id)`

### variant_standards

**Mục đích & vòng đời dữ liệu:** N–N: standards an accessory SKU uses (e.g. hub → USB_C, HDMI_2_0).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `variant_id` | bigint | NO |  | PK FK→product_variants UK IX | Tham chiếu product_variants. | 1 |
| `standard_id` | bigint | NO |  | PK FK→compatibility_standards UK IX | Tham chiếu compatibility_standards. | 1 |
| `detail` | character varying(200) | YES |  |  |  |  |

**Ràng buộc:**

- `variant_standards_standard_fk` (FOREIGN KEY): `FOREIGN KEY (standard_id) REFERENCES nova.compatibility_standards(id)`
- `variant_standards_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `variant_standards_pk` (PRIMARY KEY): `PRIMARY KEY (variant_id, standard_id)`

**Index bổ sung:**

- `variant_standards_standard_idx`: `INDEX variant_standards_standard_idx USING btree (standard_id)`

### variant_compatibilities

**Mục đích & vòng đời dữ liệu:** Nova Fit verdicts: SKU × device model → VERIFIED_COMPATIBLE / CONDITIONAL_COMPATIBLE / NOT_COMPATIBLE with source and verifier. Missing row = UNKNOWN (never claim compatibility). Rows are re-verified, not deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `variant_id` | bigint | NO |  | UK FK→product_variants IX | Tham chiếu product_variants. | 17 |
| `device_model_id` | bigint | NO |  | UK FK→device_models IX | Tham chiếu device_models. | 1 |
| `status` | character varying(24) | NO |  | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | NOT_COMPATIBLE |
| `conditions` | text | YES |  | CK | Required unless VERIFIED_COMPATIBLE, e.g. "Sạc được nhưng chậm hơn sạc gốc (tối đa 30W)". | Máy không hỗ trợ sạc không dây. |
| `source_type` | character varying(24) | NO |  | CK | MANUFACTURER_DOC \| STAFF_TEST \| SUPPLIER_INFO \| ILLUSTRATIVE (demo data only — must never be shown as verified in production). | ILLUSTRATIVE |
| `source_url` | character varying(500) | YES |  | CK |  |  |
| `source_note` | text | YES |  | CK |  | Dữ liệu minh họa cho môi trường phát triển — cần nhân viên x… |
| `verified_by` | bigint | NO |  | IX FK→users | Tham chiếu users. | 2 |
| `verified_at` | timestamp with time zone | NO |  |  | When the verdict was last checked; stale verdicts can be re-reviewed. | 2026-09-01T06:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `variant_compatibilities_conditions_ck` (CHECK): `CHECK ((((status)::text = 'VERIFIED_COMPATIBLE'::text) OR (COALESCE(length(btrim(conditions)), 0) > 0)))`
- `variant_compatibilities_source_ck` (CHECK): `CHECK (((source_url IS NOT NULL) OR (COALESCE(length(btrim(source_note)), 0) > 0)))`
- `variant_compatibilities_source_type_ck` (CHECK): `CHECK (((source_type)::text = ANY ((ARRAY['MANUFACTURER_DOC'::character varying, 'STAFF_TEST'::character varying, 'SUPPLIER_INFO'::character varying, 'ILLUSTRATIVE'::character varying])::text[])))`
- `variant_compatibilities_source_url_ck` (CHECK): `CHECK (((source_url IS NULL) OR ((source_url)::text ~ '^https?://'::text)))`
- `variant_compatibilities_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['VERIFIED_COMPATIBLE'::character varying, 'CONDITIONAL_COMPATIBLE'::character varying, 'NOT_COMPATIBLE'::character varying])::text[])))`
- `variant_compatibilities_device_fk` (FOREIGN KEY): `FOREIGN KEY (device_model_id) REFERENCES nova.device_models(id)`
- `variant_compatibilities_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `variant_compatibilities_verified_by_fk` (FOREIGN KEY): `FOREIGN KEY (verified_by) REFERENCES nova.users(id)`
- `variant_compatibilities_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `variant_compatibilities_pair_uk` (UNIQUE): `UNIQUE (variant_id, device_model_id)`

**Index bổ sung:**

- `variant_compatibilities_device_status_idx`: `INDEX variant_compatibilities_device_status_idx USING btree (device_model_id, status)`
- `variant_compatibilities_verified_by_idx`: `INDEX variant_compatibilities_verified_by_idx USING btree (verified_by)`

**Trigger:** `variant_compatibilities_set_updated_at`

### customer_devices

**Mục đích & vòng đời dữ liệu:** "My devices" saved by a customer for quick compatibility filtering. Hard delete allowed (personal preference data).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `user_id` | bigint | NO |  | UK FK→users IX | Tham chiếu users. | 24 |
| `device_model_id` | bigint | NO |  | UK FK→device_models IX | Tham chiếu device_models. | 1 |
| `nickname` | character varying(60) | YES |  |  |  | Điện thoại |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-10-02T06:30:00+00:00 |

**Ràng buộc:**

- `customer_devices_device_fk` (FOREIGN KEY): `FOREIGN KEY (device_model_id) REFERENCES nova.device_models(id)`
- `customer_devices_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `customer_devices_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `customer_devices_user_device_uk` (UNIQUE): `UNIQUE (user_id, device_model_id)`

**Index bổ sung:**

- `customer_devices_device_idx`: `INDEX customer_devices_device_idx USING btree (device_model_id)`

## D. Inventory

### warehouses

**Mục đích & vòng đời dữ liệu:** Stock locations. MVP has one (HCM-01) but every stock row is keyed by warehouse so more can be added without schema change.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | HCM-01 |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | Kho Nova Thủ Đức (minh họa) |
| `province` | character varying(80) | NO |  |  |  | Thành phố Hồ Chí Minh |
| `ward` | character varying(80) | NO |  |  |  | Phường Thủ Đức |
| `address_line` | character varying(255) | NO |  |  |  | Kho minh họa, Đường số 1 |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-01T01:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `warehouses_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z0-9][A-Z0-9_-]*$'::text))`
- `warehouses_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `warehouses_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `warehouses_code_uk` (UNIQUE): `UNIQUE (code)`

**Trigger:** `warehouses_set_updated_at`

### inventory_balances

**Mục đích & vòng đời dữ liệu:** Current stock per (warehouse, SKU). Maintained only by triggers on inventory_movements and inventory_reservations. available = on_hand - reserved (never negative).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `warehouse_id` | bigint | NO |  | PK FK→warehouses UK IX | Tham chiếu warehouses. | 1 |
| `variant_id` | bigint | NO |  | PK FK→product_variants UK IX | Tham chiếu product_variants. | 1 |
| `on_hand` | integer | NO | 0 | CK | Physical units in the warehouse (sum of movement deltas). | 16 |
| `reserved` | integer | NO | 0 | CK | Units held for orders not yet handed to the carrier (sum of ACTIVE reservations). | 0 |
| `available` | integer | YES | (on_hand - reserved) |  | Sellable units = on_hand - reserved. Generated column (read-only). | 16 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `inventory_balances_on_hand_ck` (CHECK): `CHECK ((on_hand >= 0))`
- `inventory_balances_reserved_ck` (CHECK): `CHECK ((reserved >= 0))`
- `inventory_balances_reserved_le_on_hand_ck` (CHECK): `CHECK ((reserved <= on_hand))`
- `inventory_balances_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `inventory_balances_warehouse_fk` (FOREIGN KEY): `FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses(id)`
- `inventory_balances_pk` (PRIMARY KEY): `PRIMARY KEY (warehouse_id, variant_id)`

**Index bổ sung:**

- `inventory_balances_variant_idx`: `INDEX inventory_balances_variant_idx USING btree (variant_id)`

### purchase_receipts

**Mục đích & vòng đời dữ liệu:** Goods received from a supplier (phiếu nhập kho). DRAFT → POSTED (creates RECEIPT movements, then immutable) or CANCELLED. Never deleted once posted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `receipt_code` | character varying(32) | NO | nova.make_document_code('PR'::text, nextval('nova.purchase_receipt_code_seq'::regclass)) | UK IX |  | PR-261202-000001 |
| `warehouse_id` | bigint | NO |  | IX FK→warehouses | Tham chiếu warehouses. | 1 |
| `supplier_name` | character varying(160) | NO |  |  | Free text in MVP; a suppliers table is a FUTURE extension. | Nhà phân phối phụ kiện A (minh họa) |
| `supplier_invoice_no` | character varying(60) | YES |  |  |  | HD-0825-001 |
| `status` | character varying(16) | NO | 'DRAFT'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | POSTED |
| `received_at` | timestamp with time zone | YES |  | CK IX |  | 2026-08-12T07:00:00+00:00 |
| `posted_at` | timestamp with time zone | YES |  | CK |  | 2026-08-12T08:00:00+00:00 |
| `posted_by` | bigint | YES |  | FK→users | Tham chiếu users. | 2 |
| `note` | text | YES |  |  | Ghi chú. | Nhập hàng mở bán |
| `created_by` | bigint | YES |  | FK→users | Tham chiếu users. | 2 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-10T02:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `purchase_receipts_posted_ck` (CHECK): `CHECK ((((status)::text = 'POSTED'::text) = ((posted_at IS NOT NULL) AND (received_at IS NOT NULL))))`
- `purchase_receipts_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'POSTED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `purchase_receipts_created_by_fk` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES nova.users(id)`
- `purchase_receipts_posted_by_fk` (FOREIGN KEY): `FOREIGN KEY (posted_by) REFERENCES nova.users(id)`
- `purchase_receipts_warehouse_fk` (FOREIGN KEY): `FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses(id)`
- `purchase_receipts_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `purchase_receipts_code_uk` (UNIQUE): `UNIQUE (receipt_code)`

**Index bổ sung:**

- `purchase_receipts_warehouse_idx`: `INDEX purchase_receipts_warehouse_idx USING btree (warehouse_id, received_at)`

**Trigger:** `purchase_receipts_post`, `purchase_receipts_set_updated_at`, `purchase_receipts_status`

### purchase_receipt_items

**Mục đích & vòng đời dữ liệu:** Lines of a purchase receipt: SKU, quantity, actual unit cost (VND). Immutable after the receipt is posted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `receipt_id` | bigint | NO |  | UK FK→purchase_receipts IX | Tham chiếu purchase_receipts. | 1 |
| `variant_id` | bigint | NO |  | UK FK→product_variants IX | Tham chiếu product_variants. | 1 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 16 |
| `unit_cost` | bigint | NO |  | CK |  | 140000 |

**Ràng buộc:**

- `purchase_receipt_items_quantity_ck` (CHECK): `CHECK ((quantity > 0))`
- `purchase_receipt_items_unit_cost_ck` (CHECK): `CHECK ((unit_cost >= 0))`
- `purchase_receipt_items_receipt_fk` (FOREIGN KEY): `FOREIGN KEY (receipt_id) REFERENCES nova.purchase_receipts(id)`
- `purchase_receipt_items_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `purchase_receipt_items_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `purchase_receipt_items_receipt_variant_uk` (UNIQUE): `UNIQUE (receipt_id, variant_id)`

**Index bổ sung:**

- `purchase_receipt_items_variant_idx`: `INDEX purchase_receipt_items_variant_idx USING btree (variant_id)`

**Trigger:** `purchase_receipt_items_frozen`

### inventory_movements

**Mục đích & vòng đời dữ liệu:** Append-only stock ledger. Each row changes on_hand of one (warehouse, SKU) and records the resulting on_hand_after. Corrections are new ADJUSTMENT rows, never edits. Retained permanently.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `warehouse_id` | bigint | NO |  | IX FK→warehouses | Tham chiếu warehouses. | 1 |
| `variant_id` | bigint | NO |  | UK FK→product_variants IX | Tham chiếu product_variants. | 1 |
| `movement_type` | character varying(24) | NO |  | CK |  | RECEIPT |
| `quantity_delta` | integer | NO |  | CK | Signed change of on_hand: + for RECEIPT/RETURN_RESTOCK/DELIVERY_RETURN/ADJUSTMENT_IN, - for SALE_SHIPMENT/ADJUSTMENT_OUT/WRITE_OFF. | 16 |
| `on_hand_after` | integer | NO |  | CK | on_hand right after this movement (filled by trigger) — makes audits and stock cards trivial. | 16 |
| `unit_cost` | bigint | YES |  | CK |  | 140000 |
| `purchase_receipt_id` | bigint | YES |  | CK FK→purchase_receipts IX | Tham chiếu purchase_receipts. | 1 |
| `reservation_id` | bigint | YES |  | UK FK→inventory_reservations CK IX | SALE_SHIPMENT only: the reservation consumed when the order was handed to the carrier (unique → never shipped twice). | 1 |
| `return_request_item_id` | bigint | YES |  | UK FK→return_request_items CK IX | RETURN_RESTOCK only: the returned line put back on the shelf (defective goods are not restocked). | 1 |
| `shipment_id` | bigint | YES |  | UK FK→shipments CK IX | DELIVERY_RETURN only: parcel that came back after a failed delivery (FK added in V010). | 56 |
| `reason` | text | YES |  | CK | Lý do (bắt buộc với thao tác thủ công). | Kiểm kê định kỳ: thiếu 1 cái so với sổ |
| `occurred_at` | timestamp with time zone | NO | now() | IX | Business time of the movement (may be earlier than recorded_at for back-dated paperwork). | 2026-08-12T07:00:00+00:00 |
| `recorded_at` | timestamp with time zone | NO | now() |  |  | 2026-12-01T20:01:14.237993+00:00 |
| `created_by` | bigint | YES |  | IX FK→users | Tham chiếu users. | 2 |

**Ràng buộc:**

- `inventory_movements_on_hand_after_ck` (CHECK): `CHECK ((on_hand_after >= 0))`
- `inventory_movements_reference_ck` (CHECK): `CHECK (((((movement_type)::text = 'RECEIPT'::text) AND (purchase_receipt_id IS NOT NULL)) OR (((movement_type)::text = 'SALE_SHIPMENT'::text) AND (reservation_id IS NOT NULL)) OR (((movement_type)::text = 'RETURN_RESTOCK'::text) AND (return_request_item_id IS NOT NULL)) OR (((movement_type)::text = 'DELIVERY_RETURN'::text) AND (shipment_id IS NOT NULL)) OR (((movement_type)::text = ANY ((ARRAY['ADJUSTMENT_IN'::character varying, 'ADJUSTMENT_OUT'::character varying, 'WRITE_OFF'::character varying])::text[])) AND (COALESCE(length(btrim(reason)), 0) > 0))))`
- `inventory_movements_sign_ck` (CHECK): `CHECK (((((movement_type)::text = ANY ((ARRAY['RECEIPT'::character varying, 'RETURN_RESTOCK'::character varying, 'DELIVERY_RETURN'::character varying, 'ADJUSTMENT_IN'::character varying])::text[])) AND (quantity_delta > 0)) OR (((movement_type)::text = ANY ((ARRAY['SALE_SHIPMENT'::character varying, 'ADJUSTMENT_OUT'::character varying, 'WRITE_OFF'::character varying])::text[])) AND (quantity_delta < 0))))`
- `inventory_movements_type_ck` (CHECK): `CHECK (((movement_type)::text = ANY ((ARRAY['RECEIPT'::character varying, 'RETURN_RESTOCK'::character varying, 'DELIVERY_RETURN'::character varying, 'ADJUSTMENT_IN'::character varying, 'SALE_SHIPMENT'::character varying, 'ADJUSTMENT_OUT'::character varying, 'WRITE_OFF'::character varying])::text[])))`
- `inventory_movements_unit_cost_ck` (CHECK): `CHECK (((unit_cost IS NULL) OR (unit_cost >= 0)))`
- `inventory_movements_created_by_fk` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES nova.users(id)`
- `inventory_movements_receipt_fk` (FOREIGN KEY): `FOREIGN KEY (purchase_receipt_id) REFERENCES nova.purchase_receipts(id)`
- `inventory_movements_reservation_fk` (FOREIGN KEY): `FOREIGN KEY (reservation_id) REFERENCES nova.inventory_reservations(id)`
- `inventory_movements_return_item_fk` (FOREIGN KEY): `FOREIGN KEY (return_request_item_id) REFERENCES nova.return_request_items(id)`
- `inventory_movements_shipment_fk` (FOREIGN KEY): `FOREIGN KEY (shipment_id) REFERENCES nova.shipments(id)`
- `inventory_movements_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `inventory_movements_warehouse_fk` (FOREIGN KEY): `FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses(id)`
- `inventory_movements_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `inventory_movements_created_by_idx`: `INDEX inventory_movements_created_by_idx USING btree (created_by) WHERE (created_by IS NOT NULL)`
- `inventory_movements_delivery_return_uk`: `UNIQUE INDEX inventory_movements_delivery_return_uk USING btree (shipment_id, variant_id) WHERE ((movement_type)::text = 'DELIVERY_RETURN'::text)`
- `inventory_movements_receipt_idx`: `INDEX inventory_movements_receipt_idx USING btree (purchase_receipt_id) WHERE (purchase_receipt_id IS NOT NULL)`
- `inventory_movements_reservation_uk`: `UNIQUE INDEX inventory_movements_reservation_uk USING btree (reservation_id) WHERE (reservation_id IS NOT NULL)`
- `inventory_movements_return_item_uk`: `UNIQUE INDEX inventory_movements_return_item_uk USING btree (return_request_item_id) WHERE (return_request_item_id IS NOT NULL)`
- `inventory_movements_variant_time_idx`: `INDEX inventory_movements_variant_time_idx USING btree (variant_id, occurred_at DESC)`
- `inventory_movements_warehouse_idx`: `INDEX inventory_movements_warehouse_idx USING btree (warehouse_id)`

**Trigger:** `inventory_movements_append_only`, `inventory_movements_apply`, `inventory_movements_check_delivery_return`, `inventory_movements_check_restock`, `inventory_movements_no_truncate`

### inventory_reservations

**Mục đích & vòng đời dữ liệu:** Stock held for an order line (inventory domain). ACTIVE → RELEASED (order cancelled before shipping) or ACTIVE → CONSUMED (handed to carrier: on_hand decremented). Each transition happens at most once. Never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_item_id` | bigint | NO |  | UK FK→order_items IX | Tham chiếu order_items. | 1 |
| `variant_id` | bigint | NO |  | IX FK→order_items | Tham chiếu order_items. | 14 |
| `warehouse_id` | bigint | NO |  | IX FK→warehouses | Tham chiếu warehouses. | 1 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | CONSUMED |
| `reserved_at` | timestamp with time zone | NO | now() |  |  | 2026-09-01T05:00:00+00:00 |
| `released_at` | timestamp with time zone | YES |  | CK |  | 2026-10-01T07:00:00+00:00 |
| `consumed_at` | timestamp with time zone | YES |  | CK |  | 2026-09-02T06:00:00+00:00 |
| `release_reason` | character varying(32) | YES |  | CK | Why the hold ended without shipping, e.g. ORDER_CANCELLED. | ORDER_CANCELLED |

**Ràng buộc:**

- `inventory_reservations_quantity_ck` (CHECK): `CHECK ((quantity > 0))`
- `inventory_reservations_state_ck` (CHECK): `CHECK (((((status)::text = 'ACTIVE'::text) AND (released_at IS NULL) AND (consumed_at IS NULL)) OR (((status)::text = 'RELEASED'::text) AND (released_at IS NOT NULL) AND (consumed_at IS NULL) AND (release_reason IS NOT NULL)) OR (((status)::text = 'CONSUMED'::text) AND (consumed_at IS NOT NULL) AND (released_at IS NULL))))`
- `inventory_reservations_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'RELEASED'::character varying, 'CONSUMED'::character varying])::text[])))`
- `inventory_reservations_order_item_fk` (FOREIGN KEY): `FOREIGN KEY (order_item_id, variant_id) REFERENCES nova.order_items(id, variant_id)`
- `inventory_reservations_warehouse_fk` (FOREIGN KEY): `FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses(id)`
- `inventory_reservations_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `inventory_reservations_order_item_uk` (UNIQUE): `UNIQUE (order_item_id)`

**Index bổ sung:**

- `inventory_reservations_active_idx`: `INDEX inventory_reservations_active_idx USING btree (warehouse_id, variant_id) WHERE ((status)::text = 'ACTIVE'::text)`
- `inventory_reservations_variant_idx`: `INDEX inventory_reservations_variant_idx USING btree (variant_id)`

**Trigger:** `inventory_reservations_apply`, `inventory_reservations_consume`

## E. Cart & Wishlist

### carts

**Mục đích & vòng đời dữ liệu:** One server-side cart per signed-in customer (1–1 with users). Items are emptied after checkout; the cart row is reused.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `user_id` | bigint | NO |  | UK FK→users IX | Tham chiếu users. | 5 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-25T03:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `carts_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `carts_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `carts_user_uk` (UNIQUE): `UNIQUE (user_id)`

**Trigger:** `carts_set_updated_at`

### cart_items

**Mục đích & vòng đời dữ liệu:** Lines of a cart. One line per SKU (adding again increases quantity). No price column on purpose. Hard-deleted when removed or checked out.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `cart_id` | bigint | NO |  | UK FK→carts IX | Tham chiếu carts. | 1 |
| `variant_id` | bigint | NO |  | UK FK→product_variants IX | Tham chiếu product_variants. | 37 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `source_bundle_id` | bigint | YES |  | IX FK→bundles | Nova Picks attribution: the combo this line was added from (FK added in V011). Analytics only; never affects price. | 4 |
| `added_at` | timestamp with time zone | NO | now() |  |  | 2026-11-25T03:05:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `cart_items_quantity_ck` (CHECK): `CHECK (((quantity >= 1) AND (quantity <= 99)))`
- `cart_items_cart_fk` (FOREIGN KEY): `FOREIGN KEY (cart_id) REFERENCES nova.carts(id) ON DELETE CASCADE`
- `cart_items_source_bundle_fk` (FOREIGN KEY): `FOREIGN KEY (source_bundle_id) REFERENCES nova.bundles(id)`
- `cart_items_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `cart_items_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `cart_items_cart_variant_uk` (UNIQUE): `UNIQUE (cart_id, variant_id)`

**Index bổ sung:**

- `cart_items_source_bundle_idx`: `INDEX cart_items_source_bundle_idx USING btree (source_bundle_id) WHERE (source_bundle_id IS NOT NULL)`
- `cart_items_variant_idx`: `INDEX cart_items_variant_idx USING btree (variant_id)`

**Trigger:** `cart_items_set_updated_at`

### wishlist_items

**Mục đích & vòng đời dữ liệu:** Products a customer saved for later (product level, not SKU). Hard delete on removal.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `user_id` | bigint | NO |  | PK FK→users UK IX | Tham chiếu users. | 5 |
| `product_id` | bigint | NO |  | PK FK→products UK IX | Tham chiếu products. | 11 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-17T03:00:00+00:00 |

**Ràng buộc:**

- `wishlist_items_product_fk` (FOREIGN KEY): `FOREIGN KEY (product_id) REFERENCES nova.products(id)`
- `wishlist_items_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `wishlist_items_pk` (PRIMARY KEY): `PRIMARY KEY (user_id, product_id)`

**Index bổ sung:**

- `wishlist_items_product_idx`: `INDEX wishlist_items_product_idx USING btree (product_id)`

## F. Orders & Checkout

### orders

**Mục đích & vòng đời dữ liệu:** Customer order header incl. money totals and delivery address snapshot. Never deleted (accounting/tax retention); cancelled orders stay with status CANCELLED.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_code` | character varying(32) | NO | nova.make_document_code('ORD'::text, nextval('nova.order_code_seq'::regclass)) | UK IX | Public order code shown to customers, e.g. ORD-261202-000042. The bigint id stays internal. | ORD-261202-000001 |
| `user_id` | bigint | NO |  | UK FK→users IX | Tham chiếu users. | 12 |
| `status` | character varying(24) | NO | 'PENDING_CONFIRMATION'::character varying | CK IX | Order lifecycle (see order_status_transitions). Payment, shipment and returns have their own status columns/tables. | COMPLETED |
| `payment_status` | character varying(24) | NO | 'UNPAID'::character varying | CK | Derived from payments/refunds by trigger (V009). Read-only for the application. | PAID |
| `payment_method` | character varying(24) | NO |  | UK CK IX |  | COD |
| `currency` | character(3) | NO | 'VND'::bpchar | CK |  | VND |
| `subtotal_amount` | bigint | NO |  | CK | Σ order_items.line_subtotal (VND, before discounts). | 590000 |
| `merchandise_discount_amount` | bigint | NO | 0 | CK | Σ order_items.discount_amount = Σ MERCHANDISE voucher discounts (VND). | 0 |
| `shipping_fee_amount` | bigint | NO | 0 | CK | Shipping fee charged to the customer (VND). Not merchandise revenue. | 30000 |
| `shipping_discount_amount` | bigint | NO | 0 | CK |  | 0 |
| `total_amount` | bigint | NO |  | CK | Amount the customer pays = subtotal - merchandise discount + shipping fee - shipping discount. | 620000 |
| `recipient_name` | character varying(120) | NO |  |  | Address snapshot copied at checkout; independent from the address book. | Bùi Tùng Lâm |
| `recipient_phone` | character varying(15) | NO |  | CK |  | 0912000008 |
| `shipping_province` | character varying(80) | NO |  |  |  | Thành phố Hồ Chí Minh |
| `shipping_ward` | character varying(80) | NO |  |  |  | Phường An Khánh |
| `shipping_address_line` | character varying(255) | NO |  |  |  | 94 Đường Số 13 (địa chỉ minh họa) |
| `customer_note` | character varying(500) | YES |  |  |  |  |
| `checkout_idempotency_key` | uuid | NO |  | UK IX | UUID generated by the app per checkout attempt; retried requests reuse it → same order, never a duplicate. | 471742af-65ed-4ff4-ac19-57fec587c3a6 |
| `checkout_request_hash` | bytea | YES |  | CK | SHA-256 of the checkout payload; lets the backend reject a reused key with a different cart (HTTP 409/422). | \x… (SHA-256, đã che) |
| `placed_at` | timestamp with time zone | NO | now() | CK IX |  | 2026-09-01T05:00:00+00:00 |
| `status_changed_at` | timestamp with time zone | NO | now() | CK | Business time of the latest status change (defaults to now(); back-office may record the real event time). | 2026-09-07T06:00:00+00:00 |
| `confirmed_at` | timestamp with time zone | YES |  |  |  | 2026-09-01T07:00:00+00:00 |
| `packing_at` | timestamp with time zone | YES |  |  |  | 2026-09-01T12:00:00+00:00 |
| `shipped_at` | timestamp with time zone | YES |  |  |  | 2026-09-02T06:00:00+00:00 |
| `delivered_at` | timestamp with time zone | YES |  | IX |  | 2026-09-04T06:00:00+00:00 |
| `completed_at` | timestamp with time zone | YES |  |  |  | 2026-09-07T06:00:00+00:00 |
| `cancelled_at` | timestamp with time zone | YES |  | CK |  | 2026-10-01T07:00:00+00:00 |
| `cancelled_by` | bigint | YES |  | IX FK→users | Tham chiếu users. | 18 |
| `cancel_reason_code` | character varying(32) | YES |  | CK |  | CUSTOMER_REQUEST |
| `cancel_note` | character varying(500) | YES |  |  |  | Khách đặt nhầm màu |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-01T05:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 2 |

**Ràng buộc:**

- `orders_amounts_non_negative_ck` (CHECK): `CHECK (((subtotal_amount > 0) AND (merchandise_discount_amount >= 0) AND (shipping_fee_amount >= 0) AND (shipping_discount_amount >= 0) AND (total_amount >= 0)))`
- `orders_cancel_reason_ck` (CHECK): `CHECK (((cancel_reason_code IS NULL) OR ((cancel_reason_code)::text = ANY ((ARRAY['CUSTOMER_REQUEST'::character varying, 'OUT_OF_STOCK'::character varying, 'PAYMENT_FAILED'::character varying, 'PAYMENT_TIMEOUT'::character varying, 'UNREACHABLE_CUSTOMER'::character varying, 'DELIVERY_FAILED'::character varying, 'SUSPECTED_FRAUD'::character varying, 'OTHER'::character varying])::text[]))))`
- `orders_cancelled_consistency_ck` (CHECK): `CHECK ((((status)::text = 'CANCELLED'::text) = ((cancelled_at IS NOT NULL) AND (cancel_reason_code IS NOT NULL))))`
- `orders_currency_ck` (CHECK): `CHECK ((currency = 'VND'::bpchar))`
- `orders_merchandise_discount_ck` (CHECK): `CHECK ((merchandise_discount_amount <= subtotal_amount))`
- `orders_payment_method_ck` (CHECK): `CHECK (((payment_method)::text = ANY ((ARRAY['COD'::character varying, 'BANK_TRANSFER'::character varying, 'SANDBOX_GATEWAY'::character varying])::text[])))`
- `orders_payment_status_ck` (CHECK): `CHECK (((payment_status)::text = ANY ((ARRAY['UNPAID'::character varying, 'PENDING'::character varying, 'PAID'::character varying, 'FAILED'::character varying, 'PARTIALLY_REFUNDED'::character varying, 'REFUNDED'::character varying])::text[])))`
- `orders_recipient_phone_ck` (CHECK): `CHECK (((recipient_phone)::text ~ '^\+?[0-9]{9,14}$'::text))`
- `orders_request_hash_len_ck` (CHECK): `CHECK (((checkout_request_hash IS NULL) OR (octet_length(checkout_request_hash) = 32)))`
- `orders_shipping_discount_ck` (CHECK): `CHECK ((shipping_discount_amount <= shipping_fee_amount))`
- `orders_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING_CONFIRMATION'::character varying, 'CONFIRMED'::character varying, 'PACKING'::character varying, 'SHIPPING'::character varying, 'DELIVERED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `orders_timeline_ck` (CHECK): `CHECK ((status_changed_at >= placed_at))`
- `orders_total_formula_ck` (CHECK): `CHECK ((total_amount = (((subtotal_amount - merchandise_discount_amount) + shipping_fee_amount) - shipping_discount_amount)))`
- `orders_cancelled_by_fk` (FOREIGN KEY): `FOREIGN KEY (cancelled_by) REFERENCES nova.users(id)`
- `orders_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `orders_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `orders_code_uk` (UNIQUE): `UNIQUE (order_code)`
- `orders_id_payment_method_uk` (UNIQUE): `UNIQUE (id, payment_method)`
- `orders_idempotency_uk` (UNIQUE): `UNIQUE (user_id, checkout_idempotency_key)`

**Index bổ sung:**

- `orders_cancelled_by_idx`: `INDEX orders_cancelled_by_idx USING btree (cancelled_by) WHERE (cancelled_by IS NOT NULL)`
- `orders_delivered_at_idx`: `INDEX orders_delivered_at_idx USING btree (delivered_at) WHERE (delivered_at IS NOT NULL)`
- `orders_open_queue_idx`: `INDEX orders_open_queue_idx USING btree (status, placed_at) WHERE ((status)::text = ANY ((ARRAY['PENDING_CONFIRMATION'::character varying, 'CONFIRMED'::character varying, 'PACKING'::character varying])::text[]))`
- `orders_placed_at_idx`: `INDEX orders_placed_at_idx USING btree (placed_at)`
- `orders_user_placed_idx`: `INDEX orders_user_placed_idx USING btree (user_id, placed_at DESC)`

**Trigger:** `orders_before_write`, `orders_create_warranty`, `orders_history_insert`, `orders_history_update`, `orders_lifecycle_effects`, `orders_lifecycle_guard`, `orders_no_delete`, `orders_set_updated_at`, `orders_totals_match_lines`

### order_items

**Mục đích & vòng đời dữ liệu:** Order lines with a full snapshot (name, SKU, options, price, cost, warranty terms) so history never changes when the catalog changes. Immutable except return_claimed_quantity; never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_id` | bigint | NO |  | UK FK→orders IX | Tham chiếu orders. | 1 |
| `variant_id` | bigint | NO |  | UK FK→product_variants IX | Tham chiếu product_variants. | 14 |
| `product_id` | bigint | NO |  | IX FK→product_variants | Tham chiếu product_variants. | 8 |
| `sku` | character varying(64) | NO |  |  |  | LUMIO-GAN65-BLK |
| `product_name` | character varying(200) | NO |  |  |  | Củ sạc GaN 65W 2C1A |
| `variant_name` | character varying(120) | NO |  |  |  | Đen |
| `option_values` | jsonb | NO | '{}'::jsonb | CK |  | {"mau": "Đen"} |
| `image_url` | character varying(500) | YES |  |  |  | /media/products/sac-gan-65w/main.webp |
| `unit_price` | bigint | NO |  | CK | Selling price per unit at checkout (VND), read from product_variants.price by the backend — never from the client. | 590000 |
| `unit_cost` | bigint | NO |  | CK | Unit cost at checkout (VND) for gross-margin reporting. Internal only. | 360000 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `line_subtotal` | bigint | NO |  | CK |  | 590000 |
| `discount_amount` | bigint | NO | 0 | CK | Share of MERCHANDISE voucher discounts allocated to this line (VND, pro-rata, remainder on the largest line). Used to compute refunds. | 0 |
| `line_total` | bigint | NO |  | CK | line_subtotal - discount_amount: what the customer actually paid for this line. | 590000 |
| `warranty_policy_id` | bigint | YES |  | IX FK→warranty_policies | Tham chiếu warranty_policies. | 4 |
| `warranty_provider` | character varying(16) | YES |  | CK |  | MANUFACTURER |
| `warranty_months` | smallint | NO | 0 | CK | Warranty length promised at purchase (snapshot of warranty_policies.duration_months). | 24 |
| `warranty_terms` | text | YES |  | CK | Warranty conditions text as shown at purchase (snapshot). | Bảo hành theo chính sách hãng 24 tháng, Nova hỗ trợ tiếp nhậ… |
| `source_bundle_id` | bigint | YES |  | IX FK→bundles | Tham chiếu bundles. | 1 |
| `return_claimed_quantity` | integer | NO | 0 | CK | Units already covered by open/completed return requests (trigger-maintained counter, CHECK ≤ quantity). | 0 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-01T05:00:00+00:00 |

**Ràng buộc:**

- `order_items_discount_ck` (CHECK): `CHECK (((discount_amount >= 0) AND (discount_amount <= line_subtotal)))`
- `order_items_line_subtotal_ck` (CHECK): `CHECK ((line_subtotal = (unit_price * quantity)))`
- `order_items_line_total_ck` (CHECK): `CHECK ((line_total = (line_subtotal - discount_amount)))`
- `order_items_option_values_object_ck` (CHECK): `CHECK ((jsonb_typeof(option_values) = 'object'::text))`
- `order_items_quantity_ck` (CHECK): `CHECK (((quantity >= 1) AND (quantity <= 99)))`
- `order_items_return_claimed_ck` (CHECK): `CHECK (((return_claimed_quantity >= 0) AND (return_claimed_quantity <= quantity)))`
- `order_items_unit_cost_ck` (CHECK): `CHECK ((unit_cost >= 0))`
- `order_items_unit_price_ck` (CHECK): `CHECK ((unit_price > 0))`
- `order_items_warranty_ck` (CHECK): `CHECK ((((warranty_months >= 0) AND (warranty_months <= 60)) AND ((warranty_months = 0) OR ((warranty_provider IS NOT NULL) AND (warranty_terms IS NOT NULL)))))`
- `order_items_warranty_provider_ck` (CHECK): `CHECK (((warranty_provider IS NULL) OR ((warranty_provider)::text = ANY ((ARRAY['NOVA'::character varying, 'MANUFACTURER'::character varying, 'DISTRIBUTOR'::character varying])::text[]))))`
- `order_items_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `order_items_source_bundle_fk` (FOREIGN KEY): `FOREIGN KEY (source_bundle_id) REFERENCES nova.bundles(id)`
- `order_items_variant_product_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants(id, product_id)`
- `order_items_warranty_policy_fk` (FOREIGN KEY): `FOREIGN KEY (warranty_policy_id) REFERENCES nova.warranty_policies(id)`
- `order_items_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `order_items_id_order_uk` (UNIQUE): `UNIQUE (id, order_id)`
- `order_items_id_variant_uk` (UNIQUE): `UNIQUE (id, variant_id)`
- `order_items_order_variant_uk` (UNIQUE): `UNIQUE (order_id, variant_id)`

**Index bổ sung:**

- `order_items_product_idx`: `INDEX order_items_product_idx USING btree (product_id)`
- `order_items_source_bundle_idx`: `INDEX order_items_source_bundle_idx USING btree (source_bundle_id) WHERE (source_bundle_id IS NOT NULL)`
- `order_items_variant_idx`: `INDEX order_items_variant_idx USING btree (variant_id)`
- `order_items_warranty_policy_idx`: `INDEX order_items_warranty_policy_idx USING btree (warranty_policy_id) WHERE (warranty_policy_id IS NOT NULL)`

**Trigger:** `order_items_guard`, `order_items_totals_match`

### order_status_transitions

**Mục đích & vòng đời dữ liệu:** Transition matrix of the order lifecycle. A status change not listed here is rejected by trigger.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `from_status` | character varying(24) | NO |  | PK UK IX |  | CONFIRMED |
| `to_status` | character varying(24) | NO |  | PK UK IX |  | CANCELLED |
| `actor_scope` | character varying(20) | NO |  | CK | Who may trigger it (enforced by the backend; documentation for the DB). | STAFF |
| `description` | character varying(200) | NO |  |  | Mô tả cho người dùng/nhân viên. | Hủy sau xác nhận (khách yêu cầu, hết hàng...) |

**Ràng buộc:**

- `order_status_transitions_actor_ck` (CHECK): `CHECK (((actor_scope)::text = ANY ((ARRAY['STAFF'::character varying, 'CUSTOMER_OR_STAFF'::character varying, 'SYSTEM_OR_STAFF'::character varying])::text[])))`
- `order_status_transitions_pk` (PRIMARY KEY): `PRIMARY KEY (from_status, to_status)`

### order_status_history

**Mục đích & vòng đời dữ liệu:** Append-only timeline of every order status change, written by trigger (cannot be skipped or edited). Retained with the order.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_id` | bigint | NO |  | IX FK→orders | Tham chiếu orders. | 1 |
| `from_status` | character varying(24) | YES |  |  |  | PENDING_CONFIRMATION |
| `to_status` | character varying(24) | NO |  |  |  | PENDING_CONFIRMATION |
| `changed_at` | timestamp with time zone | NO |  | IX |  | 2026-09-01T05:00:00+00:00 |
| `changed_by` | bigint | YES |  | IX FK→users | Acting user from SET LOCAL nova.actor_user_id; NULL = system job. | 12 |
| `note` | character varying(500) | YES |  |  | Ghi chú. |  |
| `recorded_at` | timestamp with time zone | NO | now() |  |  | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `order_status_history_changed_by_fk` (FOREIGN KEY): `FOREIGN KEY (changed_by) REFERENCES nova.users(id)`
- `order_status_history_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `order_status_history_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `order_status_history_changed_by_idx`: `INDEX order_status_history_changed_by_idx USING btree (changed_by) WHERE (changed_by IS NOT NULL)`
- `order_status_history_order_idx`: `INDEX order_status_history_order_idx USING btree (order_id, changed_at)`

**Trigger:** `order_status_history_append_only`

### order_discounts

**Mục đích & vòng đời dữ liệu:** Voucher redemptions per order (= "voucher usage"). Max one voucher per target per order. The amount is history and never changes; voucher_released_at returns the usage slot when the order is cancelled.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_id` | bigint | NO |  | UK FK→orders IX | Tham chiếu orders. | 6 |
| `voucher_id` | bigint | NO |  | UK FK→vouchers IX | Tham chiếu vouchers. | 2 |
| `target` | character varying(16) | NO |  | UK CK IX |  | MERCHANDISE |
| `voucher_code` | character varying(32) | NO |  |  | Snapshot of the code at checkout. | GIAM10 |
| `amount` | bigint | NO |  | CK |  | 55700 |
| `voucher_released_at` | timestamp with time zone | YES |  |  | Set when the order is cancelled; the voucher can then be used again (used_count decremented). | 2026-10-06T06:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-13T14:00:00+00:00 |

**Ràng buộc:**

- `order_discounts_amount_ck` (CHECK): `CHECK ((amount > 0))`
- `order_discounts_target_ck` (CHECK): `CHECK (((target)::text = ANY ((ARRAY['MERCHANDISE'::character varying, 'SHIPPING'::character varying])::text[])))`
- `order_discounts_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `order_discounts_voucher_fk` (FOREIGN KEY): `FOREIGN KEY (voucher_id) REFERENCES nova.vouchers(id)`
- `order_discounts_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `order_discounts_order_target_uk` (UNIQUE): `UNIQUE (order_id, target)`
- `order_discounts_order_voucher_uk` (UNIQUE): `UNIQUE (order_id, voucher_id)`

**Index bổ sung:**

- `order_discounts_voucher_idx`: `INDEX order_discounts_voucher_idx USING btree (voucher_id) WHERE (voucher_released_at IS NULL)`

**Trigger:** `order_discounts_redeem`, `order_discounts_release`, `order_discounts_totals_match`

## G. Payment & Refund

### payments

**Mục đích & vòng đời dữ liệu:** Payment attempts. INITIATED → PENDING → SUCCEEDED \| FAILED \| CANCELLED \| EXPIRED. COD: PENDING until cash is collected. Never deleted (financial record).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `payment_code` | character varying(32) | NO | nova.make_document_code('PAY'::text, nextval('nova.payment_code_seq'::regclass)) | UK IX |  | PAY-261202-000001 |
| `order_id` | bigint | NO |  | UK FK→orders IX | Tham chiếu orders. | 1 |
| `method` | character varying(24) | NO |  | UK FK→orders CK IX | Tham chiếu orders. | COD |
| `amount` | bigint | NO |  | CK | Amount to collect (VND) = orders.total_amount at the time of the attempt. | 620000 |
| `status` | character varying(16) | NO | 'INITIATED'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | SUCCEEDED |
| `idempotency_key` | uuid | NO |  | UK IX | Key sent to the provider / used by the backend so a retried "pay" request never creates a second attempt. | 67a60713-2606-4c77-baea-7182e16d2d42 |
| `provider_reference` | character varying(100) | YES |  | UK CK IX | Transaction id from the bank/gateway; UNIQUE per method so one external transaction is recorded once (BR-PAY-001). | BANKREF00000005 |
| `refunded_amount` | bigint | NO | 0 | CK | Σ refunds not FAILED/CANCELLED (trigger-maintained). CHECK ≤ amount (BR-PAY-003). | 0 |
| `failure_code` | character varying(60) | YES |  |  |  | INSUFFICIENT_FUNDS |
| `failure_message` | character varying(500) | YES |  |  |  | Ngân hàng từ chối (minh họa) |
| `initiated_at` | timestamp with time zone | NO | now() |  |  | 2026-09-01T05:00:00+00:00 |
| `succeeded_at` | timestamp with time zone | YES |  | CK IX |  | 2026-09-04T06:00:00+00:00 |
| `failed_at` | timestamp with time zone | YES |  |  |  | 2026-12-01T02:20:00+00:00 |
| `expires_at` | timestamp with time zone | YES |  |  |  | 2026-12-02T02:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-01T05:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `payments_amount_ck` (CHECK): `CHECK ((amount > 0))`
- `payments_method_ck` (CHECK): `CHECK (((method)::text = ANY ((ARRAY['COD'::character varying, 'BANK_TRANSFER'::character varying, 'SANDBOX_GATEWAY'::character varying])::text[])))`
- `payments_refund_only_succeeded_ck` (CHECK): `CHECK ((((status)::text = 'SUCCEEDED'::text) OR (refunded_amount = 0)))`
- `payments_refunded_ck` (CHECK): `CHECK (((refunded_amount >= 0) AND (refunded_amount <= amount)))`
- `payments_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['INITIATED'::character varying, 'PENDING'::character varying, 'SUCCEEDED'::character varying, 'FAILED'::character varying, 'CANCELLED'::character varying, 'EXPIRED'::character varying])::text[])))`
- `payments_succeeded_ck` (CHECK): `CHECK ((((status)::text = 'SUCCEEDED'::text) = (succeeded_at IS NOT NULL)))`
- `payments_succeeded_reference_ck` (CHECK): `CHECK ((((status)::text <> 'SUCCEEDED'::text) OR ((method)::text = 'COD'::text) OR (provider_reference IS NOT NULL)))`
- `payments_order_method_fk` (FOREIGN KEY): `FOREIGN KEY (order_id, method) REFERENCES nova.orders(id, payment_method)`
- `payments_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `payments_code_uk` (UNIQUE): `UNIQUE (payment_code)`
- `payments_id_order_uk` (UNIQUE): `UNIQUE (id, order_id)`
- `payments_idempotency_uk` (UNIQUE): `UNIQUE (idempotency_key)`
- `payments_provider_reference_uk` (UNIQUE): `UNIQUE (method, provider_reference)`

**Index bổ sung:**

- `payments_one_open_attempt_per_order_uk`: `UNIQUE INDEX payments_one_open_attempt_per_order_uk USING btree (order_id) WHERE ((status)::text = ANY ((ARRAY['INITIATED'::character varying, 'PENDING'::character varying])::text[]))`
- `payments_one_succeeded_per_order_uk`: `UNIQUE INDEX payments_one_succeeded_per_order_uk USING btree (order_id) WHERE ((status)::text = 'SUCCEEDED'::text)`
- `payments_order_idx`: `INDEX payments_order_idx USING btree (order_id)`
- `payments_succeeded_at_idx`: `INDEX payments_succeeded_at_idx USING btree (succeeded_at) WHERE ((status)::text = 'SUCCEEDED'::text)`

**Trigger:** `payments_guard`, `payments_no_delete`, `payments_refresh_order`, `payments_set_updated_at`

### payment_events

**Mục đích & vòng đời dữ liệu:** Inbox of provider webhooks/IPN. INSERT ... ON CONFLICT (method, provider_event_id) DO NOTHING makes re-delivered webhooks harmless (BR-PAY-004). Kept 2 years then purged.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `method` | character varying(24) | NO |  | UK CK IX |  | BANK_TRANSFER |
| `provider_event_id` | character varying(100) | NO |  | UK IX |  | EVT-BANKREF00000005 |
| `payment_id` | bigint | YES |  | IX FK→payments | Tham chiếu payments. | 5 |
| `event_type` | character varying(60) | NO |  |  |  | payment.succeeded |
| `payload` | jsonb | NO |  | CK | Sanitised provider payload (no card/OTP data). | {"amount": 229000, "sample": true, "currency": "VND", "refer… |
| `signature_valid` | boolean | NO |  |  |  | true |
| `processing_status` | character varying(16) | NO | 'RECEIVED'::character varying | CK |  | PROCESSED |
| `processing_error` | character varying(500) | YES |  |  |  |  |
| `received_at` | timestamp with time zone | NO | now() | IX |  | 2026-09-11T03:12:00+00:00 |
| `processed_at` | timestamp with time zone | YES |  |  |  | 2026-09-11T03:12:02+00:00 |

**Ràng buộc:**

- `payment_events_method_ck` (CHECK): `CHECK (((method)::text = ANY ((ARRAY['BANK_TRANSFER'::character varying, 'SANDBOX_GATEWAY'::character varying])::text[])))`
- `payment_events_no_card_data_ck` (CHECK): `CHECK ((NOT (payload ?\| ARRAY['card_number'::text, 'pan'::text, 'cvv'::text, 'cvc'::text, 'otp'::text, 'pin'::text, 'password'::text])))`
- `payment_events_payload_object_ck` (CHECK): `CHECK ((jsonb_typeof(payload) = 'object'::text))`
- `payment_events_processing_status_ck` (CHECK): `CHECK (((processing_status)::text = ANY ((ARRAY['RECEIVED'::character varying, 'PROCESSED'::character varying, 'IGNORED'::character varying, 'FAILED'::character varying])::text[])))`
- `payment_events_payment_fk` (FOREIGN KEY): `FOREIGN KEY (payment_id) REFERENCES nova.payments(id)`
- `payment_events_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `payment_events_provider_event_uk` (UNIQUE): `UNIQUE (method, provider_event_id)`

**Index bổ sung:**

- `payment_events_payment_idx`: `INDEX payment_events_payment_idx USING btree (payment_id) WHERE (payment_id IS NOT NULL)`
- `payment_events_unprocessed_idx`: `INDEX payment_events_unprocessed_idx USING btree (received_at) WHERE ((processing_status)::text = 'RECEIVED'::text)`

### refunds

**Mục đích & vòng đời dữ liệu:** Money returned to the customer for a successful payment (cancellation after payment, return). PENDING → SUCCEEDED \| FAILED \| CANCELLED. Never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `refund_code` | character varying(32) | NO | nova.make_document_code('RF'::text, nextval('nova.refund_code_seq'::regclass)) | UK IX |  | RF-261202-000001 |
| `payment_id` | bigint | NO |  | IX FK→payments | Tham chiếu payments. | 77 |
| `order_id` | bigint | NO |  | IX FK→payments | Tham chiếu payments. | 77 |
| `return_request_id` | bigint | YES |  | IX FK→return_requests | The return that caused this refund, if any (FK added in V013). | 1 |
| `amount` | bigint | NO |  | CK |  | 1247000 |
| `status` | character varying(16) | NO | 'PENDING'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | SUCCEEDED |
| `reason` | character varying(500) | NO |  |  | Lý do (bắt buộc với thao tác thủ công). | Hoàn tiền do hủy đơn đã thanh toán |
| `idempotency_key` | uuid | NO |  | UK IX |  | b2c7f47c-72f8-42c8-942a-327e695b87fd |
| `provider_reference` | character varying(100) | YES |  | UK IX |  | RFREF00000001 |
| `requested_by` | bigint | YES |  | IX FK→users | Tham chiếu users. | 4 |
| `requested_at` | timestamp with time zone | NO | now() |  |  | 2026-10-30T05:00:00+00:00 |
| `processed_at` | timestamp with time zone | YES |  | CK |  | 2026-10-31T05:00:00+00:00 |
| `failure_message` | character varying(500) | YES |  |  |  |  |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-10-30T05:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `refunds_amount_ck` (CHECK): `CHECK ((amount > 0))`
- `refunds_processed_ck` (CHECK): `CHECK ((((status)::text = 'PENDING'::text) = (processed_at IS NULL)))`
- `refunds_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'SUCCEEDED'::character varying, 'FAILED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `refunds_payment_order_fk` (FOREIGN KEY): `FOREIGN KEY (payment_id, order_id) REFERENCES nova.payments(id, order_id)`
- `refunds_requested_by_fk` (FOREIGN KEY): `FOREIGN KEY (requested_by) REFERENCES nova.users(id)`
- `refunds_return_request_fk` (FOREIGN KEY): `FOREIGN KEY (return_request_id) REFERENCES nova.return_requests(id)`
- `refunds_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `refunds_code_uk` (UNIQUE): `UNIQUE (refund_code)`
- `refunds_idempotency_uk` (UNIQUE): `UNIQUE (idempotency_key)`

**Index bổ sung:**

- `refunds_order_idx`: `INDEX refunds_order_idx USING btree (order_id)`
- `refunds_payment_idx`: `INDEX refunds_payment_idx USING btree (payment_id)`
- `refunds_provider_reference_uk`: `UNIQUE INDEX refunds_provider_reference_uk USING btree (provider_reference) WHERE (provider_reference IS NOT NULL)`
- `refunds_requested_by_idx`: `INDEX refunds_requested_by_idx USING btree (requested_by) WHERE (requested_by IS NOT NULL)`
- `refunds_return_request_idx`: `INDEX refunds_return_request_idx USING btree (return_request_id) WHERE (return_request_id IS NOT NULL)`

**Trigger:** `refunds_apply`, `refunds_refresh_order`, `refunds_set_updated_at`

## H. Shipping

### shipping_providers

**Mục đích & vòng đời dữ liệu:** Carriers (and NOVA_SELF for own delivery in HCMC). Deactivated, not deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | GHN |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | Giao Hàng Nhanh |
| `tracking_url_template` | character varying(300) | YES |  | CK | Public tracking link with {tracking_number} placeholder. | https://donhang.ghn.vn/?order_code={tracking_number} |
| `status` | character varying(16) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `shipping_providers_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z0-9][A-Z0-9_]*$'::text))`
- `shipping_providers_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `shipping_providers_tracking_url_ck` (CHECK): `CHECK (((tracking_url_template IS NULL) OR ((tracking_url_template)::text ~ '^https://.*\{tracking_number\}'::text)))`
- `shipping_providers_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `shipping_providers_code_uk` (UNIQUE): `UNIQUE (code)`

**Trigger:** `shipping_providers_set_updated_at`

### shipments

**Mục đích & vòng đời dữ liệu:** Parcel handed to a carrier. PENDING → PICKED_UP → IN_TRANSIT → DELIVERED; FAILED → IN_TRANSIT (retry) \| RETURNED. Never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `shipment_code` | character varying(32) | NO | nova.make_document_code('SHP'::text, nextval('nova.shipment_code_seq'::regclass)) | UK IX |  | SHP-261202-000001 |
| `order_id` | bigint | NO |  | UK FK→orders IX | Tham chiếu orders. | 1 |
| `provider_id` | bigint | NO |  | UK FK→shipping_providers IX | Tham chiếu shipping_providers. | 2 |
| `tracking_number` | character varying(60) | YES |  | UK IX |  | TRK000000001 |
| `status` | character varying(16) | NO | 'PENDING'::character varying | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | DELIVERED |
| `carrier_fee` | bigint | NO | 0 | CK | What the carrier charges Nova (VND) — a cost, not the fee the customer pays (orders.shipping_fee_amount). | 25000 |
| `cod_amount` | bigint | NO | 0 | CK | Cash the carrier must collect (VND): order total for COD, 0 otherwise. | 620000 |
| `picked_up_at` | timestamp with time zone | YES |  | CK |  | 2026-09-02T06:00:00+00:00 |
| `delivered_at` | timestamp with time zone | YES |  | CK |  | 2026-09-04T06:00:00+00:00 |
| `failed_at` | timestamp with time zone | YES |  |  |  | 2026-11-07T06:00:00+00:00 |
| `returned_at` | timestamp with time zone | YES |  |  |  | 2026-11-09T06:00:00+00:00 |
| `failure_reason` | character varying(300) | YES |  |  |  | Khách không nhận hàng |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-01T12:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `shipments_carrier_fee_ck` (CHECK): `CHECK ((carrier_fee >= 0))`
- `shipments_cod_amount_ck` (CHECK): `CHECK ((cod_amount >= 0))`
- `shipments_delivered_ck` (CHECK): `CHECK ((((status)::text = 'DELIVERED'::text) = (delivered_at IS NOT NULL)))`
- `shipments_picked_up_ck` (CHECK): `CHECK ((((status)::text = ANY ((ARRAY['PENDING'::character varying, 'CANCELLED'::character varying])::text[])) OR (picked_up_at IS NOT NULL)))`
- `shipments_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PICKED_UP'::character varying, 'IN_TRANSIT'::character varying, 'DELIVERED'::character varying, 'FAILED'::character varying, 'RETURNED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `shipments_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `shipments_provider_fk` (FOREIGN KEY): `FOREIGN KEY (provider_id) REFERENCES nova.shipping_providers(id)`
- `shipments_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `shipments_code_uk` (UNIQUE): `UNIQUE (shipment_code)`
- `shipments_tracking_uk` (UNIQUE): `UNIQUE (provider_id, tracking_number)`

**Index bổ sung:**

- `shipments_one_active_per_order_uk`: `UNIQUE INDEX shipments_one_active_per_order_uk USING btree (order_id) WHERE ((status)::text <> 'CANCELLED'::text)`
- `shipments_open_idx`: `INDEX shipments_open_idx USING btree (provider_id, status) WHERE ((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PICKED_UP'::character varying, 'IN_TRANSIT'::character varying, 'FAILED'::character varying])::text[]))`
- `shipments_order_idx`: `INDEX shipments_order_idx USING btree (order_id)`

**Trigger:** `shipments_event_insert`, `shipments_event_update`, `shipments_guard`, `shipments_no_delete`, `shipments_set_updated_at`

### shipment_events

**Mục đích & vòng đời dữ liệu:** Append-only tracking timeline (status changes + carrier scan events). external_event_id deduplicates carrier webhooks.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `shipment_id` | bigint | NO |  | UK FK→shipments IX | Tham chiếu shipments. | 1 |
| `status` | character varying(16) | NO |  | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | PENDING |
| `description` | character varying(300) | NO |  |  | Mô tả cho người dùng/nhân viên. | Tạo vận đơn |
| `location` | character varying(160) | YES |  |  |  |  |
| `source` | character varying(16) | NO |  | CK |  | STATUS_CHANGE |
| `external_event_id` | character varying(100) | YES |  | UK IX |  |  |
| `occurred_at` | timestamp with time zone | NO |  | IX |  | 2026-09-01T12:00:00+00:00 |
| `recorded_at` | timestamp with time zone | NO | now() |  |  | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `shipment_events_source_ck` (CHECK): `CHECK (((source)::text = ANY ((ARRAY['STATUS_CHANGE'::character varying, 'CARRIER'::character varying, 'STAFF'::character varying])::text[])))`
- `shipment_events_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'PICKED_UP'::character varying, 'IN_TRANSIT'::character varying, 'DELIVERED'::character varying, 'FAILED'::character varying, 'RETURNED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `shipment_events_shipment_fk` (FOREIGN KEY): `FOREIGN KEY (shipment_id) REFERENCES nova.shipments(id)`
- `shipment_events_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `shipment_events_external_uk` (UNIQUE): `UNIQUE (shipment_id, external_event_id)`

**Index bổ sung:**

- `shipment_events_shipment_idx`: `INDEX shipment_events_shipment_idx USING btree (shipment_id, occurred_at)`

**Trigger:** `shipment_events_append_only`

## I. Promotion

### vouchers

**Mục đích & vòng đời dữ liệu:** Discount codes. DRAFT → ACTIVE ↔ PAUSED → ENDED. Never deleted once used (orders reference them).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Code typed by the customer, upper-case A–Z/0–9, e.g. NOVASV50. | NOVASV50 |
| `name` | character varying(160) | NO |  |  | Tên hiển thị. | Sinh viên giảm 50K |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Giảm 50.000đ cho đơn từ 400.000đ |
| `target` | character varying(16) | NO | 'MERCHANDISE'::character varying | CK | MERCHANDISE = discount on goods subtotal; SHIPPING = discount on shipping fee. | MERCHANDISE |
| `discount_type` | character varying(16) | NO |  | CK |  | FIXED_AMOUNT |
| `discount_value` | bigint | NO |  | CK | FIXED_AMOUNT: VND. PERCENTAGE: whole percent 1–100. | 50000 |
| `max_discount_amount` | bigint | YES |  | CK | Cap in VND (required for PERCENTAGE). | 100000 |
| `min_order_amount` | bigint | NO | 0 | CK | Minimum merchandise subtotal (VND) to apply the voucher. | 400000 |
| `starts_at` | timestamp with time zone | NO |  | CK |  | 2026-08-14T17:00:00+00:00 |
| `ends_at` | timestamp with time zone | NO |  | CK IX |  | 2026-12-31T17:00:00+00:00 |
| `usage_limit_total` | integer | YES |  | CK | Total redemptions allowed (NULL = unlimited). | 200 |
| `usage_limit_per_user` | integer | NO | 1 | CK |  | 1 |
| `used_count` | integer | NO | 0 | CK | Active redemptions (maintained by trigger on order_discounts; released when the order is cancelled). | 2 |
| `status` | character varying(16) | NO | 'DRAFT'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_by` | bigint | YES |  | FK→users | Tham chiếu users. | 1 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-08-14T03:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `vouchers_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z0-9]{4,32}$'::text))`
- `vouchers_discount_type_ck` (CHECK): `CHECK (((discount_type)::text = ANY ((ARRAY['FIXED_AMOUNT'::character varying, 'PERCENTAGE'::character varying])::text[])))`
- `vouchers_discount_value_ck` (CHECK): `CHECK (((((discount_type)::text = 'FIXED_AMOUNT'::text) AND (discount_value > 0)) OR (((discount_type)::text = 'PERCENTAGE'::text) AND ((discount_value >= 1) AND (discount_value <= 100)))))`
- `vouchers_max_discount_ck` (CHECK): `CHECK (((max_discount_amount IS NULL) OR (max_discount_amount > 0)))`
- `vouchers_min_order_ck` (CHECK): `CHECK ((min_order_amount >= 0))`
- `vouchers_percentage_cap_ck` (CHECK): `CHECK ((((discount_type)::text <> 'PERCENTAGE'::text) OR (max_discount_amount IS NOT NULL)))`
- `vouchers_period_ck` (CHECK): `CHECK ((ends_at > starts_at))`
- `vouchers_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'ACTIVE'::character varying, 'PAUSED'::character varying, 'ENDED'::character varying])::text[])))`
- `vouchers_target_ck` (CHECK): `CHECK (((target)::text = ANY ((ARRAY['MERCHANDISE'::character varying, 'SHIPPING'::character varying])::text[])))`
- `vouchers_usage_limit_per_user_ck` (CHECK): `CHECK ((usage_limit_per_user > 0))`
- `vouchers_usage_limit_total_ck` (CHECK): `CHECK (((usage_limit_total IS NULL) OR (usage_limit_total > 0)))`
- `vouchers_used_count_ck` (CHECK): `CHECK (((used_count >= 0) AND ((usage_limit_total IS NULL) OR (used_count <= usage_limit_total))))`
- `vouchers_created_by_fk` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES nova.users(id)`
- `vouchers_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `vouchers_code_uk` (UNIQUE): `UNIQUE (code)`

**Index bổ sung:**

- `vouchers_active_period_idx`: `INDEX vouchers_active_period_idx USING btree (ends_at) WHERE ((status)::text = 'ACTIVE'::text)`

**Trigger:** `vouchers_set_updated_at`

## J. Nova Picks

### usage_scenarios

**Mục đích & vòng đời dữ liệu:** Needs a customer shops for: STUDY_DESK, REMOTE_WORK, GIFT, ON_THE_GO... Reference data.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | STUDY_DESK |
| `name` | character varying(120) | NO |  |  | Tên hiển thị. | Góc học tập |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Setup bàn học gọn gàng, đủ dùng cho sinh viên |
| `sort_order` | integer | NO | 0 |  | Thứ tự hiển thị (nhỏ trước). | 1 |

**Ràng buộc:**

- `usage_scenarios_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z][A-Z_]*$'::text))`
- `usage_scenarios_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `usage_scenarios_code_uk` (UNIQUE): `UNIQUE (code)`

### collections

**Mục đích & vòng đời dữ liệu:** Curated product lists for browsing, e.g. "Quà tặng sinh viên dưới 300k". Can be hard-deleted (no transactional references).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `slug` | character varying(140) | NO |  | UK CK IX | Khóa URL duy nhất (chữ thường, gạch nối). | setup-ban-hoc-pastel |
| `name` | character varying(160) | NO |  |  | Tên hiển thị. | Setup bàn học tông pastel |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Màu dịu mắt cho góc học tập |
| `usage_scenario_id` | bigint | YES |  | IX FK→usage_scenarios | Tham chiếu usage_scenarios. | 1 |
| `budget_max_amount` | bigint | YES |  | CK | Budget label used for filtering (VND), e.g. 300000. | 300000 |
| `status` | character varying(16) | NO | 'DRAFT'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `sort_order` | integer | NO | 0 |  | Thứ tự hiển thị (nhỏ trước). | 2 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-12-01T20:01:14.237993+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |

**Ràng buộc:**

- `collections_budget_ck` (CHECK): `CHECK (((budget_max_amount IS NULL) OR (budget_max_amount > 0)))`
- `collections_slug_format_ck` (CHECK): `CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `collections_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))`
- `collections_scenario_fk` (FOREIGN KEY): `FOREIGN KEY (usage_scenario_id) REFERENCES nova.usage_scenarios(id)`
- `collections_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `collections_slug_uk` (UNIQUE): `UNIQUE (slug)`

**Index bổ sung:**

- `collections_scenario_idx`: `INDEX collections_scenario_idx USING btree (usage_scenario_id)`

**Trigger:** `collections_set_updated_at`

### collection_items

**Mục đích & vòng đời dữ liệu:** N–N: products in a collection, with display order. Deleted together with the collection.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `collection_id` | bigint | NO |  | PK FK→collections UK IX | Tham chiếu collections. | 1 |
| `product_id` | bigint | NO |  | PK FK→products UK IX | Tham chiếu products. | 29 |
| `sort_order` | integer | NO | 0 |  | Thứ tự hiển thị (nhỏ trước). | 4 |
| `note` | character varying(200) | YES |  |  | Ghi chú. |  |

**Ràng buộc:**

- `collection_items_collection_fk` (FOREIGN KEY): `FOREIGN KEY (collection_id) REFERENCES nova.collections(id) ON DELETE CASCADE`
- `collection_items_product_fk` (FOREIGN KEY): `FOREIGN KEY (product_id) REFERENCES nova.products(id)`
- `collection_items_pk` (PRIMARY KEY): `PRIMARY KEY (collection_id, product_id)`

**Index bổ sung:**

- `collection_items_product_idx`: `INDEX collection_items_product_idx USING btree (product_id)`

### bundles

**Mục đích & vòng đời dữ liệu:** Nova Picks combos: 2–6 SKUs for one need and budget, configured by staff. Customers may drop optional items. Archived, not deleted, once referenced by orders.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `code` | character varying(32) | NO |  | UK CK IX | Mã nghiệp vụ duy nhất, ổn định. | PICK-STUDY-500 |
| `slug` | character varying(140) | NO |  | UK CK IX | Khóa URL duy nhất (chữ thường, gạch nối). | goc-hoc-tap-duoi-500k |
| `name` | character varying(160) | NO |  |  | Tên hiển thị. | Góc học tập dưới 500K |
| `description` | text | YES |  |  | Mô tả cho người dùng/nhân viên. | Lót chuột lớn, giá đỡ điện thoại, dây gọn cáp |
| `usage_scenario_id` | bigint | NO |  | IX FK→usage_scenarios | Tham chiếu usage_scenarios. | 1 |
| `budget_max_amount` | bigint | YES |  | CK IX | Target budget shown to the customer (VND). The real total is computed from current SKU prices. | 500000 |
| `status` | character varying(16) | NO | 'DRAFT'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `created_by` | bigint | YES |  | FK→users | Tham chiếu users. | 1 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-01T02:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `bundles_budget_ck` (CHECK): `CHECK (((budget_max_amount IS NULL) OR (budget_max_amount > 0)))`
- `bundles_code_format_ck` (CHECK): `CHECK (((code)::text ~ '^[A-Z0-9][A-Z0-9-]*$'::text))`
- `bundles_slug_format_ck` (CHECK): `CHECK (((slug)::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `bundles_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'ACTIVE'::character varying, 'INACTIVE'::character varying, 'ARCHIVED'::character varying])::text[])))`
- `bundles_created_by_fk` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES nova.users(id)`
- `bundles_scenario_fk` (FOREIGN KEY): `FOREIGN KEY (usage_scenario_id) REFERENCES nova.usage_scenarios(id)`
- `bundles_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `bundles_code_uk` (UNIQUE): `UNIQUE (code)`
- `bundles_slug_uk` (UNIQUE): `UNIQUE (slug)`

**Index bổ sung:**

- `bundles_scenario_budget_idx`: `INDEX bundles_scenario_budget_idx USING btree (usage_scenario_id, budget_max_amount) WHERE ((status)::text = 'ACTIVE'::text)`

**Trigger:** `bundles_set_updated_at`

### bundle_items

**Mục đích & vòng đời dữ liệu:** SKUs of a combo with quantity; is_optional = customer can remove it and still buy the rest.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `bundle_id` | bigint | NO |  | PK FK→bundles UK IX | Tham chiếu bundles. | 1 |
| `variant_id` | bigint | NO |  | PK FK→product_variants UK IX | Tham chiếu product_variants. | 24 |
| `quantity` | integer | NO | 1 | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `is_optional` | boolean | NO | false |  |  | false |
| `sort_order` | integer | NO | 0 |  | Thứ tự hiển thị (nhỏ trước). | 2 |
| `note` | character varying(200) | YES |  |  | Why this item is in the combo, e.g. "Giữ dây sạc gọn gàng". | Xem bài giảng trên điện thoại ngang tầm mắt |

**Ràng buộc:**

- `bundle_items_quantity_ck` (CHECK): `CHECK (((quantity >= 1) AND (quantity <= 10)))`
- `bundle_items_bundle_fk` (FOREIGN KEY): `FOREIGN KEY (bundle_id) REFERENCES nova.bundles(id)`
- `bundle_items_variant_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id) REFERENCES nova.product_variants(id)`
- `bundle_items_pk` (PRIMARY KEY): `PRIMARY KEY (bundle_id, variant_id)`

**Index bổ sung:**

- `bundle_items_variant_idx`: `INDEX bundle_items_variant_idx USING btree (variant_id)`

## K. Nova Care

### support_tickets

**Mục đích & vòng đời dữ liệu:** Customer support cases (optionally tied to an order line). OPEN → IN_PROGRESS ↔ WAITING_CUSTOMER → RESOLVED → CLOSED. Kept with the order history.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `ticket_code` | character varying(32) | NO | nova.make_document_code('TKT'::text, nextval('nova.ticket_code_seq'::regclass)) | UK IX |  | TKT-261202-000001 |
| `customer_id` | bigint | NO |  | IX FK→users | Tham chiếu users. | 14 |
| `order_id` | bigint | YES |  | CK FK→orders/order_items IX | Tham chiếu orders, order_items. | 39 |
| `order_item_id` | bigint | YES |  | CK FK→order_items | Tham chiếu order_items. | 72 |
| `category` | character varying(16) | NO |  | CK |  | RETURN |
| `subject` | character varying(200) | NO |  |  |  | Hub không xuất hình với laptop của tôi |
| `status` | character varying(20) | NO | 'OPEN'::character varying | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | RESOLVED |
| `priority` | character varying(8) | NO | 'NORMAL'::character varying | CK IX |  | NORMAL |
| `assigned_to` | bigint | YES |  | IX FK→users | Tham chiếu users. | 3 |
| `due_at` | timestamp with time zone | YES |  | IX | SLA deadline promised to the customer. | 2026-12-02T16:00:00+00:00 |
| `first_response_at` | timestamp with time zone | YES |  |  | First STAFF_REPLY time (set by trigger) — KPI "phản hồi đầu tiên". | 2026-11-28T18:00:00+00:00 |
| `resolved_at` | timestamp with time zone | YES |  |  |  | 2026-12-01T16:00:00+00:00 |
| `closed_at` | timestamp with time zone | YES |  | CK |  | 2026-12-01T04:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() | IX | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-28T16:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `support_tickets_case_needs_order_ck` (CHECK): `CHECK ((((category)::text <> ALL ((ARRAY['RETURN'::character varying, 'WARRANTY'::character varying])::text[])) OR (order_id IS NOT NULL)))`
- `support_tickets_category_ck` (CHECK): `CHECK (((category)::text = ANY ((ARRAY['GENERAL'::character varying, 'ORDER'::character varying, 'PAYMENT'::character varying, 'SHIPPING'::character varying, 'COMPATIBILITY'::character varying, 'RETURN'::character varying, 'WARRANTY'::character varying])::text[])))`
- `support_tickets_closed_ck` (CHECK): `CHECK ((((status)::text = 'CLOSED'::text) = (closed_at IS NOT NULL)))`
- `support_tickets_order_item_needs_order_ck` (CHECK): `CHECK (((order_item_id IS NULL) OR (order_id IS NOT NULL)))`
- `support_tickets_priority_ck` (CHECK): `CHECK (((priority)::text = ANY ((ARRAY['LOW'::character varying, 'NORMAL'::character varying, 'HIGH'::character varying, 'URGENT'::character varying])::text[])))`
- `support_tickets_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['OPEN'::character varying, 'IN_PROGRESS'::character varying, 'WAITING_CUSTOMER'::character varying, 'RESOLVED'::character varying, 'CLOSED'::character varying])::text[])))`
- `support_tickets_assigned_to_fk` (FOREIGN KEY): `FOREIGN KEY (assigned_to) REFERENCES nova.users(id)`
- `support_tickets_customer_fk` (FOREIGN KEY): `FOREIGN KEY (customer_id) REFERENCES nova.users(id)`
- `support_tickets_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `support_tickets_order_item_fk` (FOREIGN KEY): `FOREIGN KEY (order_item_id, order_id) REFERENCES nova.order_items(id, order_id)`
- `support_tickets_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `support_tickets_code_uk` (UNIQUE): `UNIQUE (ticket_code)`

**Index bổ sung:**

- `support_tickets_assigned_idx`: `INDEX support_tickets_assigned_idx USING btree (assigned_to) WHERE (assigned_to IS NOT NULL)`
- `support_tickets_customer_idx`: `INDEX support_tickets_customer_idx USING btree (customer_id, created_at DESC)`
- `support_tickets_order_idx`: `INDEX support_tickets_order_idx USING btree (order_id) WHERE (order_id IS NOT NULL)`
- `support_tickets_queue_idx`: `INDEX support_tickets_queue_idx USING btree (status, priority, due_at) WHERE ((status)::text <> 'CLOSED'::text)`

**Trigger:** `support_tickets_guard`, `support_tickets_log`, `support_tickets_no_delete`, `support_tickets_set_updated_at`

### support_ticket_messages

**Mục đích & vòng đời dữ liệu:** Append-only ticket thread: customer/staff messages, internal notes and automatic STATUS_CHANGE entries for the ticket, its return request or warranty claim. INTERNAL_NOTE is never shown to customers.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `ticket_id` | bigint | NO |  | IX FK→support_tickets | Tham chiếu support_tickets. | 1 |
| `author_id` | bigint | YES |  | CK FK→users IX | Tham chiếu users. | 14 |
| `message_type` | character varying(20) | NO |  | CK |  | CUSTOMER_MESSAGE |
| `body` | text | NO |  | CK |  | Mình muốn trả sản phẩm này, nhờ Nova hỗ trợ. |
| `created_at` | timestamp with time zone | NO | now() | IX | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-28T16:00:00+00:00 |

**Ràng buộc:**

- `support_ticket_messages_author_ck` (CHECK): `CHECK ((((message_type)::text = ANY ((ARRAY['STATUS_CHANGE'::character varying, 'SYSTEM'::character varying])::text[])) OR (author_id IS NOT NULL)))`
- `support_ticket_messages_body_ck` (CHECK): `CHECK ((length(btrim(body)) > 0))`
- `support_ticket_messages_type_ck` (CHECK): `CHECK (((message_type)::text = ANY ((ARRAY['CUSTOMER_MESSAGE'::character varying, 'STAFF_REPLY'::character varying, 'INTERNAL_NOTE'::character varying, 'STATUS_CHANGE'::character varying, 'SYSTEM'::character varying])::text[])))`
- `support_ticket_messages_author_fk` (FOREIGN KEY): `FOREIGN KEY (author_id) REFERENCES nova.users(id)`
- `support_ticket_messages_ticket_fk` (FOREIGN KEY): `FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets(id)`
- `support_ticket_messages_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `support_ticket_messages_author_idx`: `INDEX support_ticket_messages_author_idx USING btree (author_id) WHERE (author_id IS NOT NULL)`
- `support_ticket_messages_ticket_idx`: `INDEX support_ticket_messages_ticket_idx USING btree (ticket_id, created_at)`

**Trigger:** `support_ticket_messages_append_only`, `support_ticket_messages_first_response`

### warranty_records

**Mục đích & vòng đời dữ liệu:** Warranty entitlement per delivered order line: period computed from delivery date + months snapshotted at purchase. "Expired" is derived (ends_on < today), not stored. VOID when the line is fully returned/refunded.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `warranty_code` | character varying(32) | NO | nova.make_document_code('WR'::text, nextval('nova.warranty_code_seq'::regclass)) | UK IX |  | WR-261202-000001 |
| `order_item_id` | bigint | NO |  | UK FK→order_items IX | Tham chiếu order_items. | 1 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `provider` | character varying(16) | NO |  | CK |  | MANUFACTURER |
| `starts_on` | date | NO |  | CK | Delivery date in Asia/Ho_Chi_Minh. | 2026-09-04 |
| `ends_on` | date | NO |  | CK IX | Last covered day (inclusive) = starts_on + warranty_months - 1 day. | 2028-09-03 |
| `status` | character varying(8) | NO | 'ACTIVE'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | ACTIVE |
| `void_reason` | character varying(200) | YES |  | CK |  |  |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-04T06:00:00+00:00 |

**Ràng buộc:**

- `warranty_records_period_ck` (CHECK): `CHECK ((ends_on >= starts_on))`
- `warranty_records_provider_ck` (CHECK): `CHECK (((provider)::text = ANY ((ARRAY['NOVA'::character varying, 'MANUFACTURER'::character varying, 'DISTRIBUTOR'::character varying])::text[])))`
- `warranty_records_quantity_ck` (CHECK): `CHECK ((quantity > 0))`
- `warranty_records_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'VOID'::character varying])::text[])))`
- `warranty_records_void_ck` (CHECK): `CHECK ((((status)::text = 'VOID'::text) = (void_reason IS NOT NULL)))`
- `warranty_records_order_item_fk` (FOREIGN KEY): `FOREIGN KEY (order_item_id) REFERENCES nova.order_items(id)`
- `warranty_records_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `warranty_records_code_uk` (UNIQUE): `UNIQUE (warranty_code)`
- `warranty_records_order_item_uk` (UNIQUE): `UNIQUE (order_item_id)`

**Index bổ sung:**

- `warranty_records_ends_on_idx`: `INDEX warranty_records_ends_on_idx USING btree (ends_on) WHERE ((status)::text = 'ACTIVE'::text)`

### warranty_claims

**Mục đích & vòng đời dữ liệu:** Warranty service request (repair/replace/refund) against a warranty record, within its period. SUBMITTED → IN_REVIEW → APPROVED → IN_SERVICE → COMPLETED, or REJECTED/CANCELLED. Never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `claim_code` | character varying(32) | NO | nova.make_document_code('WC'::text, nextval('nova.claim_code_seq'::regclass)) | UK IX |  | WC-261202-000001 |
| `warranty_record_id` | bigint | NO |  | IX FK→warranty_records | Tham chiếu warranty_records. | 1 |
| `ticket_id` | bigint | NO |  | UK FK→support_tickets IX | Tham chiếu support_tickets. | 5 |
| `quantity` | integer | NO | 1 | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `issue_description` | text | NO |  |  |  | Mô tả lỗi mẫu cho môi trường phát triển |
| `status` | character varying(16) | NO | 'SUBMITTED'::character varying | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | SUBMITTED |
| `resolution` | character varying(16) | YES |  | CK |  | REPLACE |
| `resolution_note` | text | YES |  | CK |  | Đổi sản phẩm mới cùng mã |
| `submitted_at` | timestamp with time zone | NO | now() |  |  | 2026-09-24T06:00:00+00:00 |
| `decided_at` | timestamp with time zone | YES |  |  |  | 2026-09-28T18:00:00+00:00 |
| `completed_at` | timestamp with time zone | YES |  |  |  | 2026-10-01T18:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-24T06:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `warranty_claims_quantity_ck` (CHECK): `CHECK ((quantity > 0))`
- `warranty_claims_rejection_note_ck` (CHECK): `CHECK ((((status)::text <> 'REJECTED'::text) OR (COALESCE(length(btrim(resolution_note)), 0) > 0)))`
- `warranty_claims_resolution_ck` (CHECK): `CHECK (((resolution IS NULL) OR ((resolution)::text = ANY ((ARRAY['REPAIR'::character varying, 'REPLACE'::character varying, 'REFUND'::character varying])::text[]))))`
- `warranty_claims_resolution_required_ck` (CHECK): `CHECK ((((status)::text <> ALL ((ARRAY['APPROVED'::character varying, 'IN_SERVICE'::character varying, 'COMPLETED'::character varying])::text[])) OR (resolution IS NOT NULL)))`
- `warranty_claims_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['SUBMITTED'::character varying, 'IN_REVIEW'::character varying, 'APPROVED'::character varying, 'IN_SERVICE'::character varying, 'COMPLETED'::character varying, 'REJECTED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `warranty_claims_record_fk` (FOREIGN KEY): `FOREIGN KEY (warranty_record_id) REFERENCES nova.warranty_records(id)`
- `warranty_claims_ticket_fk` (FOREIGN KEY): `FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets(id)`
- `warranty_claims_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `warranty_claims_code_uk` (UNIQUE): `UNIQUE (claim_code)`
- `warranty_claims_ticket_uk` (UNIQUE): `UNIQUE (ticket_id)`

**Index bổ sung:**

- `warranty_claims_open_idx`: `INDEX warranty_claims_open_idx USING btree (status) WHERE ((status)::text = ANY ((ARRAY['SUBMITTED'::character varying, 'IN_REVIEW'::character varying, 'APPROVED'::character varying, 'IN_SERVICE'::character varying])::text[]))`
- `warranty_claims_record_idx`: `INDEX warranty_claims_record_idx USING btree (warranty_record_id)`

**Trigger:** `warranty_claims_guard`, `warranty_claims_log_insert`, `warranty_claims_log_update`, `warranty_claims_no_delete`, `warranty_claims_set_updated_at`

### return_requests

**Mục đích & vòng đời dữ liệu:** Customer request to send goods back. REQUESTED → APPROVED → RECEIVED → COMPLETED, or REJECTED/CANCELLED (claimed quantities are then released). Never deleted.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `return_code` | character varying(32) | NO | nova.make_document_code('RT'::text, nextval('nova.return_code_seq'::regclass)) | UK IX |  | RT-261202-000001 |
| `order_id` | bigint | NO |  | UK FK→orders IX | Tham chiếu orders. | 39 |
| `ticket_id` | bigint | NO |  | UK FK→support_tickets IX | Tham chiếu support_tickets. | 1 |
| `reason_code` | character varying(24) | NO |  | CK | NOT_COMPATIBLE feeds the KPI "tỷ lệ trả do sai tương thích". | NOT_COMPATIBLE |
| `customer_note` | text | YES |  |  |  | Yêu cầu đổi trả mẫu |
| `status` | character varying(16) | NO | 'REQUESTED'::character varying | CK IX | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | COMPLETED |
| `resolution` | character varying(16) | YES |  | CK |  | REFUND |
| `staff_note` | text | YES |  |  |  | Sản phẩm đã qua sử dụng, không thuộc trường hợp đổi trả do đ… |
| `requested_at` | timestamp with time zone | NO | now() | IX |  | 2026-11-28T16:00:00+00:00 |
| `decided_at` | timestamp with time zone | YES |  |  |  | 2026-11-28T19:00:00+00:00 |
| `received_at` | timestamp with time zone | YES |  |  |  | 2026-11-30T16:00:00+00:00 |
| `completed_at` | timestamp with time zone | YES |  |  |  | 2026-12-01T16:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() |  | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-28T16:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `return_requests_reason_ck` (CHECK): `CHECK (((reason_code)::text = ANY ((ARRAY['DEFECTIVE'::character varying, 'WRONG_ITEM'::character varying, 'NOT_COMPATIBLE'::character varying, 'NOT_AS_DESCRIBED'::character varying, 'DAMAGED_IN_TRANSIT'::character varying, 'CHANGED_MIND'::character varying, 'OTHER'::character varying])::text[])))`
- `return_requests_resolution_ck` (CHECK): `CHECK (((resolution IS NULL) OR ((resolution)::text = ANY ((ARRAY['REFUND'::character varying, 'EXCHANGE'::character varying])::text[]))))`
- `return_requests_resolution_required_ck` (CHECK): `CHECK ((((status)::text <> ALL ((ARRAY['APPROVED'::character varying, 'RECEIVED'::character varying, 'COMPLETED'::character varying])::text[])) OR (resolution IS NOT NULL)))`
- `return_requests_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['REQUESTED'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying, 'RECEIVED'::character varying, 'COMPLETED'::character varying, 'CANCELLED'::character varying])::text[])))`
- `return_requests_order_fk` (FOREIGN KEY): `FOREIGN KEY (order_id) REFERENCES nova.orders(id)`
- `return_requests_ticket_fk` (FOREIGN KEY): `FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets(id)`
- `return_requests_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `return_requests_code_uk` (UNIQUE): `UNIQUE (return_code)`
- `return_requests_id_order_uk` (UNIQUE): `UNIQUE (id, order_id)`
- `return_requests_ticket_uk` (UNIQUE): `UNIQUE (ticket_id)`

**Index bổ sung:**

- `return_requests_open_idx`: `INDEX return_requests_open_idx USING btree (status, requested_at) WHERE ((status)::text = ANY ((ARRAY['REQUESTED'::character varying, 'APPROVED'::character varying, 'RECEIVED'::character varying])::text[]))`
- `return_requests_order_idx`: `INDEX return_requests_order_idx USING btree (order_id)`

**Trigger:** `return_requests_after_insert`, `return_requests_after_status`, `return_requests_guard`, `return_requests_no_delete`, `return_requests_set_updated_at`

### return_request_items

**Mục đích & vòng đời dữ liệu:** Lines and quantities being returned. Σ quantity of open/completed requests per order line ≤ quantity bought (counter order_items.return_claimed_quantity + CHECK).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `return_request_id` | bigint | NO |  | UK FK→return_requests IX | Tham chiếu return_requests. | 1 |
| `order_id` | bigint | NO |  | FK→order_items/return_requests | Redundant copy of the order id, only to enforce with composite FKs that the line belongs to the same order as the request. | 39 |
| `order_item_id` | bigint | NO |  | UK FK→order_items IX | Tham chiếu order_items. | 72 |
| `quantity` | integer | NO |  | CK | Số lượng (đơn vị sản phẩm). | 1 |
| `item_condition` | character varying(16) | YES |  | CK |  | OPENED_GOOD |
| `restock_decision` | character varying(16) | NO | 'PENDING'::character varying | CK | After inspection: RESTOCK (back to sellable stock via RETURN_RESTOCK movement) or WRITE_OFF. | RESTOCK |

**Ràng buộc:**

- `return_request_items_condition_ck` (CHECK): `CHECK (((item_condition IS NULL) OR ((item_condition)::text = ANY ((ARRAY['UNOPENED'::character varying, 'OPENED_GOOD'::character varying, 'DEFECTIVE'::character varying, 'DAMAGED'::character varying])::text[]))))`
- `return_request_items_no_restock_defective_ck` (CHECK): `CHECK ((((restock_decision)::text <> 'RESTOCK'::text) OR ((item_condition)::text = ANY ((ARRAY['UNOPENED'::character varying, 'OPENED_GOOD'::character varying])::text[]))))`
- `return_request_items_quantity_ck` (CHECK): `CHECK ((quantity > 0))`
- `return_request_items_restock_ck` (CHECK): `CHECK (((restock_decision)::text = ANY ((ARRAY['PENDING'::character varying, 'RESTOCK'::character varying, 'WRITE_OFF'::character varying])::text[])))`
- `return_request_items_order_item_fk` (FOREIGN KEY): `FOREIGN KEY (order_item_id, order_id) REFERENCES nova.order_items(id, order_id)`
- `return_request_items_request_fk` (FOREIGN KEY): `FOREIGN KEY (return_request_id, order_id) REFERENCES nova.return_requests(id, order_id)`
- `return_request_items_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `return_request_items_request_line_uk` (UNIQUE): `UNIQUE (return_request_id, order_item_id)`

**Index bổ sung:**

- `return_request_items_order_item_idx`: `INDEX return_request_items_order_item_idx USING btree (order_item_id)`

**Trigger:** `return_request_items_guard`

## L. Reviews

### product_reviews

**Mục đích & vòng đời dữ liệu:** Verified-purchase reviews (1 per delivered order line, rating 1–5). PENDING → APPROVED \| REJECTED, APPROVED ↔ HIDDEN. Customers may delete their own review (hard delete).

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `order_item_id` | bigint | NO |  | UK FK→order_items IX | Tham chiếu order_items. | 1 |
| `user_id` | bigint | NO |  | IX FK→users | Author; must be the owner of the order (trigger-checked). | 12 |
| `product_id` | bigint | NO |  | IX FK→product_variants | Copied from the order line for fast per-product listing; consistency enforced by composite FKs. | 8 |
| `variant_id` | bigint | NO |  | IX FK→order_items/product_variants | Tham chiếu order_items, product_variants. | 14 |
| `rating` | smallint | NO |  | CK |  | 5 |
| `title` | character varying(120) | YES |  |  |  | Đúng mô tả |
| `content` | text | YES |  | CK |  | [Đánh giá mẫu cho môi trường phát triển] Kích thước đúng như… |
| `status` | character varying(16) | NO | 'PENDING'::character varying | CK | Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng. | APPROVED |
| `moderated_by` | bigint | YES |  | IX FK→users | Tham chiếu users. | 3 |
| `moderated_at` | timestamp with time zone | YES |  | CK |  | 2026-09-09T06:00:00+00:00 |
| `moderation_note` | character varying(300) | YES |  |  |  | Nội dung chứa thông tin liên hệ cá nhân |
| `is_sample` | boolean | NO | false |  | TRUE for demo/seed data. Sample reviews must never be presented as real customer opinions. | true |
| `created_at` | timestamp with time zone | NO | now() | IX | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-08T06:00:00+00:00 |
| `updated_at` | timestamp with time zone | NO | now() |  | Thời điểm cập nhật gần nhất (trigger trg_set_updated_at). | 2026-12-01T20:01:14.237993+00:00 |
| `version` | bigint | NO | 0 |  | Phiên bản optimistic locking (JPA @Version). | 0 |

**Ràng buộc:**

- `product_reviews_content_length_ck` (CHECK): `CHECK (((content IS NULL) OR (length(content) <= 2000)))`
- `product_reviews_moderation_ck` (CHECK): `CHECK ((((status)::text = 'PENDING'::text) OR (moderated_at IS NOT NULL)))`
- `product_reviews_rating_ck` (CHECK): `CHECK (((rating >= 1) AND (rating <= 5)))`
- `product_reviews_status_ck` (CHECK): `CHECK (((status)::text = ANY ((ARRAY['PENDING'::character varying, 'APPROVED'::character varying, 'REJECTED'::character varying, 'HIDDEN'::character varying])::text[])))`
- `product_reviews_moderated_by_fk` (FOREIGN KEY): `FOREIGN KEY (moderated_by) REFERENCES nova.users(id)`
- `product_reviews_order_item_fk` (FOREIGN KEY): `FOREIGN KEY (order_item_id, variant_id) REFERENCES nova.order_items(id, variant_id)`
- `product_reviews_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `product_reviews_variant_product_fk` (FOREIGN KEY): `FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants(id, product_id)`
- `product_reviews_pk` (PRIMARY KEY): `PRIMARY KEY (id)`
- `product_reviews_order_item_uk` (UNIQUE): `UNIQUE (order_item_id)`

**Index bổ sung:**

- `product_reviews_moderated_by_idx`: `INDEX product_reviews_moderated_by_idx USING btree (moderated_by) WHERE (moderated_by IS NOT NULL)`
- `product_reviews_pending_idx`: `INDEX product_reviews_pending_idx USING btree (created_at) WHERE ((status)::text = 'PENDING'::text)`
- `product_reviews_product_approved_idx`: `INDEX product_reviews_product_approved_idx USING btree (product_id, created_at DESC) WHERE ((status)::text = 'APPROVED'::text)`
- `product_reviews_user_idx`: `INDEX product_reviews_user_idx USING btree (user_id)`
- `product_reviews_variant_idx`: `INDEX product_reviews_variant_idx USING btree (variant_id)`

**Trigger:** `product_reviews_set_updated_at`, `product_reviews_verified`

## M. Notifications & Audit

### notifications

**Mục đích & vòng đời dữ liệu:** In-app notifications per user; read status is read_at (1 recipient per row, no separate read table). Hard-deleted after 180 days.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `user_id` | bigint | NO |  | IX FK→users | Tham chiếu users. | 12 |
| `type` | character varying(24) | NO |  | CK |  | ORDER_STATUS |
| `title` | character varying(160) | NO |  |  |  | Giao hàng thành công |
| `body` | character varying(1000) | NO |  |  |  | Đơn ORD-261202-000001 chuyển sang trạng thái DELIVERED. |
| `reference_type` | character varying(24) | YES |  | CK |  | ORDER |
| `reference_code` | character varying(32) | YES |  | CK | Public code of the related document (e.g. ORD-261202-000042) for deep links; never an internal id. | ORD-261202-000001 |
| `read_at` | timestamp with time zone | YES |  | CK |  | 2026-09-04T09:00:00+00:00 |
| `created_at` | timestamp with time zone | NO | now() | CK IX | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-09-04T06:00:00+00:00 |

**Ràng buộc:**

- `notifications_read_ck` (CHECK): `CHECK (((read_at IS NULL) OR (read_at >= created_at)))`
- `notifications_reference_ck` (CHECK): `CHECK (((reference_type IS NULL) = (reference_code IS NULL)))`
- `notifications_reference_type_ck` (CHECK): `CHECK (((reference_type IS NULL) OR ((reference_type)::text = ANY ((ARRAY['ORDER'::character varying, 'PAYMENT'::character varying, 'SHIPMENT'::character varying, 'TICKET'::character varying, 'RETURN'::character varying, 'WARRANTY_CLAIM'::character varying, 'VOUCHER'::character varying])::text[]))))`
- `notifications_type_ck` (CHECK): `CHECK (((type)::text = ANY ((ARRAY['ORDER_STATUS'::character varying, 'PAYMENT'::character varying, 'SHIPPING'::character varying, 'SUPPORT'::character varying, 'WARRANTY'::character varying, 'PROMOTION'::character varying, 'SYSTEM'::character varying])::text[])))`
- `notifications_user_fk` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES nova.users(id)`
- `notifications_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `notifications_user_created_idx`: `INDEX notifications_user_created_idx USING btree (user_id, created_at DESC)`
- `notifications_user_unread_idx`: `INDEX notifications_user_unread_idx USING btree (user_id) WHERE (read_at IS NULL)`

### audit_logs

**Mục đích & vòng đời dữ liệu:** Append-only log of important staff/admin actions (price change, stock adjustment, refund, role grant...). Kept ≥ 2 years. Never contains passwords, tokens or card data.

| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |
|---|---|---|---|---|---|---|
| `id` | bigint | NO | IDENTITY | PK UK IX | Khóa chính nội bộ (bigint identity). Không đưa ra API công khai. | 1 |
| `actor_user_id` | bigint | YES |  | IX FK→users | Tham chiếu users. | 1 |
| `action` | character varying(60) | NO |  | CK | Dotted verb, e.g. product_variant.update_price, user.grant_role. | product_variant.update_price |
| `entity_type` | character varying(40) | NO |  | IX |  | product_variant |
| `entity_id` | bigint | YES |  | IX |  | 35 |
| `changes` | jsonb | NO | '{}'::jsonb | CK | Masked before/after values, e.g. {"price":{"old":390000,"new":350000}}. Secret keys are rejected by CHECK. | {"price": {"new": 890000, "old": 990000}, "compare_at_price"… |
| `ip_address` | inet | YES |  |  |  | 10.0.0.15 |
| `user_agent` | character varying(300) | YES |  |  |  | NovaAdmin/0.1 (demo) |
| `request_id` | character varying(64) | YES |  |  |  | req-demo-1 |
| `created_at` | timestamp with time zone | NO | now() | IX | Thời điểm tạo bản ghi (UTC, timestamptz). | 2026-11-10T02:00:00+00:00 |

**Ràng buộc:**

- `audit_logs_action_format_ck` (CHECK): `CHECK (((action)::text ~ '^[a-z][a-z_]*(\.[a-z_]+)+$'::text))`
- `audit_logs_changes_object_ck` (CHECK): `CHECK ((jsonb_typeof(changes) = 'object'::text))`
- `audit_logs_no_secrets_ck` (CHECK): `CHECK ((NOT ((changes)::text ~* '"(password\|password_hash\|token\|token_hash\|refresh_token\|otp\|cvv\|card_number\|secret)"\s*:'::text)))`
- `audit_logs_actor_fk` (FOREIGN KEY): `FOREIGN KEY (actor_user_id) REFERENCES nova.users(id)`
- `audit_logs_pk` (PRIMARY KEY): `PRIMARY KEY (id)`

**Index bổ sung:**

- `audit_logs_actor_idx`: `INDEX audit_logs_actor_idx USING btree (actor_user_id, created_at DESC) WHERE (actor_user_id IS NOT NULL)`
- `audit_logs_created_brin`: `INDEX audit_logs_created_brin USING brin (created_at)`
- `audit_logs_entity_idx`: `INDEX audit_logs_entity_idx USING btree (entity_type, entity_id, created_at DESC)`

**Trigger:** `audit_logs_append_only`, `audit_logs_no_truncate`

