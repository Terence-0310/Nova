# Logical Model & Relational Schema — Nova v3.0 Marketplace

> Phần mô tả do người viết; phần **Relational Schema** bên dưới được **sinh tự động** từ catalog PostgreSQL (`database/scripts/generate_docs.py`), nên luôn khớp database. Template: `database/scripts/templates/logical-model.head.md`.

## 1. Thực thể chính và vai trò

| Thực thể | Bảng | Ghi chú thiết kế |
|---|---|---|
| Người dùng | `users` | Một tài khoản cho cả khách, nhân sự nền tảng và thành viên shop |
| Nhà bán | `sellers` | Pháp nhân/cá nhân bán hàng; `is_platform_operated` cho shop legacy của Nova |
| Shop | `stores` | Mặt tiền bán hàng của nhà bán (MVP: 1 shop / nhà bán, cấu trúc cho phép nhiều) |
| Thành viên shop | `store_members` | Bảng kết hợp user × shop với cờ quyền |
| Sản phẩm chuẩn | `products`, `product_variants` | **Master catalog** do Nova quản lý; Nova Fit gắn vào biến thể chuẩn |
| Listing | `product_listings` | Shop đăng bán một sản phẩm chuẩn (1 listing / shop / sản phẩm), qua kiểm duyệt |
| Offer / SKU của shop | `listing_variants` | Đơn vị bán: seller SKU, giá, giá vốn riêng của shop |
| Tồn kho | `inventories` | Shop × kho × listing variant; thay đổi chỉ qua `inventory_movements` và `inventory_reservations` |
| Đơn cha | `orders` | Một lần checkout của khách, một payment, trạng thái **dẫn xuất** |
| Đơn con | `seller_orders` | Phần của một shop trong đơn cha; vòng đời, vận đơn, hủy, đổi trả riêng |
| Dòng đơn | `order_items` | Snapshot giá/SKU/tên shop/bảo hành; thuộc đúng một đơn con |
| Phân bổ thanh toán | `payment_allocations` | Payment × đơn con: số tiền, trạng thái thu, bộ đếm hoàn |
| Hoa hồng | `commission_rules`, `commission_records` | Quy tắc theo thời gian; snapshot cho mỗi đơn con |
| Sổ công nợ nhà bán | `seller_ledger_entries` | Append-only, mỗi sự kiện một lần (`event_key`) |
| Đối soát & chi trả | `settlements`, `settlement_items`, `payouts` | Kỳ theo shop; chi trả mô phỏng |

## 2. Quan hệ then chốt (cardinality / optionality)

| Quan hệ | Bản số | Ràng buộc thực thi |
|---|---|---|
| seller 1 — N store | bắt buộc phía store | FK `stores.seller_id` NOT NULL |
| store 1 — N store_members N — 1 user | một dòng / (store, user), đúng một OWNER | UNIQUE + partial UNIQUE |
| product 1 — N product_listings N — 1 store | 0..1 listing / (store, product) | UNIQUE (store_id, product_id) |
| product_listing 1 — N listing_variants N — 1 product_variant | biến thể phải thuộc cùng sản phẩm, listing phải cùng shop | FK kép (listing_id, store_id, product_id), (product_variant_id, product_id) |
| listing_variant 1 — N inventories | tồn cùng shop | FK kép (listing_variant_id, store_id) |
| order 1 — N seller_orders | 1..N, tối đa một đơn con / shop / đơn cha | UNIQUE (order_id, store_id); deferred trigger: tổng đơn cha = Σ đơn con |
| seller_order 1 — N order_items | ≥ 1 dòng (kiểm tra lúc COMMIT) | FK kép (seller_order_id, store_id), deferred trigger |
| payment 1 — N payment_allocations N — 1 seller_order | Σ allocation = payment; allocation = tổng đơn con | deferred trigger + FK kép |
| seller_order 1 — 0..1 commission_record | 0 cho shop legacy | UNIQUE seller_order_id |
| seller_ledger_entry 1 — 0..1 settlement_item | một bút toán vào tối đa một kỳ | UNIQUE ledger_entry_id |
| settlement 1 — N payouts | Σ payout thành công ≤ approved | bộ đếm + CHECK |

