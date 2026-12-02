# ERD — Nova (sinh tự động từ schema thật)

Các sơ đồ được sinh bởi `database/scripts/generate_docs.py` từ catalog PostgreSQL, vì vậy luôn khớp schema. File `.mmd` có thể mở/chỉnh trong VS Code (Mermaid) hoặc https://mermaid.live. Ký hiệu: `||--o{` bắt buộc 1–N, `|o--o{` tùy chọn 0..1–N, `||--o|` 1–1. Bảng chỉ có cột `id` kèm ghi chú *(xem ERD khác)* thuộc ERD khác, được vẽ để thấy quan hệ. Bản Draw.io `nova-erd.drawio` có một trang cho mỗi ERD (mọi cột, PK/FK/UK, `?` = cho phép NULL, cạnh crow's-foot thể hiện cardinality/optionality).

## 00. ERD Marketplace Overview

```mermaid
---
title: ERD Marketplace Overview (aggregate chính, chỉ quan hệ)
---
erDiagram
    users |o--o{ sellers : "owner_user_id"
    sellers ||--o{ stores : "seller_id"
    stores ||--o{ store_members : "store_id"
    users ||--o{ store_members : "user_id"
    products ||--o{ product_variants : "product_id"
    products ||--o{ product_listings : "product_id"
    stores ||--o{ product_listings : "store_id"
    product_listings ||--o{ listing_variants : "store_id,listing_id,product_id"
    product_variants ||--o{ listing_variants : "product_id,product_variant_id"
    product_variants ||--o{ variant_compatibilities : "variant_id"
    listing_variants ||--o{ inventories : "store_id,listing_variant_id"
    users ||--o{ orders : "user_id"
    orders ||--o{ seller_orders : "order_id"
    stores ||--o{ seller_orders : "store_id"
    listing_variants ||--o{ order_items : "store_id,listing_variant_id"
    orders ||--o{ order_items : "order_id"
    seller_orders ||--o{ order_items : "seller_order_id,store_id"
    product_variants ||--o{ order_items : "variant_id,product_id"
    orders ||--o{ payments : "order_id,method"
    payments ||--o{ payment_allocations : "payment_id,order_id"
    seller_orders ||--o{ payment_allocations : "order_id,seller_order_id"
    payment_allocations ||--o{ refunds : "payment_allocation_id,seller_order_id"
    payments ||--o{ refunds : "payment_id,order_id"
    return_requests |o--o{ refunds : "return_request_id"
    orders ||--o{ shipments : "order_id"
    seller_orders ||--o{ shipments : "seller_order_id,store_id"
    seller_orders ||--o{ commission_records : "seller_order_id,store_id"
    commission_records |o--o{ seller_ledger_entries : "store_id,commission_record_id"
    refunds |o--o{ seller_ledger_entries : "refund_id"
    seller_orders |o--o{ seller_ledger_entries : "store_id,seller_order_id"
    stores ||--o{ seller_ledger_entries : "store_id"
    stores ||--o{ settlements : "store_id"
    seller_ledger_entries ||--o{ settlement_items : "store_id,ledger_entry_id"
    settlements ||--o{ settlement_items : "settlement_id,store_id"
    settlements ||--o{ payouts : "settlement_id,store_id"
    orders ||--o{ return_requests : "order_id"
    seller_orders ||--o{ return_requests : "seller_order_id,store_id"
    support_tickets ||--o| return_requests : "ticket_id"
    order_items |o--o{ support_tickets : "order_item_id,seller_order_id"
    orders |o--o{ support_tickets : "order_id"
    seller_orders |o--o{ support_tickets : "seller_order_id,store_id"
```

## ERD Identity & Store Membership

