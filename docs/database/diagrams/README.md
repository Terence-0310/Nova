# ERD — Nova (sinh tự động từ schema thật)

Các sơ đồ được sinh bởi `database/scripts/generate_docs.py` từ catalog PostgreSQL, vì vậy luôn khớp schema. File `.mmd` có thể mở/chỉnh trong VS Code (Mermaid) hoặc https://mermaid.live. Ký hiệu: `||--o{` bắt buộc 1–N, `|o--o{` tùy chọn 0..1–N, `||--o|` 1–1. Bảng chỉ có cột `id` kèm ghi chú *(xem ERD khác)* thuộc ERD khác, được vẽ để thấy quan hệ. Cả 8 sơ đồ đã được render thử thành công bằng Mermaid CLI 11.4.2.

## 00. ERD tổng quan

```mermaid
---
title: ERD tổng quan Nova (chỉ quan hệ)
---
erDiagram
    users ||--o{ account_tokens : "user"
    users ||--o{ addresses : "user"
    users |o--o{ audit_logs : "actor"
    bundles ||--o{ bundle_items : "bundle"
    product_variants ||--o{ bundle_items : "variant"
    users |o--o{ bundles : "created_by"
    usage_scenarios ||--o{ bundles : "scenario"
    carts ||--o{ cart_items : "cart"
    bundles |o--o{ cart_items : "source_bundle"
    product_variants ||--o{ cart_items : "variant"
    users ||--o| carts : "user"
    categories |o--o{ categories : "parent"
    collections ||--o{ collection_items : "collection"
    products ||--o{ collection_items : "product"
    usage_scenarios |o--o{ collections : "scenario"
    device_models ||--o{ customer_devices : "device"
    users ||--o{ customer_devices : "user"
    device_models ||--o{ device_model_standards : "device"
    compatibility_standards ||--o{ device_model_standards : "standard"
    brands ||--o{ device_models : "brand"
    device_types ||--o{ device_models : "type"
    product_variants ||--o{ inventory_balances : "variant"
    warehouses ||--o{ inventory_balances : "warehouse"
    users |o--o{ inventory_movements : "created_by"
    purchase_receipts |o--o{ inventory_movements : "receipt"
    inventory_reservations |o--o{ inventory_movements : "reservation"
    return_request_items |o--o{ inventory_movements : "return_item"
    shipments |o--o{ inventory_movements : "shipment"
    product_variants ||--o{ inventory_movements : "variant"
    warehouses ||--o{ inventory_movements : "warehouse"
    order_items ||--o{ inventory_reservations : "order_item"
    warehouses ||--o{ inventory_reservations : "warehouse"
    users ||--o{ notifications : "user"
    orders ||--o{ order_discounts : "order"
    vouchers ||--o{ order_discounts : "voucher"
    orders ||--o{ order_items : "order"
    bundles |o--o{ order_items : "source_bundle"
    product_variants ||--o{ order_items : "variant_product"
    warranty_policies |o--o{ order_items : "warranty_policy"
    users |o--o{ order_status_history : "changed_by"
    orders ||--o{ order_status_history : "order"
    users |o--o{ orders : "cancelled_by"
    users ||--o{ orders : "user"
    payments |o--o{ payment_events : "payment"
    orders ||--o{ payments : "order_method"
    products ||--o{ product_images : "product"
    product_variants |o--o{ product_images : "variant"
    users |o--o{ product_reviews : "moderated_by"
    order_items ||--o{ product_reviews : "order_item"
    users ||--o{ product_reviews : "user"
    product_variants ||--o{ product_reviews : "variant_product"
    products ||--o{ product_variants : "product"
    brands ||--o{ products : "brand"
    categories ||--o{ products : "category"
    warranty_policies |o--o{ products : "warranty_policy"
    purchase_receipts ||--o{ purchase_receipt_items : "receipt"
    product_variants ||--o{ purchase_receipt_items : "variant"
    users |o--o{ purchase_receipts : "created_by"
    users |o--o{ purchase_receipts : "posted_by"
    warehouses ||--o{ purchase_receipts : "warehouse"
    users ||--o{ refresh_tokens : "user"
    payments ||--o{ refunds : "payment_order"
    users |o--o{ refunds : "requested_by"
    return_requests |o--o{ refunds : "return_request"
    order_items ||--o{ return_request_items : "order_item"
    return_requests ||--o{ return_request_items : "request"
    orders ||--o{ return_requests : "order"
    support_tickets ||--o| return_requests : "ticket"
    permissions ||--o{ role_permissions : "permission"
    roles ||--o{ role_permissions : "role"
    shipments ||--o{ shipment_events : "shipment"
    orders ||--o{ shipments : "order"
    shipping_providers ||--o{ shipments : "provider"
    users |o--o{ support_ticket_messages : "author"
    support_tickets ||--o{ support_ticket_messages : "ticket"
    users |o--o{ support_tickets : "assigned_to"
    users ||--o{ support_tickets : "customer"
    orders |o--o{ support_tickets : "order"
    order_items |o--o{ support_tickets : "order_item"
    users |o--o{ user_roles : "granted_by"
    roles ||--o{ user_roles : "role"
    users ||--o{ user_roles : "user"
    device_models ||--o{ variant_compatibilities : "device"
    product_variants ||--o{ variant_compatibilities : "variant"
    users ||--o{ variant_compatibilities : "verified_by"
    compatibility_standards ||--o{ variant_standards : "standard"
    product_variants ||--o{ variant_standards : "variant"
    users |o--o{ vouchers : "created_by"
    warranty_records ||--o{ warranty_claims : "record"
    support_tickets ||--o| warranty_claims : "ticket"
    order_items ||--o| warranty_records : "order_item"
    products ||--o{ wishlist_items : "product"
    users ||--o{ wishlist_items : "user"
```