## 3. Quyết định chuẩn hóa / phi chuẩn hóa có chủ đích

Xem `normalization-report.md`. Tóm tắt: snapshot trên dòng đơn/địa chỉ/hoa hồng (giá trị tại thời điểm giao dịch), bộ đếm (`reserved`, `refunded_amount`, `paid_amount`, `return_claimed_quantity`, `reversed_amount`) được duy trì bằng trigger để kiểm tra bất biến bằng CHECK, `store_id` lặp lại ở bảng con để FK kép chặn liên kết chéo shop.

## Relational Schema (sinh từ catalog)

Ký hiệu: **gạch chân đậm** = khóa chính; `→ bảng` = khóa ngoại; `→ bảng(…)` = **FK kép** (ràng buộc cùng shop/đơn/sản phẩm); `AK` = khóa thay thế (UNIQUE); `?` = cho phép NULL. Cột audit chuẩn (`created_at`, `updated_at`, `version`) được lược bỏ để dễ đọc.

### A. Identity & Store Membership

- **roles**(<ins>**id**</ins>, code, name, description?)
  - AK(code)
- **permissions**(<ins>**id**</ins>, code, description)
  - AK(code)
- **role_permissions**(<ins>**role_id**</ins> → roles, <ins>**permission_id**</ins> → permissions)
- **users**(<ins>**id**</ins>, public_id, email, phone?, password_hash, full_name, date_of_birth?, status, email_verified_at?, failed_login_attempts, locked_until?, last_login_at?, marketing_opt_in, deleted_at?)
  - AK(email); AK(public_id)
- **user_roles**(<ins>**user_id**</ins> → users, <ins>**role_id**</ins> → roles, granted_at, granted_by → users?)
- **addresses**(<ins>**id**</ins>, user_id → users, label?, recipient_name, recipient_phone, province, ward, address_line, is_default, deleted_at?)
- **refresh_tokens**(<ins>**id**</ins>, user_id → users, token_hash, family_id, device_label?, issued_at, expires_at, last_used_at?, revoked_at?, revoke_reason?)
  - AK(token_hash)
- **account_tokens**(<ins>**id**</ins>, user_id → users, purpose, token_hash, expires_at, consumed_at?, failed_attempts)
  - AK(token_hash)
- **sellers**(<ins>**id**</ins>, seller_code, owner_user_id → users?, legal_name, business_type, tax_code?, contact_email, contact_phone?, status, is_platform_operated, approved_at?, approved_by → users?, suspended_at?, status_reason?)
  - AK(seller_code)
- **seller_verifications**(<ins>**id**</ins>, seller_id → sellers, document_type, document_reference, status, submitted_at, reviewed_by → users?, reviewed_at?, decision_reason?)
- **stores**(<ins>**id**</ins>, store_code, seller_id → sellers, name, slug, description?, logo_url?, province?, status, payout_hold_days, approved_at?, approved_by → users?, status_reason?)
  - AK(store_code); AK(slug)
- **store_members**(<ins>**id**</ins>, store_id → stores, user_id → users, role, status, can_manage_listings, can_manage_inventory, can_manage_orders, can_view_finance, can_manage_members, invited_by → users?, joined_at?)
  - AK(store_id, user_id)

### B. Master Catalog & Listing

- **categories**(<ins>**id**</ins>, parent_id → categories?, name, slug, description?, sort_order, status)
  - AK(slug)
- **brands**(<ins>**id**</ins>, name, slug, country?, website_url?, status)
  - AK(slug)
- **warranty_policies**(<ins>**id**</ins>, code, name, provider, duration_months, terms, status, store_id → stores?)
  - AK(code); AK(id, store_id)