```mermaid
---
title: ERD Identity & Store Membership
---
erDiagram
    roles {
        bigint id PK
        varchar code UK
        varchar name
        text description
        timestamptz created_at
    }
    permissions {
        bigint id PK
        varchar code UK
        text description
        timestamptz created_at
    }
    role_permissions {
        bigint role_id PK,FK
        bigint permission_id PK,FK
    }
    users {
        bigint id PK
        uuid public_id UK
        varchar email UK
        varchar phone
        varchar password_hash
        varchar full_name
        date date_of_birth
        varchar status
        timestamptz email_verified_at
        smallint failed_login_attempts
        timestamptz locked_until
        timestamptz last_login_at
        boolean marketing_opt_in
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
        bigint version
    }
    user_roles {
        bigint user_id PK,FK
        bigint role_id PK,FK
        timestamptz granted_at
        bigint granted_by FK
    }
    addresses {
        bigint id PK
        bigint user_id FK
        varchar label
        varchar recipient_name
        varchar recipient_phone
        varchar province
        varchar ward
        varchar address_line
        boolean is_default
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    refresh_tokens {
        bigint id PK
        bigint user_id FK
        bytea token_hash UK
        uuid family_id
        varchar device_label
        timestamptz issued_at
        timestamptz expires_at
        timestamptz last_used_at
        timestamptz revoked_at
        varchar revoke_reason
    }
    account_tokens {
        bigint id PK
        bigint user_id FK
        varchar purpose
        bytea token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz consumed_at
        smallint failed_attempts
    }
    sellers {
        bigint id PK
        varchar seller_code UK
        bigint owner_user_id FK
        varchar legal_name
        varchar business_type
        varchar tax_code
        varchar contact_email
        varchar contact_phone
        varchar status
        boolean is_platform_operated
        timestamptz approved_at
        bigint approved_by FK
        timestamptz suspended_at
        varchar status_reason
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    seller_verifications {
        bigint id PK
        bigint seller_id FK
        varchar document_type
        varchar document_reference
        varchar status
        timestamptz submitted_at
        bigint reviewed_by FK
        timestamptz reviewed_at
        varchar decision_reason
    }
    stores {
        bigint id PK
        varchar store_code UK
        bigint seller_id FK
        varchar name
        varchar slug UK
        text description
        varchar logo_url
        varchar province
        varchar status
        smallint payout_hold_days
        timestamptz approved_at
        bigint approved_by FK
        varchar status_reason
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    store_members {
        bigint id PK
        bigint store_id FK,UK
        bigint user_id FK,UK
        varchar role
        varchar status
        boolean can_manage_listings
        boolean can_manage_inventory
        boolean can_manage_orders
        boolean can_view_finance
        boolean can_manage_members
        bigint invited_by FK
        timestamptz joined_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    permissions ||--o{ role_permissions : "permission_id"
    roles ||--o{ role_permissions : "role_id"
    users |o--o{ user_roles : "granted_by"
    roles ||--o{ user_roles : "role_id"
    users ||--o{ user_roles : "user_id"
    users ||--o{ addresses : "user_id"
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ account_tokens : "user_id"
    users |o--o{ sellers : "approved_by"
    users |o--o{ sellers : "owner_user_id"
    users |o--o{ seller_verifications : "reviewed_by"
    sellers ||--o{ seller_verifications : "seller_id"
    users |o--o{ stores : "approved_by"
    sellers ||--o{ stores : "seller_id"
    users |o--o{ store_members : "invited_by"
    stores ||--o{ store_members : "store_id"
    users ||--o{ store_members : "user_id"
```

## ERD Master Catalog & Listing

```mermaid
---
title: ERD Master Catalog & Listing
---
erDiagram
    categories {
        bigint id PK
        bigint parent_id FK
        varchar name
        varchar slug UK
        text description
        integer sort_order
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    brands {
        bigint id PK
        varchar name
        varchar slug UK
        varchar country
        varchar website_url
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    warranty_policies {
        bigint id PK,UK
        varchar code UK
        varchar name
        varchar provider
        smallint duration_months
        text terms
        varchar status
        timestamptz created_at
        timestamptz updated_at
        bigint store_id FK,UK
    }
    products {
        bigint id PK
        bigint category_id FK
        bigint brand_id FK
        bigint warranty_policy_id FK
        varchar name
        varchar slug UK
        varchar short_description
        text description
        jsonb specifications
        varchar status
        timestamptz published_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    product_variants {
        bigint id PK,UK
        bigint product_id FK,UK
        varchar sku UK
        varchar variant_name
        jsonb option_values
        varchar barcode
        bigint price
        bigint compare_at_price
        bigint cost_price
        integer weight_grams
        varchar status
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    product_images {
        bigint id PK
        bigint product_id FK
        bigint variant_id FK
        varchar url
        varchar alt_text
        integer sort_order
        boolean is_primary
        timestamptz created_at
    }
    product_listings {
        bigint id PK,UK
        varchar listing_code UK
        bigint store_id FK,UK
        bigint product_id FK,UK
        varchar title_override
        text store_description
        bigint warranty_policy_id FK
        smallint handling_days
        varchar moderation_status
        varchar listing_status
        varchar moderation_note
        timestamptz submitted_at
        timestamptz approved_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    listing_variants {
        bigint id PK,UK
        bigint store_id FK,UK
        bigint listing_id FK,UK
        bigint product_id FK
        bigint product_variant_id FK,UK
        varchar seller_sku UK
        bigint price_vnd
        bigint compare_at_price_vnd
        bigint cost_price_vnd
        varchar status
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    product_moderations {
        bigint id PK
        bigint listing_id FK
        bigint store_id FK
        varchar action
        varchar from_moderation
        varchar to_moderation
        varchar from_listing_status
        varchar to_listing_status
        varchar reason
        bigint actor_id FK
        timestamptz occurred_at
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    categories |o--o{ categories : "parent_id"
    stores |o--o{ warranty_policies : "store_id"
    brands ||--o{ products : "brand_id"
    categories ||--o{ products : "category_id"
    warranty_policies |o--o{ products : "warranty_policy_id"
    products ||--o{ product_variants : "product_id"
    products ||--o{ product_images : "product_id"
    product_variants |o--o{ product_images : "product_id,variant_id"
    products ||--o{ product_listings : "product_id"
    stores ||--o{ product_listings : "store_id"
    warranty_policies |o--o{ product_listings : "warranty_policy_id"
    product_listings ||--o{ listing_variants : "store_id,listing_id,product_id"
    product_variants ||--o{ listing_variants : "product_id,product_variant_id"
    users |o--o{ product_moderations : "actor_id"
    product_listings ||--o{ product_moderations : "listing_id"
    stores ||--o{ product_moderations : "store_id"
```