## ERD Identity

```mermaid
---
title: ERD Identity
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
    }
    permissions ||--o{ role_permissions : "permission_id"
    roles ||--o{ role_permissions : "role_id"
    users |o--o{ user_roles : "granted_by"
    roles ||--o{ user_roles : "role_id"
    users ||--o{ user_roles : "user_id"
    users ||--o{ addresses : "user_id"
    users ||--o{ refresh_tokens : "user_id"
    users ||--o{ account_tokens : "user_id"
```

## ERD Product & Compatibility

```mermaid
---
title: ERD Product & Compatibility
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
        bigint id PK
        varchar code UK
        varchar name
        varchar provider
        smallint duration_months
        text terms
        varchar status
        timestamptz created_at
        timestamptz updated_at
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
    users {
        bigint id PK "(xem ERD khác)"
    }
    categories |o--o{ categories : "parent_id"
    brands ||--o{ products : "brand_id"
    categories ||--o{ products : "category_id"
    warranty_policies |o--o{ products : "warranty_policy_id"
    products ||--o{ product_variants : "product_id"
    products ||--o{ product_images : "product_id"
    product_variants |o--o{ product_images : "product_id,variant_id"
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
        bigint id PK
        varchar code UK
        varchar name
        varchar province
        varchar ward
        varchar address_line
        varchar status
        timestamptz created_at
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
    }
    purchase_receipt_items {
        bigint id PK
        bigint receipt_id FK,UK
        bigint variant_id FK,UK
        integer quantity
        bigint unit_cost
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
    users {
        bigint id PK "(xem ERD khác)"
    }
    product_variants ||--o{ inventory_balances : "variant_id"
    warehouses ||--o{ inventory_balances : "warehouse_id"
    users |o--o{ purchase_receipts : "created_by"
    users |o--o{ purchase_receipts : "posted_by"
    warehouses ||--o{ purchase_receipts : "warehouse_id"
    purchase_receipts ||--o{ purchase_receipt_items : "receipt_id"
    product_variants ||--o{ purchase_receipt_items : "variant_id"
    users |o--o{ inventory_movements : "created_by"
    purchase_receipts |o--o{ inventory_movements : "purchase_receipt_id"
    inventory_reservations |o--o{ inventory_movements : "reservation_id"
    return_request_items |o--o{ inventory_movements : "return_request_item_id"
    shipments |o--o{ inventory_movements : "shipment_id"
    product_variants ||--o{ inventory_movements : "variant_id"
    warehouses ||--o{ inventory_movements : "warehouse_id"
    order_items ||--o{ inventory_reservations : "order_item_id,variant_id"
    warehouses ||--o{ inventory_reservations : "warehouse_id"
```