- **products**(<ins>**id**</ins>, category_id → categories, brand_id → brands, warranty_policy_id → warranty_policies?, name, slug, short_description?, description?, specifications, status, published_at?)
  - AK(slug)
- **product_variants**(<ins>**id**</ins>, product_id → products, sku, variant_name, option_values, barcode?, price?, compare_at_price?, cost_price?, weight_grams?, status)
  - AK(id, product_id); AK(sku)
- **product_images**(<ins>**id**</ins>, product_id → products, variant_id?, url, alt_text, sort_order, is_primary)
  - (product_id, variant_id) → product_variants
- **product_listings**(<ins>**id**</ins>, listing_code, store_id → stores, product_id → products, title_override?, store_description?, warranty_policy_id → warranty_policies?, handling_days, moderation_status, listing_status, moderation_note?, submitted_at?, approved_at?)
  - AK(listing_code); AK(id, store_id, product_id); AK(store_id, product_id)
- **listing_variants**(<ins>**id**</ins>, store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd, compare_at_price_vnd?, cost_price_vnd?, status)
  - (store_id, listing_id, product_id) → product_listings; (product_id, product_variant_id) → product_variants; AK(id, store_id); AK(listing_id, product_variant_id); AK(store_id, seller_sku)
- **product_moderations**(<ins>**id**</ins>, listing_id → product_listings, store_id → stores, action, from_moderation?, to_moderation, from_listing_status?, to_listing_status, reason?, actor_id → users?, occurred_at)

### C. Nova Fit

- **device_types**(<ins>**id**</ins>, code, name)
  - AK(code)
- **device_models**(<ins>**id**</ins>, brand_id → brands, device_type_id → device_types, name, model_code?, release_year?, specifications, status)
  - AK(brand_id, name)
- **compatibility_standards**(<ins>**id**</ins>, code, name, kind, description?)
  - AK(code)
- **device_model_standards**(<ins>**device_model_id**</ins> → device_models, <ins>**standard_id**</ins> → compatibility_standards, detail?)
- **variant_standards**(<ins>**variant_id**</ins> → product_variants, <ins>**standard_id**</ins> → compatibility_standards, detail?)
- **variant_compatibilities**(<ins>**id**</ins>, variant_id → product_variants, device_model_id → device_models, status, conditions?, source_type, source_url?, source_note?, verified_by → users, verified_at)
  - AK(variant_id, device_model_id)
- **customer_devices**(<ins>**id**</ins>, user_id → users, device_model_id → device_models, nickname?)
  - AK(user_id, device_model_id)

### D. Store Inventory

- **warehouses**(<ins>**id**</ins>, code, name, province, ward, address_line, status, store_id → stores)
  - AK(id, store_id); AK(code, store_id)
- **inventories**(<ins>**id**</ins>, store_id, warehouse_id, listing_variant_id, on_hand, reserved, available?)
  - (store_id, listing_variant_id) → listing_variants; (store_id, warehouse_id) → warehouses; AK(id, store_id); AK(id, listing_variant_id); AK(warehouse_id, listing_variant_id)
- **inventory_balances**(<ins>**warehouse_id**</ins> → warehouses, <ins>**variant_id**</ins> → product_variants, on_hand, reserved, available?)
- **purchase_receipts**(<ins>**id**</ins>, receipt_code, warehouse_id → warehouses, supplier_name, supplier_invoice_no?, status, received_at?, posted_at?, posted_by → users?, note?, created_by → users?, store_id)
  - (warehouse_id, store_id) → warehouses; AK(receipt_code)
- **purchase_receipt_items**(<ins>**id**</ins>, receipt_id → purchase_receipts, variant_id → product_variants, quantity, unit_cost, listing_variant_id → listing_variants)
  - AK(receipt_id, variant_id)