## ERD Nova Fit

```mermaid
---
title: ERD Nova Fit
---
erDiagram
    device_types {
        bigint id PK
        varchar code UK
        varchar name
        timestamptz created_at
    }
    device_models {
        bigint id PK
        bigint brand_id FK,UK
        bigint device_type_id FK
        varchar name UK
        varchar model_code
        smallint release_year
        jsonb specifications
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    compatibility_standards {
        bigint id PK
        varchar code UK
        varchar name
        varchar kind
        text description
        timestamptz created_at
    }
    device_model_standards {
        bigint device_model_id PK,FK
        bigint standard_id PK,FK
        varchar detail
    }
    variant_standards {
        bigint variant_id PK,FK
        bigint standard_id PK,FK
        varchar detail
    }
    variant_compatibilities {
        bigint id PK
        bigint variant_id FK,UK
        bigint device_model_id FK,UK
        varchar status
        text conditions
        varchar source_type
        varchar source_url
        text source_note
        bigint verified_by FK
        timestamptz verified_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    customer_devices {
        bigint id PK
        bigint user_id FK,UK
        bigint device_model_id FK,UK
        varchar nickname
        timestamptz created_at
    }
    brands {
        bigint id PK "(xem ERD khác)"
    }
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    brands ||--o{ device_models : "brand_id"
    device_types ||--o{ device_models : "device_type_id"
    device_models ||--o{ device_model_standards : "device_model_id"
    compatibility_standards ||--o{ device_model_standards : "standard_id"
    compatibility_standards ||--o{ variant_standards : "standard_id"
    product_variants ||--o{ variant_standards : "variant_id"
    device_models ||--o{ variant_compatibilities : "device_model_id"
    product_variants ||--o{ variant_compatibilities : "variant_id"
    users ||--o{ variant_compatibilities : "verified_by"
    device_models ||--o{ customer_devices : "device_model_id"
    users ||--o{ customer_devices : "user_id"
```

## ERD Inventory