## ERD Cart & Order

```mermaid
---
title: ERD Cart & Order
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
        bigint variant_id FK,UK
        integer quantity
        bigint source_bundle_id FK
        timestamptz added_at
        timestamptz updated_at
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
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    products {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    vouchers {
        bigint id PK "(xem ERD khác)"
    }
    warranty_policies {
        bigint id PK "(xem ERD khác)"
    }
    users ||--o| carts : "user_id"
    carts ||--o{ cart_items : "cart_id"
    bundles |o--o{ cart_items : "source_bundle_id"
    product_variants ||--o{ cart_items : "variant_id"
    products ||--o{ wishlist_items : "product_id"
    users ||--o{ wishlist_items : "user_id"
    users |o--o{ orders : "cancelled_by"
    users ||--o{ orders : "user_id"
    orders ||--o{ order_items : "order_id"
    bundles |o--o{ order_items : "source_bundle_id"
    product_variants ||--o{ order_items : "variant_id,product_id"
    warranty_policies |o--o{ order_items : "warranty_policy_id"
    users |o--o{ order_status_history : "changed_by"
    orders ||--o{ order_status_history : "order_id"
    orders ||--o{ order_discounts : "order_id"
    vouchers ||--o{ order_discounts : "voucher_id"
```

## ERD Payment & Shipping

```mermaid
---
title: ERD Payment & Shipping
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
    }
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
    return_requests {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    orders ||--o{ payments : "order_id,method"
    payments |o--o{ payment_events : "payment_id"
    payments ||--o{ refunds : "payment_id,order_id"
    users |o--o{ refunds : "requested_by"
    return_requests |o--o{ refunds : "return_request_id"
    orders ||--o{ shipments : "order_id"
    shipping_providers ||--o{ shipments : "provider_id"
    shipments ||--o{ shipment_events : "shipment_id"
```

## ERD Promotion & Bundle

```mermaid
---
title: ERD Promotion & Bundle
---
erDiagram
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
    product_variants {
        bigint id PK "(xem ERD khác)"
    }
    products {
        bigint id PK "(xem ERD khác)"
    }
    users {
        bigint id PK "(xem ERD khác)"
    }
    users |o--o{ vouchers : "created_by"
    usage_scenarios |o--o{ collections : "usage_scenario_id"
    collections ||--o{ collection_items : "collection_id"
    products ||--o{ collection_items : "product_id"
    users |o--o{ bundles : "created_by"
    usage_scenarios ||--o{ bundles : "usage_scenario_id"
    bundles ||--o{ bundle_items : "bundle_id"
    product_variants ||--o{ bundle_items : "variant_id"
```

## ERD Warranty & Customer Care

```mermaid
---
title: ERD Warranty & Customer Care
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
    }
    return_request_items {
        bigint id PK
        bigint return_request_id FK,UK
        bigint order_id FK
        bigint order_item_id FK,UK
        integer quantity
        varchar item_condition
        varchar restock_decision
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
    users {
        bigint id PK "(xem ERD khác)"
    }
    users |o--o{ support_tickets : "assigned_to"
    users ||--o{ support_tickets : "customer_id"
    orders |o--o{ support_tickets : "order_id"
    order_items |o--o{ support_tickets : "order_id,order_item_id"
    users |o--o{ support_ticket_messages : "author_id"
    support_tickets ||--o{ support_ticket_messages : "ticket_id"
    order_items ||--o| warranty_records : "order_item_id"
    warranty_records ||--o{ warranty_claims : "warranty_record_id"
    support_tickets ||--o| warranty_claims : "ticket_id"
    orders ||--o{ return_requests : "order_id"
    support_tickets ||--o| return_requests : "ticket_id"
    order_items ||--o{ return_request_items : "order_id,order_item_id"
    return_requests ||--o{ return_request_items : "return_request_id,order_id"
    users |o--o{ product_reviews : "moderated_by"
    order_items ||--o{ product_reviews : "order_item_id,variant_id"
    users ||--o{ product_reviews : "user_id"
    product_variants ||--o{ product_reviews : "product_id,variant_id"
```