- **inventory_movements**(<ins>**id**</ins>, warehouse_id → warehouses, variant_id → product_variants, movement_type, quantity_delta, on_hand_after, unit_cost?, purchase_receipt_id → purchase_receipts?, reservation_id → inventory_reservations?, return_request_item_id → return_request_items?, shipment_id → shipments?, reason?, occurred_at, recorded_at, created_by → users?, store_id, inventory_id, listing_variant_id, operation_key)
  - (store_id, inventory_id) → inventories; (inventory_id, listing_variant_id) → inventories; AK(operation_key)
- **inventory_reservations**(<ins>**id**</ins>, order_item_id, variant_id, warehouse_id → warehouses, quantity, status, reserved_at, released_at?, consumed_at?, release_reason?, store_id, inventory_id)
  - (store_id, inventory_id) → inventories; (order_item_id, variant_id) → order_items; (order_item_id, store_id) → order_items; AK(order_item_id)

### E. Multi-Vendor Order (cart → parent order → seller orders)

- **carts**(<ins>**id**</ins>, user_id → users)
  - AK(user_id)
- **cart_items**(<ins>**id**</ins>, cart_id → carts, variant_id → product_variants, quantity, source_bundle_id → bundles?, added_at, listing_variant_id → listing_variants)
  - AK(cart_id, listing_variant_id)
- **wishlist_items**(<ins>**user_id**</ins> → users, <ins>**product_id**</ins> → products)
- **orders**(<ins>**id**</ins>, order_code, user_id → users, status, payment_status, payment_method, currency, subtotal_amount, merchandise_discount_amount, shipping_fee_amount, shipping_discount_amount, total_amount, recipient_name?, recipient_phone?, shipping_province?, shipping_ward?, shipping_address_line?, customer_note?, checkout_idempotency_key, checkout_request_hash?, placed_at, status_changed_at, confirmed_at?, packing_at?, shipped_at?, delivered_at?, completed_at?, cancelled_at?, cancelled_by → users?, cancel_reason_code?, cancel_note?)
  - AK(order_code); AK(id, payment_method); AK(user_id, checkout_idempotency_key)
- **seller_orders**(<ins>**id**</ins>, seller_order_code, order_id → orders, store_id → stores, store_name, status, subtotal_amount, discount_amount, shipping_fee_amount, total_amount, placed_at, status_changed_at, confirmed_at?, packing_at?, shipped_at?, delivered_at?, completed_at?, cancelled_at?, cancelled_by → users?, cancel_reason_code?, cancel_note?)
  - AK(seller_order_code); AK(id, order_id); AK(id, store_id); AK(order_id, store_id)
- **order_address_snapshots**(<ins>**order_id**</ins> → orders, recipient_name, recipient_phone, province, ward, address_line)
- **order_items**(<ins>**id**</ins>, order_id → orders, variant_id, product_id, sku, product_name, variant_name, option_values, image_url?, unit_price, unit_cost?, quantity, line_subtotal, discount_amount, line_total, warranty_policy_id → warranty_policies?, warranty_provider?, warranty_months, warranty_terms?, source_bundle_id → bundles?, return_claimed_quantity, seller_order_id, store_id, listing_variant_id, seller_sku, store_name)
  - (store_id, listing_variant_id) → listing_variants; (seller_order_id, store_id) → seller_orders; (order_id, seller_order_id) → seller_orders; (variant_id, product_id) → product_variants; AK(id, order_id); AK(id, seller_order_id); AK(id, store_id); AK(id, variant_id); AK(seller_order_id, listing_variant_id)
- **order_status_transitions**(<ins>**from_status**</ins>, <ins>**to_status**</ins>, actor_scope, description)
- **order_status_history**(<ins>**id**</ins>, order_id → orders, from_status?, to_status, changed_at, changed_by → users?, note?, recorded_at, seller_order_id → seller_orders)
- **vouchers**(<ins>**id**</ins>, code, name, description?, target, discount_type, discount_value, max_discount_amount?, min_order_amount, starts_at, ends_at, usage_limit_total?, usage_limit_per_user, used_count, status, created_by → users?)
  - AK(code)