```mermaid
---
title: ERD Inventory
---
erDiagram
    warehouses {
        bigint id PK,UK
        varchar code UK
        varchar name
        varchar province
        varchar ward
        varchar address_line
        varchar status
        timestamptz created_at
        timestamptz updated_at
        bigint store_id FK,UK
    }
    inventories {
        bigint id PK,UK
        bigint store_id FK,UK
        bigint warehouse_id FK,UK
        bigint listing_variant_id FK,UK
        integer on_hand
        integer reserved
        integer available
        timestamptz updated_at
    }
    inventory_balances {
        bigint warehouse_id PK,FK
        bigint variant_id PK,FK
        integer on_hand
        integer reserved
        integer available
        timestamptz updated_at
    }
    purchase_receipts {
        bigint id PK
        varchar receipt_code UK
        bigint warehouse_id FK
        varchar supplier_name
        varchar supplier_invoice_no
        varchar status
        timestamptz received_at
        timestamptz posted_at
        bigint posted_by FK
        text note
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
        bigint store_id FK
    }
    purchase_receipt_items {
        bigint id PK
        bigint receipt_id FK,UK
        bigint variant_id FK,UK
        integer quantity
        bigint unit_cost
        bigint listing_variant_id FK
    }
    inventory_movements {
        bigint id PK
        bigint warehouse_id FK
        bigint variant_id FK
        varchar movement_type
        integer quantity_delta
        integer on_hand_after
        bigint unit_cost
        bigint purchase_receipt_id FK
        bigint reservation_id FK
        bigint return_request_item_id FK
        bigint shipment_id FK
        text reason
        timestamptz occurred_at
        timestamptz recorded_at
        bigint created_by FK
        bigint store_id FK
        bigint inventory_id FK
        bigint listing_variant_id FK
        varchar operation_key UK
    }
    inventory_reservations {
        bigint id PK
        bigint order_item_id FK,UK
        bigint variant_id FK
        bigint warehouse_id FK
        integer quantity
        varchar status
        timestamptz reserved_at
        timestamptz released_at
        timestamptz consumed_at
        varchar release_reason
        bigint store_id FK
        bigint inventory_id FK
    }
    listing_variants {
        bigint id PK "(xem ERD khác)"
    }
    order_items {
        bigint id PK "(xem ERD khác)"
    }
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    return_request_items {
        bigint id PK "(xem ERD khác)"
    }
    shipments {
        bigint id PK "(xem ERD khác)"
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    stores ||--o{ warehouses : "store_id"
    listing_variants ||--o{ inventories : "store_id,listing_variant_id"
    warehouses ||--o{ inventories : "store_id,warehouse_id"
    product_variants ||--o{ inventory_balances : "variant_id"
    warehouses ||--o{ inventory_balances : "warehouse_id"
    users |o--o{ purchase_receipts : "created_by"
    users |o--o{ purchase_receipts : "posted_by"
    warehouses ||--o{ purchase_receipts : "warehouse_id"
    warehouses ||--o{ purchase_receipts : "warehouse_id,store_id"
    listing_variants ||--o{ purchase_receipt_items : "listing_variant_id"
    purchase_receipts ||--o{ purchase_receipt_items : "receipt_id"
    product_variants ||--o{ purchase_receipt_items : "variant_id"
    users |o--o{ inventory_movements : "created_by"
    inventories ||--o{ inventory_movements : "store_id,inventory_id"
    inventories ||--o{ inventory_movements : "inventory_id,listing_variant_id"
    purchase_receipts |o--o{ inventory_movements : "purchase_receipt_id"
    inventory_reservations |o--o{ inventory_movements : "reservation_id"
    return_request_items |o--o{ inventory_movements : "return_request_item_id"
    shipments |o--o{ inventory_movements : "shipment_id"
    product_variants ||--o{ inventory_movements : "variant_id"
    warehouses ||--o{ inventory_movements : "warehouse_id"
    inventories ||--o{ inventory_reservations : "store_id,inventory_id"
    order_items ||--o{ inventory_reservations : "order_item_id,variant_id"
    order_items ||--o{ inventory_reservations : "order_item_id,store_id"
    warehouses ||--o{ inventory_reservations : "warehouse_id"
```

## ERD Multi-Vendor Order

