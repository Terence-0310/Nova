# Schema diff v2 (single vendor) → v3 (multi-vendor marketplace)

> **Sinh tự động** bởi `database/scripts/generate_schema_diff.py` lúc 02.12.2026 22:51, so sánh catalog thật của `nova_test` (Flyway V018, chỉ dùng làm mốc so sánh) với `nova_dev` (V033).
> Bảng KEEP/MODIFY/ADD/DEPRECATE/REMOVE có giải thích nghiệp vụ nằm ở `marketplace-migration-report.md`.

## 1. Tổng quan

| Chỉ số | v2 | v3 | Thay đổi |
|---|---|---|---|
| Bảng | 56 | 73 | +17 |
| Cột | 555 | 802 | +247 |
| Foreign key | 93 | 158 | +65 |
| CHECK | 179 | 254 | +75 |
| UNIQUE constraint | 57 | 93 | +36 |
| Index | 211 | 343 | +132 |
| Trigger | 77 | 128 | +51 |

## 2. Bảng mới (17)

| Bảng | Mục đích (COMMENT ON) | Số cột |
|---|---|---|
| `commission_records` | Commission snapshot of one seller order: rule, rate and base frozen at checkout. PENDING → RECOGNIZED (posted to the ledger on delivery+collection) \| CANCELLED (seller order cancelled before recognition). Later rule changes never touch it; refunds reverse it through ledger entries (reversed_amount). | 11 |
| `commission_rules` | Commission policy (configuration, not code). P0 scopes: PLATFORM_DEFAULT, STORE (a store-specific rule wins). ACTIVE rules never overlap in time per scope (EXCLUDE). Rules are retired, not deleted; past orders keep their snapshot. | 12 |
| `inventories` | Current stock of a store SKU in one of the store's warehouses. Written ONLY by SECURITY DEFINER triggers (ledger + reservations). available = on_hand - reserved, never negative. | 8 |
| `listing_variants` | The real SKU a store sells: its own seller_sku, price, cost and status, mapped to one master variant. Two stores may use the same seller_sku; one store may not use it twice. Never deleted (DISCONTINUED). Order lines snapshot it. | 13 |
| `order_address_snapshots` | Delivery address copied at checkout (1–1 with the parent order, shared by its seller orders). Immutable: never follows later address-book edits. | 7 |
| `payment_allocations` | Share of a parent payment owed to one seller order. PENDING → COLLECTED (online payment succeeded, or COD collected at delivery of that seller order) \| VOIDED (seller order cancelled before collection). Never deleted. | 11 |
| `payouts` | SIMULATED transfer of an approved settlement to the store (no real bank integration, no bank details stored). Σ non-failed payouts ≤ approved amount; idempotency key + external_ref prevent duplicates. Never deleted. | 14 |
| `product_listings` | A store offering a master product (MVP: one listing per store+product). Publicly visible only when moderation_status = APPROVED, listing_status = ACTIVE, store ACTIVE and product ACTIVE (view v_public_listing_variants). Never deleted (DISCONTINUED instead). | 16 |
| `product_moderations` | Append-only decision log of listings: who submitted/approved/rejected/suspended, when and why. Written by trigger on product_listings; cannot be edited. | 11 |
| `seller_ledger_entries` | Append-only payable ledger between Nova and each store (NOT a wallet). event_key makes every posting idempotent; mistakes are corrected with new ADJUSTMENT/reversal entries, never edits. Balance = Σ signed_amount. | 13 |
| `seller_orders` | Part of a checkout fulfilled by ONE store (e.g. NOVA001-A). Own lifecycle (order_status_transitions), own totals, own shipment, payment allocation, commission and ledger. Cancelling it never cancels other stores' seller orders. Never deleted. | 24 |
| `seller_verifications` | KYC/KYB review history of a seller. One row per submitted document; decided once (PENDING → APPROVED \| REJECTED), then immutable. Stores only an opaque reference (vault://...), never document images or ID numbers. | 9 |
| `sellers` | Business entity selling on Nova (individual, household business, company; PLATFORM = Nova-operated legacy store). PENDING → APPROVED \| REJECTED; APPROVED ↔ SUSPENDED. Private data (tax code, contact) — restricted access. Never deleted. | 17 |
| `settlement_items` | Ledger entries included in a settlement (amount snapshot = entry signed_amount). One entry can belong to only one settlement; items can be removed only while the settlement is DRAFT. | 5 |
| `settlements` | Reconciliation period of ONE store: groups eligible ledger entries. DRAFT → APPROVED (amount > 0 frozen) → PAID; DRAFT → CANCELLED. Periods of a store never overlap. Never deleted. | 16 |
| `store_members` | Who may act for a store and with which rights. One row per (store, user); OWNER has all rights; STAFF only the flags granted (finance is off by default). Removed members keep their row (status REMOVED) for audit. | 15 |
| `stores` | Shop front of a seller (a seller may own several). PENDING_REVIEW → ACTIVE \| REJECTED; ACTIVE ↔ SUSPENDED; → CLOSED. Only ACTIVE stores of APPROVED sellers can receive new orders; history and after-sales stay available when suspended. Never deleted. | 16 |

## 3. Bảng bị xóa (0)

Không có. v3 không xóa bảng nào (Expand → Backfill → Validate → Contract; contract phá hủy chưa thực hiện).

## 4. Bảng thay đổi

24 bảng có thay đổi; 32 bảng giữ nguyên hoàn toàn.

Chỉ liệt kê bảng có khác biệt. `+` thêm, `−` bỏ, `~` đổi (kiểu hoặc NULL/NOT NULL).

### account_tokens

- `+` cột `failed_attempts` smallint NOT NULL
- `+` CHECK `account_tokens_failed_attempts_ck`: `CHECK (((failed_attempts >= 0) AND (failed_attempts <= 10)))`
- `+` index `account_tokens_user_purpose_created_idx`

### audit_logs

- `+` cột `store_id` bigint
- `+` FK `audit_logs_store_fk`: `FOREIGN KEY (store_id) REFERENCES nova.stores(id)`
- `+` index `audit_logs_store_idx`

### cart_items

- `+` cột `listing_variant_id` bigint NOT NULL
- `+` FK `cart_items_listing_variant_fk`: `FOREIGN KEY (listing_variant_id) REFERENCES nova.listing_variants(id)`
- `+` UNIQUE `cart_items_cart_listing_variant_uk`: `UNIQUE (cart_id, listing_variant_id)`
- `−` UNIQUE `cart_items_cart_variant_uk`
- `+` index `cart_items_listing_variant_idx`
- `+` trigger `cart_items_a_listing`

### inventory_balances

- `!` bảng đánh dấu: DEPRECATED v3.0 (frozen): v2 stock per master variant. Migrated to inventories by V027 and no longer written. Kept read-only for audit until the contract migration is approved.

### inventory_movements

- `+` cột `store_id` bigint NOT NULL
- `+` cột `inventory_id` bigint NOT NULL
- `+` cột `listing_variant_id` bigint NOT NULL
- `+` cột `operation_key` character varying(120) NOT NULL
- `+` FK `inventory_movements_inventory_fk`: `FOREIGN KEY (inventory_id, store_id) REFERENCES nova.inventories(id, store_id)`
- `+` FK `inventory_movements_inventory_variant_fk`: `FOREIGN KEY (inventory_id, listing_variant_id) REFERENCES nova.inventories(id, listing_variant_id)`
- `+` UNIQUE `inventory_movements_operation_key_uk`: `UNIQUE (operation_key)`
- `+` index `inventory_movements_inventory_idx`
- `+` index `inventory_movements_inventory_store_idx`
- `+` index `inventory_movements_inventory_variant_idx`

### inventory_reservations

- `+` cột `store_id` bigint NOT NULL
- `+` cột `inventory_id` bigint NOT NULL
- `+` FK `inventory_reservations_inventory_fk`: `FOREIGN KEY (inventory_id, store_id) REFERENCES nova.inventories(id, store_id)`
- `+` FK `inventory_reservations_order_item_store_fk`: `FOREIGN KEY (order_item_id, store_id) REFERENCES nova.order_items(id, store_id)`
- `+` index `inventory_reservations_inventory_active_idx`
- `+` index `inventory_reservations_inventory_idx`
- `+` index `inventory_reservations_order_item_store_idx`

### order_discounts

- `+` trigger `order_discounts_a_legacy_only`
- `!` bảng đánh dấu: LEGACY v2 voucher redemptions (kept for history). Closed for new v3 checkouts (no INSERT grant).

### order_items

- `~` cột `unit_cost`: NOT NULL → NULL (deprecated/nullable)
- `+` cột `seller_order_id` bigint NOT NULL
- `+` cột `store_id` bigint NOT NULL
- `+` cột `listing_variant_id` bigint NOT NULL
- `+` cột `seller_sku` character varying(64) NOT NULL
- `+` cột `store_name` character varying(120) NOT NULL
- `+` FK `order_items_listing_variant_fk`: `FOREIGN KEY (listing_variant_id, store_id) REFERENCES nova.listing_variants(id, store_id)`
- `+` FK `order_items_seller_order_fk`: `FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders(id, store_id)`
- `+` FK `order_items_seller_order_parent_fk`: `FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders(id, order_id)`
- `+` UNIQUE `order_items_id_seller_order_uk`: `UNIQUE (id, seller_order_id)`
- `+` UNIQUE `order_items_id_store_uk`: `UNIQUE (id, store_id)`
- `+` UNIQUE `order_items_seller_order_variant_uk`: `UNIQUE (seller_order_id, listing_variant_id)`
- `−` UNIQUE `order_items_order_variant_uk`
- `+` index `order_items_listing_variant_idx`
- `+` index `order_items_order_idx`
- `+` index `order_items_seller_order_parent_idx`
- `+` index `order_items_seller_order_store_idx`

### order_status_history

- `+` cột `seller_order_id` bigint NOT NULL
- `+` FK `order_status_history_seller_order_fk`: `FOREIGN KEY (seller_order_id) REFERENCES nova.seller_orders(id)`
- `+` index `order_status_history_seller_order_idx`

### orders

- `~` cột `recipient_name`: NOT NULL → NULL (deprecated/nullable)
- `!` cột `recipient_name` đánh dấu: DEPRECATED v3.0: address snapshot moved to order_address_snapshots (kept for v2 rows).
- `~` cột `recipient_phone`: NOT NULL → NULL (deprecated/nullable)
- `~` cột `shipping_province`: NOT NULL → NULL (deprecated/nullable)
- `~` cột `shipping_ward`: NOT NULL → NULL (deprecated/nullable)
- `~` cột `shipping_address_line`: NOT NULL → NULL (deprecated/nullable)
- `!` cột `confirmed_at` đánh dấu: DEPRECATED v3.0: milestones are tracked per seller order.
- `−` trigger `orders_create_warranty`
- `−` trigger `orders_history_insert`
- `−` trigger `orders_history_update`
- `−` trigger `orders_lifecycle_effects`
- `−` trigger `orders_lifecycle_guard`

### payments

- `−` CHECK `payments_refund_only_succeeded_ck`
- `+` trigger `payments_allocations_follow`
- `+` trigger `payments_allocations_match`

### product_reviews

- `!` bảng đánh dấu: P1 (existing): verified-purchase reviews, 1 per delivered order line. Verified against the seller order status in v3.

### product_variants

- `~` cột `price`: NOT NULL → NULL (deprecated/nullable)
- `!` cột `price` đánh dấu: DEPRECATED v3.0: legacy single-vendor price. Transaction prices come from listing_variants.price_vnd. Kept for v2 history; contract planned after Phase 02.
- `!` cột `compare_at_price` đánh dấu: DEPRECATED v3.0: see listing_variants.compare_at_price_vnd.
- `~` cột `cost_price`: NOT NULL → NULL (deprecated/nullable)
- `!` cột `cost_price` đánh dấu: DEPRECATED v3.0: seller cost lives in listing_variants.cost_price_vnd (private to the store).

### purchase_receipt_items

- `+` cột `listing_variant_id` bigint NOT NULL
- `+` FK `purchase_receipt_items_listing_variant_fk`: `FOREIGN KEY (listing_variant_id) REFERENCES nova.listing_variants(id)`
- `+` index `purchase_receipt_items_listing_variant_idx`
- `+` trigger `purchase_receipt_items_a_store`

### purchase_receipts

- `+` cột `store_id` bigint NOT NULL
- `+` FK `purchase_receipts_warehouse_store_fk`: `FOREIGN KEY (warehouse_id, store_id) REFERENCES nova.warehouses(id, store_id)`
- `+` index `purchase_receipts_warehouse_store_idx`
- `+` trigger `purchase_receipts_a_store`

### refunds

- `+` cột `payment_allocation_id` bigint NOT NULL
- `+` cột `seller_order_id` bigint NOT NULL
- `+` cột `merchandise_amount` bigint
- `+` CHECK `refunds_merchandise_amount_ck`: `CHECK (((merchandise_amount IS NULL) OR ((merchandise_amount >= 0) AND (merchandise_amount <= amount))))`
- `+` FK `refunds_allocation_fk`: `FOREIGN KEY (payment_allocation_id, seller_order_id) REFERENCES nova.payment_allocations(id, seller_order_id)`
- `+` index `refunds_allocation_idx`
- `+` index `refunds_processed_idx`
- `+` index `refunds_seller_order_idx`
- `+` trigger `refunds_ledger`

### return_request_items

- `+` cột `seller_order_id` bigint NOT NULL
- `+` FK `return_request_items_item_seller_order_fk`: `FOREIGN KEY (order_item_id, seller_order_id) REFERENCES nova.order_items(id, seller_order_id)`
- `+` FK `return_request_items_request_seller_order_fk`: `FOREIGN KEY (return_request_id, seller_order_id) REFERENCES nova.return_requests(id, seller_order_id)`
- `+` index `return_request_items_item_seller_order_idx`
- `+` index `return_request_items_request_seller_order_idx`
- `+` trigger `return_request_items_a_seller_order`
- `+` trigger `return_request_items_qc`

### return_requests

- `+` cột `seller_order_id` bigint NOT NULL
- `+` cột `store_id` bigint NOT NULL
- `+` FK `return_requests_seller_order_fk`: `FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders(id, store_id)`
- `+` FK `return_requests_seller_order_parent_fk`: `FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders(id, order_id)`
- `+` UNIQUE `return_requests_id_seller_order_uk`: `UNIQUE (id, seller_order_id)`
- `+` index `return_requests_seller_order_parent_idx`
- `+` index `return_requests_seller_order_store_idx`

### shipments

- `+` cột `seller_order_id` bigint NOT NULL
- `+` cột `store_id` bigint NOT NULL
- `+` FK `shipments_seller_order_fk`: `FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders(id, store_id)`
- `+` index `shipments_one_active_per_seller_order_uk`
- `+` index `shipments_seller_order_store_idx`
- `−` index `shipments_one_active_per_order_uk`

### support_ticket_messages

- `+` trigger `support_ticket_messages_author`

### support_tickets

- `+` cột `seller_order_id` bigint
- `+` cột `store_id` bigint
- `+` CHECK `support_tickets_store_needs_order_ck`: `CHECK (((seller_order_id IS NULL) = (store_id IS NULL)))`
- `+` FK `support_tickets_item_seller_order_fk`: `FOREIGN KEY (order_item_id, seller_order_id) REFERENCES nova.order_items(id, seller_order_id)`
- `+` FK `support_tickets_seller_order_fk`: `FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders(id, store_id)`
- `+` FK `support_tickets_seller_order_parent_fk`: `FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders(id, order_id)`
- `+` index `support_tickets_item_seller_order_idx`
- `+` index `support_tickets_seller_order_parent_idx`
- `+` index `support_tickets_seller_order_store_idx`
- `+` index `support_tickets_store_queue_idx`

### vouchers

- `!` bảng đánh dấu: P1 / LEGACY v2: platform vouchers of the single-vendor era. New v3 checkouts do not redeem vouchers until the P1 voucher model (seller vs platform funded) is designed.

### warehouses

- `+` cột `store_id` bigint NOT NULL
- `+` FK `warehouses_store_fk`: `FOREIGN KEY (store_id) REFERENCES nova.stores(id)`
- `+` UNIQUE `warehouses_id_store_uk`: `UNIQUE (id, store_id)`
- `+` UNIQUE `warehouses_store_code_uk`: `UNIQUE (store_id, code)`
- `−` UNIQUE `warehouses_code_uk`

### warranty_policies

- `+` cột `store_id` bigint
- `+` FK `warranty_policies_store_fk`: `FOREIGN KEY (store_id) REFERENCES nova.stores(id)`
- `+` UNIQUE `warranty_policies_id_store_uk`: `UNIQUE (id, store_id)`
- `+` index `warranty_policies_store_idx`