- **order_discounts**(<ins>**id**</ins>, order_id → orders, voucher_id → vouchers, target, voucher_code, amount, voucher_released_at?)
  - AK(order_id, target); AK(order_id, voucher_id)

### F. Payment Allocation & Refund

- **payments**(<ins>**id**</ins>, payment_code, order_id, method, amount, status, idempotency_key, provider_reference?, refunded_amount, failure_code?, failure_message?, initiated_at, succeeded_at?, failed_at?, expires_at?)
  - (order_id, method) → orders; AK(payment_code); AK(id, order_id); AK(idempotency_key); AK(method, provider_reference)
- **payment_allocations**(<ins>**id**</ins>, payment_id, order_id, seller_order_id, store_id, amount, status, collected_at?, refunded_amount)
  - (payment_id, order_id) → payments; (order_id, seller_order_id) → seller_orders; (seller_order_id, store_id) → seller_orders; AK(id, seller_order_id); AK(payment_id, seller_order_id)
- **payment_events**(<ins>**id**</ins>, method, provider_event_id, payment_id → payments?, event_type, payload, signature_valid, processing_status, processing_error?, received_at, processed_at?)
  - AK(method, provider_event_id)
- **refunds**(<ins>**id**</ins>, refund_code, payment_id, order_id, return_request_id → return_requests?, amount, status, reason, idempotency_key, provider_reference?, requested_by → users?, requested_at, processed_at?, failure_message?, payment_allocation_id, seller_order_id, merchandise_amount?)
  - (payment_allocation_id, seller_order_id) → payment_allocations; (payment_id, order_id) → payments; AK(refund_code); AK(idempotency_key)

### G. Commission & Seller Ledger

- **commission_rules**(<ins>**id**</ins>, rule_code, scope, store_id → stores?, rate_bps, effective_from, effective_to?, status, note?, created_by → users?)
  - AK(rule_code)
- **commission_records**(<ins>**id**</ins>, seller_order_id, store_id, rule_id → commission_rules, rate_bps_snapshot, base_amount, fee_amount, reversed_amount, status, recognized_at?)
  - (seller_order_id, store_id) → seller_orders; AK(id, store_id); AK(seller_order_id)
- **seller_ledger_entries**(<ins>**id**</ins>, store_id → stores, seller_order_id?, entry_type, signed_amount, event_key, commission_record_id?, refund_id → refunds?, description, occurred_at, available_at, created_by → users?)
  - (store_id, commission_record_id) → commission_records; (store_id, seller_order_id) → seller_orders; AK(event_key); AK(id, store_id)

### H. Settlement & Payout

- **settlements**(<ins>**id**</ins>, settlement_code, store_id → stores, period_start, period_end, status, total_amount, approved_amount?, paid_amount, approved_by → users?, approved_at?, paid_at?, created_by → users?)
  - AK(settlement_code); AK(id, store_id)
- **settlement_items**(<ins>**id**</ins>, settlement_id, store_id, ledger_entry_id, amount)
  - (store_id, ledger_entry_id) → seller_ledger_entries; (settlement_id, store_id) → settlements; AK(ledger_entry_id)
- **payouts**(<ins>**id**</ins>, payout_code, settlement_id, store_id, amount, status, idempotency_key, external_ref?, requested_by → users?, requested_at, processed_at?, failure_message?)
  - (settlement_id, store_id) → settlements; AK(payout_code); AK(external_ref); AK(idempotency_key)

### I. Nova Care & Reviews

- **support_tickets**(<ins>**id**</ins>, ticket_code, customer_id → users, order_id → orders?, order_item_id?, category, subject, status, priority, assigned_to → users?, due_at?, first_response_at?, resolved_at?, closed_at?, seller_order_id?, store_id?)
  - (order_item_id, seller_order_id) → order_items; (order_id, order_item_id) → order_items; (seller_order_id, store_id) → seller_orders; (order_id, seller_order_id) → seller_orders; AK(ticket_code)