```mermaid
---
title: ERD Multi-Vendor Order
---
erDiagram
    carts {
        bigint id PK
        bigint user_id FK,UK
        timestamptz created_at
        timestamptz updated_at
    }
    cart_items {
        bigint id PK
        bigint cart_id FK,UK
        bigint variant_id FK
        integer quantity
        bigint source_bundle_id FK
        timestamptz added_at
        timestamptz updated_at
        bigint listing_variant_id FK,UK
    }
    wishlist_items {
        bigint user_id PK,FK
        bigint product_id PK,FK
        timestamptz created_at
    }
    orders {
        bigint id PK,UK
        varchar order_code UK
        bigint user_id FK,UK
        varchar status
        varchar payment_status
        varchar payment_method UK
        character currency
        bigint subtotal_amount
        bigint merchandise_discount_amount
        bigint shipping_fee_amount
        bigint shipping_discount_amount
        bigint total_amount
        varchar recipient_name
        varchar recipient_phone
        varchar shipping_province
        varchar shipping_ward
        varchar shipping_address_line
        varchar customer_note
        uuid checkout_idempotency_key UK
        bytea checkout_request_hash
        timestamptz placed_at
        timestamptz status_changed_at
        timestamptz confirmed_at
        timestamptz packing_at
        timestamptz shipped_at
        timestamptz delivered_at
        timestamptz completed_at
        timestamptz cancelled_at
        bigint cancelled_by FK
        varchar cancel_reason_code
        varchar cancel_note
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    seller_orders {
        bigint id PK,UK
        varchar seller_order_code UK
        bigint order_id FK,UK
        bigint store_id FK,UK
        varchar store_name
        varchar status
        bigint subtotal_amount
        bigint discount_amount
        bigint shipping_fee_amount
        bigint total_amount
        timestamptz placed_at
        timestamptz status_changed_at
        timestamptz confirmed_at
        timestamptz packing_at
        timestamptz shipped_at
        timestamptz delivered_at
        timestamptz completed_at
        timestamptz cancelled_at
        bigint cancelled_by FK
        varchar cancel_reason_code
        varchar cancel_note
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    order_address_snapshots {
        bigint order_id PK,FK
        varchar recipient_name
        varchar recipient_phone
        varchar province
        varchar ward
        varchar address_line
        timestamptz created_at
    }
    order_items {
        bigint id PK,UK
        bigint order_id FK,UK
        bigint variant_id FK,UK
        bigint product_id FK
        varchar sku
        varchar product_name
        varchar variant_name
        jsonb option_values
        varchar image_url
        bigint unit_price
        bigint unit_cost
        integer quantity
        bigint line_subtotal
        bigint discount_amount
        bigint line_total
        bigint warranty_policy_id FK
        varchar warranty_provider
        smallint warranty_months
        text warranty_terms
        bigint source_bundle_id FK
        integer return_claimed_quantity
        timestamptz created_at
        bigint seller_order_id FK,UK
        bigint store_id FK,UK
        bigint listing_variant_id FK,UK
        varchar seller_sku
        varchar store_name
    }
    order_status_transitions {
        varchar from_status PK
        varchar to_status PK
        varchar actor_scope
        varchar description
    }
    order_status_history {
        bigint id PK
        bigint order_id FK
        varchar from_status
        varchar to_status
        timestamptz changed_at
        bigint changed_by FK
        varchar note
        timestamptz recorded_at
        bigint seller_order_id FK
    }
    vouchers {
        bigint id PK
        varchar code UK
        varchar name
        text description
        varchar target
        varchar discount_type
        bigint discount_value
        bigint max_discount_amount
        bigint min_order_amount
        timestamptz starts_at
        timestamptz ends_at
        integer usage_limit_total
        integer usage_limit_per_user
        integer used_count
        varchar status
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    order_discounts {
        bigint id PK
        bigint order_id FK,UK
        bigint voucher_id FK,UK
        varchar target UK
        varchar voucher_code
        bigint amount
        timestamptz voucher_released_at
        timestamptz created_at
    }
    bundles {
        bigint id PK "(xem ERD khác)"
    }
    listing_variants {
        bigint id PK "(xem ERD khác)"
    }
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    products {
        bigint id PK "(xem ERD khác)"
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    warranty_policies {
        bigint id PK "(xem ERD khác)"
    }
    users ||--o| carts : "user_id"
    carts ||--o{ cart_items : "cart_id"
    listing_variants ||--o{ cart_items : "listing_variant_id"
    bundles |o--o{ cart_items : "source_bundle_id"
    product_variants ||--o{ cart_items : "variant_id"
    products ||--o{ wishlist_items : "product_id"
    users ||--o{ wishlist_items : "user_id"
    users |o--o{ orders : "cancelled_by"
    users ||--o{ orders : "user_id"
    users |o--o{ seller_orders : "cancelled_by"
    orders ||--o{ seller_orders : "order_id"
    stores ||--o{ seller_orders : "store_id"
    orders ||--o| order_address_snapshots : "order_id"
    listing_variants ||--o{ order_items : "store_id,listing_variant_id"
    orders ||--o{ order_items : "order_id"
    seller_orders ||--o{ order_items : "seller_order_id,store_id"
    seller_orders ||--o{ order_items : "order_id,seller_order_id"
    bundles |o--o{ order_items : "source_bundle_id"
    product_variants ||--o{ order_items : "variant_id,product_id"
    warranty_policies |o--o{ order_items : "warranty_policy_id"
    users |o--o{ order_status_history : "changed_by"
    orders ||--o{ order_status_history : "order_id"
    seller_orders ||--o{ order_status_history : "seller_order_id"
    users |o--o{ vouchers : "created_by"
    orders ||--o{ order_discounts : "order_id"
    vouchers ||--o{ order_discounts : "voucher_id"
```