- **support_ticket_messages**(<ins>**id**</ins>, ticket_id → support_tickets, author_id → users?, message_type, body)
- **warranty_records**(<ins>**id**</ins>, warranty_code, order_item_id → order_items, quantity, provider, starts_on, ends_on, status, void_reason?)
  - AK(warranty_code); AK(order_item_id)
- **warranty_claims**(<ins>**id**</ins>, claim_code, warranty_record_id → warranty_records, ticket_id → support_tickets, quantity, issue_description, status, resolution?, resolution_note?, submitted_at, decided_at?, completed_at?)
  - AK(claim_code); AK(ticket_id)
- **return_requests**(<ins>**id**</ins>, return_code, order_id → orders, ticket_id → support_tickets, reason_code, customer_note?, status, resolution?, staff_note?, requested_at, decided_at?, received_at?, completed_at?, seller_order_id, store_id)
  - (seller_order_id, store_id) → seller_orders; (order_id, seller_order_id) → seller_orders; AK(return_code); AK(id, order_id); AK(id, seller_order_id); AK(ticket_id)
- **return_request_items**(<ins>**id**</ins>, return_request_id, order_id, order_item_id, quantity, item_condition?, restock_decision, seller_order_id)
  - (order_item_id, seller_order_id) → order_items; (order_id, order_item_id) → order_items; (return_request_id, order_id) → return_requests; (return_request_id, seller_order_id) → return_requests; AK(return_request_id, order_item_id)
- **product_reviews**(<ins>**id**</ins>, order_item_id, user_id → users, product_id, variant_id, rating, title?, content?, status, moderated_by → users?, moderated_at?, moderation_note?, is_sample)
  - (order_item_id, variant_id) → order_items; (product_id, variant_id) → product_variants; AK(order_item_id)

### J. Shipping per Seller Order

- **shipping_providers**(<ins>**id**</ins>, code, name, tracking_url_template?, status)
  - AK(code)
- **shipments**(<ins>**id**</ins>, shipment_code, order_id → orders, provider_id → shipping_providers, tracking_number?, status, carrier_fee, cod_amount, picked_up_at?, delivered_at?, failed_at?, returned_at?, failure_reason?, seller_order_id, store_id)
  - (seller_order_id, store_id) → seller_orders; AK(shipment_code); AK(provider_id, tracking_number)
- **shipment_events**(<ins>**id**</ins>, shipment_id → shipments, status, description, location?, source, external_event_id?, occurred_at, recorded_at)
  - AK(shipment_id, external_event_id)

### K. Nova Picks, Notifications & Audit

- **usage_scenarios**(<ins>**id**</ins>, code, name, description?, sort_order)
  - AK(code)
- **collections**(<ins>**id**</ins>, slug, name, description?, usage_scenario_id → usage_scenarios?, budget_max_amount?, status, sort_order)
  - AK(slug)
- **collection_items**(<ins>**collection_id**</ins> → collections, <ins>**product_id**</ins> → products, sort_order, note?)
- **bundles**(<ins>**id**</ins>, code, slug, name, description?, usage_scenario_id → usage_scenarios, budget_max_amount?, status, created_by → users?)
  - AK(code); AK(slug)
- **bundle_items**(<ins>**bundle_id**</ins> → bundles, <ins>**variant_id**</ins> → product_variants, quantity, is_optional, sort_order, note?)
- **notifications**(<ins>**id**</ins>, user_id → users, type, title, body, reference_type?, reference_code?, read_at?)
- **audit_logs**(<ins>**id**</ins>, actor_user_id → users?, action, entity_type, entity_id?, changes, ip_address?, user_agent?, request_id?, store_id → stores?)