## ERD Payment Allocation

```mermaid
---
title: ERD Payment Allocation
---
erDiagram
    payments {
        bigint id PK,UK
        varchar payment_code UK
        bigint order_id FK,UK
        varchar method FK,UK
        bigint amount
        varchar status
        uuid idempotency_key UK
        varchar provider_reference UK
        bigint refunded_amount
        varchar failure_code
        varchar failure_message
        timestamptz initiated_at
        timestamptz succeeded_at
        timestamptz failed_at
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    payment_allocations {
        bigint id PK,UK
        bigint payment_id FK,UK
        bigint order_id FK
        bigint seller_order_id FK,UK
        bigint store_id FK
        bigint amount
        varchar status
        timestamptz collected_at
        bigint refunded_amount
        timestamptz created_at
        timestamptz updated_at
    }
    payment_events {
        bigint id PK
        varchar method UK
        varchar provider_event_id UK
        bigint payment_id FK
        varchar event_type
        jsonb payload
        boolean signature_valid
        varchar processing_status
        varchar processing_error
        timestamptz received_at
        timestamptz processed_at
    }
    refunds {
        bigint id PK
        varchar refund_code UK
        bigint payment_id FK
        bigint order_id FK
        bigint return_request_id FK
        bigint amount
        varchar status
        varchar reason
        uuid idempotency_key UK
        varchar provider_reference
        bigint requested_by FK
        timestamptz requested_at
        timestamptz processed_at
        varchar failure_message
        timestamptz created_at
        timestamptz updated_at
        bigint version
        bigint payment_allocation_id FK
        bigint seller_order_id FK
        bigint merchandise_amount
    }
    orders {
        bigint id PK "(xem ERD khác)"
    }
    return_requests {
        bigint id PK "(xem ERD khác)"
    }
    seller_orders {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    orders ||--o{ payments : "order_id,method"
    payments ||--o{ payment_allocations : "payment_id,order_id"
    seller_orders ||--o{ payment_allocations : "order_id,seller_order_id"
    seller_orders ||--o{ payment_allocations : "seller_order_id,store_id"
    payments |o--o{ payment_events : "payment_id"
    payment_allocations ||--o{ refunds : "payment_allocation_id,seller_order_id"
    payments ||--o{ refunds : "payment_id,order_id"
    users |o--o{ refunds : "requested_by"
    return_requests |o--o{ refunds : "return_request_id"
```

## ERD Commission & Ledger

```mermaid
---
title: ERD Commission & Ledger
---
erDiagram
    commission_rules {
        bigint id PK
        varchar rule_code UK
        varchar scope
        bigint store_id FK
        integer rate_bps
        timestamptz effective_from
        timestamptz effective_to
        varchar status
        varchar note
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    commission_records {
        bigint id PK,UK
        bigint seller_order_id FK,UK
        bigint store_id FK,UK
        bigint rule_id FK
        integer rate_bps_snapshot
        bigint base_amount
        bigint fee_amount
        bigint reversed_amount
        varchar status
        timestamptz recognized_at
        timestamptz created_at
    }
    seller_ledger_entries {
        bigint id PK,UK
        bigint store_id FK,UK
        bigint seller_order_id FK
        varchar entry_type
        bigint signed_amount
        varchar event_key UK
        bigint commission_record_id FK
        bigint refund_id FK
        varchar description
        timestamptz occurred_at
        timestamptz available_at
        bigint created_by FK
        timestamptz created_at
    }
    refunds {
        bigint id PK "(xem ERD khác)"
    }
    seller_orders {
        bigint id PK "(xem ERD khác)"
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    users |o--o{ commission_rules : "created_by"
    stores |o--o{ commission_rules : "store_id"
    commission_rules ||--o{ commission_records : "rule_id"
    seller_orders ||--o{ commission_records : "seller_order_id,store_id"
    commission_records |o--o{ seller_ledger_entries : "store_id,commission_record_id"
    users |o--o{ seller_ledger_entries : "created_by"
    refunds |o--o{ seller_ledger_entries : "refund_id"
    seller_orders |o--o{ seller_ledger_entries : "store_id,seller_order_id"
    stores ||--o{ seller_ledger_entries : "store_id"
```

## ERD Settlement & Payout

```mermaid
---
title: ERD Settlement & Payout
---
erDiagram
    settlements {
        bigint id PK,UK
        varchar settlement_code UK
        bigint store_id FK,UK
        date period_start
        date period_end
        varchar status
        bigint total_amount
        bigint approved_amount
        bigint paid_amount
        bigint approved_by FK
        timestamptz approved_at
        timestamptz paid_at
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    settlement_items {
        bigint id PK
        bigint settlement_id FK
        bigint store_id FK
        bigint ledger_entry_id FK,UK
        bigint amount
    }
    payouts {
        bigint id PK
        varchar payout_code UK
        bigint settlement_id FK
        bigint store_id FK
        bigint amount
        varchar status
        uuid idempotency_key UK
        varchar external_ref UK
        bigint requested_by FK
        timestamptz requested_at
        timestamptz processed_at
        varchar failure_message
        timestamptz created_at
        timestamptz updated_at
    }
    seller_ledger_entries {
        bigint id PK "(xem ERD khác)"
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    users |o--o{ settlements : "approved_by"
    users |o--o{ settlements : "created_by"
    stores ||--o{ settlements : "store_id"
    seller_ledger_entries ||--o{ settlement_items : "store_id,ledger_entry_id"
    settlements ||--o{ settlement_items : "settlement_id,store_id"
    users |o--o{ payouts : "requested_by"
    settlements ||--o{ payouts : "settlement_id,store_id"
```

## ERD Nova Care

```mermaid
---
title: ERD Nova Care
---
erDiagram
    support_tickets {
        bigint id PK
        varchar ticket_code UK
        bigint customer_id FK
        bigint order_id FK
        bigint order_item_id FK
        varchar category
        varchar subject
        varchar status
        varchar priority
        bigint assigned_to FK
        timestamptz due_at
        timestamptz first_response_at
        timestamptz resolved_at
        timestamptz closed_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
        bigint seller_order_id FK
        bigint store_id FK
    }
    support_ticket_messages {
        bigint id PK
        bigint ticket_id FK
        bigint author_id FK
        varchar message_type
        text body
        timestamptz created_at
    }
    warranty_records {
        bigint id PK
        varchar warranty_code UK
        bigint order_item_id FK,UK
        integer quantity
        varchar provider
        date starts_on
        date ends_on
        varchar status
        varchar void_reason
        timestamptz created_at
    }
    warranty_claims {
        bigint id PK
        varchar claim_code UK
        bigint warranty_record_id FK
        bigint ticket_id FK,UK
        integer quantity
        text issue_description
        varchar status
        varchar resolution
        text resolution_note
        timestamptz submitted_at
        timestamptz decided_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    return_requests {
        bigint id PK,UK
        varchar return_code UK
        bigint order_id FK,UK
        bigint ticket_id FK,UK
        varchar reason_code
        text customer_note
        varchar status
        varchar resolution
        text staff_note
        timestamptz requested_at
        timestamptz decided_at
        timestamptz received_at
        timestamptz completed_at
        timestamptz created_at
        timestamptz updated_at
        bigint version
        bigint seller_order_id FK,UK
        bigint store_id FK
    }
    return_request_items {
        bigint id PK
        bigint return_request_id FK,UK
        bigint order_id FK
        bigint order_item_id FK,UK
        integer quantity
        varchar item_condition
        varchar restock_decision
        bigint seller_order_id FK
    }
    product_reviews {
        bigint id PK
        bigint order_item_id FK,UK
        bigint user_id FK
        bigint product_id FK
        bigint variant_id FK
        smallint rating
        varchar title
        text content
        varchar status
        bigint moderated_by FK
        timestamptz moderated_at
        varchar moderation_note
        boolean is_sample
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    order_items {
        bigint id PK "(xem ERD khác)"
    }
    orders {
        bigint id PK "(xem ERD khác)"
    }
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    seller_orders {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    users |o--o{ support_tickets : "assigned_to"
    users ||--o{ support_tickets : "customer_id"
    order_items |o--o{ support_tickets : "order_item_id,seller_order_id"
    orders |o--o{ support_tickets : "order_id"
    order_items |o--o{ support_tickets : "order_id,order_item_id"
    seller_orders |o--o{ support_tickets : "seller_order_id,store_id"
    seller_orders |o--o{ support_tickets : "order_id,seller_order_id"
    users |o--o{ support_ticket_messages : "author_id"
    support_tickets ||--o{ support_ticket_messages : "ticket_id"
    order_items ||--o| warranty_records : "order_item_id"
    warranty_records ||--o{ warranty_claims : "warranty_record_id"
    support_tickets ||--o| warranty_claims : "ticket_id"
    orders ||--o{ return_requests : "order_id"
    seller_orders ||--o{ return_requests : "seller_order_id,store_id"
    seller_orders ||--o{ return_requests : "order_id,seller_order_id"
    support_tickets ||--o| return_requests : "ticket_id"
    order_items ||--o{ return_request_items : "order_item_id,seller_order_id"
    order_items ||--o{ return_request_items : "order_id,order_item_id"
    return_requests ||--o{ return_request_items : "return_request_id,order_id"
    return_requests ||--o{ return_request_items : "return_request_id,seller_order_id"
    users |o--o{ product_reviews : "moderated_by"
    order_items ||--o{ product_reviews : "order_item_id,variant_id"
    users ||--o{ product_reviews : "user_id"
    product_variants ||--o{ product_reviews : "product_id,variant_id"
```

## ERD Shipping (bổ sung)

```mermaid
---
title: ERD Shipping (bổ sung)
---
erDiagram
    shipping_providers {
        bigint id PK
        varchar code UK
        varchar name
        varchar tracking_url_template
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    shipments {
        bigint id PK
        varchar shipment_code UK
        bigint order_id FK
        bigint provider_id FK,UK
        varchar tracking_number UK
        varchar status
        bigint carrier_fee
        bigint cod_amount
        timestamptz picked_up_at
        timestamptz delivered_at
        timestamptz failed_at
        timestamptz returned_at
        varchar failure_reason
        timestamptz created_at
        timestamptz updated_at
        bigint version
        bigint seller_order_id FK
        bigint store_id FK
    }
    shipment_events {
        bigint id PK
        bigint shipment_id FK,UK
        varchar status
        varchar description
        varchar location
        varchar source
        varchar external_event_id UK
        timestamptz occurred_at
        timestamptz recorded_at
    }
    orders {
        bigint id PK "(xem ERD khác)"
    }
    seller_orders {
        bigint id PK "(xem ERD khác)"
    }
    orders ||--o{ shipments : "order_id"
    shipping_providers ||--o{ shipments : "provider_id"
    seller_orders ||--o{ shipments : "seller_order_id,store_id"
    shipments ||--o{ shipment_events : "shipment_id"
```

## ERD Nova Picks, Notifications & Audit (bổ sung)

```mermaid
---
title: ERD Nova Picks, Notifications & Audit (bổ sung)
---
erDiagram
    usage_scenarios {
        bigint id PK
        varchar code UK
        varchar name
        text description
        integer sort_order
    }
    collections {
        bigint id PK
        varchar slug UK
        varchar name
        text description
        bigint usage_scenario_id FK
        bigint budget_max_amount
        varchar status
        integer sort_order
        timestamptz created_at
        timestamptz updated_at
    }
    collection_items {
        bigint collection_id PK,FK
        bigint product_id PK,FK
        integer sort_order
        varchar note
    }
    bundles {
        bigint id PK
        varchar code UK
        varchar slug UK
        varchar name
        text description
        bigint usage_scenario_id FK
        bigint budget_max_amount
        varchar status
        bigint created_by FK
        timestamptz created_at
        timestamptz updated_at
        bigint version
    }
    bundle_items {
        bigint bundle_id PK,FK
        bigint variant_id PK,FK
        integer quantity
        boolean is_optional
        integer sort_order
        varchar note
    }
    notifications {
        bigint id PK
        bigint user_id FK
        varchar type
        varchar title
        varchar body
        varchar reference_type
        varchar reference_code
        timestamptz read_at
        timestamptz created_at
    }
    audit_logs {
        bigint id PK
        bigint actor_user_id FK
        varchar action
        varchar entity_type
        bigint entity_id
        jsonb changes
        inet ip_address
        varchar user_agent
        varchar request_id
        timestamptz created_at
        bigint store_id FK
    }
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    products {
        bigint id PK "(xem ERD khác)"
    }
    stores {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    usage_scenarios |o--o{ collections : "usage_scenario_id"
    collections ||--o{ collection_items : "collection_id"
    products ||--o{ collection_items : "product_id"
    users |o--o{ bundles : "created_by"
    usage_scenarios ||--o{ bundles : "usage_scenario_id"
    bundles ||--o{ bundle_items : "bundle_id"
    product_variants ||--o{ bundle_items : "variant_id"
    users ||--o{ notifications : "user_id"
    users |o--o{ audit_logs : "actor_user_id"
    stores |o--o{ audit_logs : "store_id"
```
