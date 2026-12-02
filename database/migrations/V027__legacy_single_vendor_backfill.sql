-- =============================================================================
-- V027 — BACKFILL v2 single-vendor data into the marketplace model + VALIDATE.
-- Runs only when v2 data exists (a fresh database skips straight to validation).
--   * one platform-operated seller + "Nova Legacy Store" own the v2 history
--     (no personal account, no fake verification is created for it)
--   * product_variant → listing_variant of the legacy store (same SKU, price, cost)
--   * inventory_balances → inventories (counts reconciled), movements/reservations re-linked
--   * every v2 order → exactly one seller order (status, money, timestamps preserved);
--     lines, history, shipments, tickets, returns re-linked; address copied to a snapshot
--   * every v2 payment → one allocation (status mapped from evidence: SUCCEEDED → COLLECTED)
--   * NO historical commission, ledger or settlement is invented (no contractual basis)
-- User triggers of the touched tables are disabled ONLY for the duration of the
-- backfill (historical rows are not new business events); FKs and CHECKs stay on.
-- Any validation mismatch raises an exception → the whole migration rolls back.
-- =============================================================================

ALTER TABLE nova.sellers DISABLE TRIGGER USER;
ALTER TABLE nova.stores DISABLE TRIGGER USER;
ALTER TABLE nova.warehouses DISABLE TRIGGER USER;
ALTER TABLE nova.product_listings DISABLE TRIGGER USER;
ALTER TABLE nova.listing_variants DISABLE TRIGGER USER;
ALTER TABLE nova.inventory_movements DISABLE TRIGGER USER;
ALTER TABLE nova.inventory_reservations DISABLE TRIGGER USER;
ALTER TABLE nova.purchase_receipts DISABLE TRIGGER USER;
ALTER TABLE nova.purchase_receipt_items DISABLE TRIGGER USER;
ALTER TABLE nova.cart_items DISABLE TRIGGER USER;
ALTER TABLE nova.seller_orders DISABLE TRIGGER USER;
ALTER TABLE nova.order_items DISABLE TRIGGER USER;
ALTER TABLE nova.order_address_snapshots DISABLE TRIGGER USER;
ALTER TABLE nova.order_status_history DISABLE TRIGGER USER;
ALTER TABLE nova.payment_allocations DISABLE TRIGGER USER;
ALTER TABLE nova.refunds DISABLE TRIGGER USER;
ALTER TABLE nova.shipments DISABLE TRIGGER USER;
ALTER TABLE nova.support_tickets DISABLE TRIGGER USER;
ALTER TABLE nova.return_requests DISABLE TRIGGER USER;
ALTER TABLE nova.return_request_items DISABLE TRIGGER USER;

DO $$
DECLARE
    v_seller bigint;
    v_store  bigint;
    v_since  timestamptz;
    n_products integer; n_listings integer; n_variants integer; n_lv integer;
    n_orders integer; n_so integer; n_items integer; n_payments integer; n_alloc integer;
    v_bad    text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM nova.products) AND NOT EXISTS (SELECT 1 FROM nova.orders)
       AND NOT EXISTS (SELECT 1 FROM nova.warehouses) THEN
        RAISE NOTICE 'V027: no v2 data — fresh installation, nothing to backfill';
        RETURN;
    END IF;

    SELECT coalesce(least((SELECT min(created_at) FROM nova.products), (SELECT min(created_at) FROM nova.warehouses)), now())
      INTO v_since;

    -- ---------------------------------------------------------------- legacy seller/store
    INSERT INTO nova.sellers (legal_name, business_type, contact_email, status, is_platform_operated, approved_at, created_at)
    VALUES ('Nova (cửa hàng do nền tảng vận hành)', 'PLATFORM', 'legacy-store@nova.invalid', 'APPROVED', true, v_since, v_since)
    RETURNING id INTO v_seller;
    INSERT INTO nova.stores (seller_id, name, slug, description, province, status, approved_at, created_at)
    VALUES (v_seller, 'Nova Legacy Store', 'nova-legacy-store',
            'Gian hàng do Nova vận hành, chứa toàn bộ dữ liệu giai đoạn single-vendor (v2).',
            'Thành phố Hồ Chí Minh', 'ACTIVE', v_since, v_since)
    RETURNING id INTO v_store;

    UPDATE nova.warehouses SET store_id = v_store WHERE store_id IS NULL;

    -- ---------------------------------------------------------------- catalog → listings
    INSERT INTO nova.product_listings (store_id, product_id, warranty_policy_id, moderation_status, listing_status,
                                       submitted_at, approved_at, created_at)
    SELECT v_store, p.id, p.warranty_policy_id,
           CASE WHEN p.status = 'DRAFT' THEN 'DRAFT' ELSE 'APPROVED' END,
           CASE p.status WHEN 'INACTIVE' THEN 'INACTIVE' WHEN 'ARCHIVED' THEN 'DISCONTINUED' ELSE 'ACTIVE' END,
           CASE WHEN p.status <> 'DRAFT' THEN coalesce(p.published_at, p.created_at) END,
           CASE WHEN p.status <> 'DRAFT' THEN coalesce(p.published_at, p.created_at) END,
           p.created_at
    FROM nova.products p
    WHERE EXISTS (SELECT 1 FROM nova.product_variants v WHERE v.product_id = p.id)
    ORDER BY p.id;

    INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd,
                                       compare_at_price_vnd, cost_price_vnd, status, created_at)
    SELECT v_store, l.id, v.product_id, v.id, v.sku, v.price, v.compare_at_price, v.cost_price,
           CASE v.status WHEN 'ARCHIVED' THEN 'DISCONTINUED' ELSE v.status END, v.created_at
    FROM nova.product_variants v
    JOIN nova.product_listings l ON l.product_id = v.product_id AND l.store_id = v_store
    ORDER BY v.id;

    -- ---------------------------------------------------------------- inventory
    INSERT INTO nova.inventories (store_id, warehouse_id, listing_variant_id, on_hand, reserved, updated_at)
    SELECT v_store, b.warehouse_id, lv.id, b.on_hand, b.reserved, b.updated_at
    FROM nova.inventory_balances b
    JOIN nova.listing_variants lv ON lv.product_variant_id = b.variant_id AND lv.store_id = v_store;

    UPDATE nova.inventory_movements m
       SET store_id = v_store, inventory_id = i.id, listing_variant_id = i.listing_variant_id,
           operation_key = 'LEGACY:' || m.id
      FROM nova.inventories i JOIN nova.listing_variants lv ON lv.id = i.listing_variant_id
     WHERE i.warehouse_id = m.warehouse_id AND lv.product_variant_id = m.variant_id AND i.store_id = v_store;

    UPDATE nova.inventory_reservations r
       SET store_id = v_store, inventory_id = i.id
      FROM nova.inventories i JOIN nova.listing_variants lv ON lv.id = i.listing_variant_id
     WHERE i.warehouse_id = r.warehouse_id AND lv.product_variant_id = r.variant_id AND i.store_id = v_store;

    UPDATE nova.purchase_receipts SET store_id = v_store WHERE store_id IS NULL;
    UPDATE nova.purchase_receipt_items pi SET listing_variant_id = lv.id
      FROM nova.listing_variants lv WHERE lv.product_variant_id = pi.variant_id AND lv.store_id = v_store;

    UPDATE nova.cart_items ci SET listing_variant_id = lv.id
      FROM nova.listing_variants lv WHERE lv.product_variant_id = ci.variant_id AND lv.store_id = v_store;

    -- ---------------------------------------------------------------- orders → seller orders
    INSERT INTO nova.seller_orders (seller_order_code, order_id, store_id, store_name, status, subtotal_amount, discount_amount,
                                    shipping_fee_amount, total_amount, placed_at, status_changed_at, confirmed_at, packing_at,
                                    shipped_at, delivered_at, completed_at, cancelled_at, cancelled_by, cancel_reason_code,
                                    cancel_note, created_at, updated_at)
    SELECT o.order_code || '-A', o.id, v_store, 'Nova Legacy Store', o.status, o.subtotal_amount, o.merchandise_discount_amount,
           o.shipping_fee_amount - o.shipping_discount_amount, o.total_amount, o.placed_at, o.status_changed_at,
           o.confirmed_at, o.packing_at, o.shipped_at, o.delivered_at, o.completed_at, o.cancelled_at, o.cancelled_by,
           o.cancel_reason_code, o.cancel_note, o.created_at, o.updated_at
    FROM nova.orders o ORDER BY o.id;

    UPDATE nova.order_items i
       SET seller_order_id = so.id, store_id = v_store, listing_variant_id = lv.id, seller_sku = i.sku,
           store_name = 'Nova Legacy Store'
      FROM nova.seller_orders so, nova.listing_variants lv
     WHERE so.order_id = i.order_id AND lv.product_variant_id = i.variant_id AND lv.store_id = v_store;

    INSERT INTO nova.order_address_snapshots (order_id, recipient_name, recipient_phone, province, ward, address_line, created_at)
    SELECT id, recipient_name, recipient_phone, shipping_province, shipping_ward, shipping_address_line, placed_at
    FROM nova.orders WHERE recipient_name IS NOT NULL;

    UPDATE nova.order_status_history h SET seller_order_id = so.id
      FROM nova.seller_orders so WHERE so.order_id = h.order_id;

    -- ---------------------------------------------------------------- payments → allocations (evidence only)
    INSERT INTO nova.payment_allocations (payment_id, order_id, seller_order_id, store_id, amount, status, collected_at,
                                          refunded_amount, created_at, updated_at)
    SELECT p.id, p.order_id, so.id, v_store, p.amount,
           CASE WHEN p.status = 'SUCCEEDED' THEN 'COLLECTED' WHEN p.status IN ('INITIATED', 'PENDING') THEN 'PENDING' ELSE 'VOIDED' END,
           CASE WHEN p.status = 'SUCCEEDED' THEN p.succeeded_at END, p.refunded_amount, p.created_at, p.updated_at
    FROM nova.payments p JOIN nova.seller_orders so ON so.order_id = p.order_id;

    UPDATE nova.refunds r SET payment_allocation_id = a.id, seller_order_id = a.seller_order_id
      FROM nova.payment_allocations a WHERE a.payment_id = r.payment_id;

    -- ---------------------------------------------------------------- shipping and care
    UPDATE nova.shipments s SET seller_order_id = so.id, store_id = v_store
      FROM nova.seller_orders so WHERE so.order_id = s.order_id;
    UPDATE nova.support_tickets t SET seller_order_id = so.id, store_id = v_store
      FROM nova.seller_orders so WHERE so.order_id = t.order_id;
    UPDATE nova.return_requests r SET seller_order_id = so.id, store_id = v_store
      FROM nova.seller_orders so WHERE so.order_id = r.order_id;
    UPDATE nova.return_request_items ri SET seller_order_id = r.seller_order_id
      FROM nova.return_requests r WHERE r.id = ri.return_request_id;

    -- ================================================================= VALIDATE
    SELECT count(*) INTO n_products FROM nova.products p WHERE EXISTS (SELECT 1 FROM nova.product_variants v WHERE v.product_id = p.id);
    SELECT count(*) INTO n_listings FROM nova.product_listings WHERE store_id = v_store;
    SELECT count(*) INTO n_variants FROM nova.product_variants;
    SELECT count(*) INTO n_lv FROM nova.listing_variants WHERE store_id = v_store;
    SELECT count(*) INTO n_orders FROM nova.orders;
    SELECT count(*) INTO n_so FROM nova.seller_orders;
    SELECT count(*) INTO n_items FROM nova.order_items WHERE seller_order_id IS NOT NULL;
    SELECT count(*) INTO n_payments FROM nova.payments;
    SELECT count(*) INTO n_alloc FROM nova.payment_allocations;

    v_bad := CASE
        WHEN n_listings <> n_products THEN 'listing count'
        WHEN n_lv <> n_variants THEN 'listing variant count'
        WHEN n_so <> n_orders THEN 'seller order count'
        WHEN n_items <> (SELECT count(*) FROM nova.order_items) THEN 'unlinked order lines'
        WHEN n_alloc <> n_payments THEN 'allocation count'
        WHEN EXISTS (SELECT 1 FROM nova.listing_variants lv JOIN nova.product_variants v ON v.id = lv.product_variant_id
                     WHERE lv.store_id = v_store AND (lv.seller_sku <> v.sku OR lv.price_vnd <> v.price)) THEN 'SKU/price not preserved'
        WHEN (SELECT coalesce(sum(on_hand), 0) || '/' || coalesce(sum(reserved), 0) FROM nova.inventories)
             <> (SELECT coalesce(sum(on_hand), 0) || '/' || coalesce(sum(reserved), 0) FROM nova.inventory_balances) THEN 'stock totals'
        WHEN EXISTS (SELECT 1 FROM nova.inventories i
                     WHERE i.on_hand <> (SELECT coalesce(sum(quantity_delta), 0) FROM nova.inventory_movements m WHERE m.inventory_id = i.id)
                        OR i.reserved <> (SELECT coalesce(sum(quantity), 0) FROM nova.inventory_reservations r
                                          WHERE r.inventory_id = i.id AND r.status = 'ACTIVE')) THEN 'inventory vs ledger/reservations'
        WHEN EXISTS (SELECT 1 FROM nova.inventory_movements WHERE inventory_id IS NULL) THEN 'unlinked movements'
        WHEN EXISTS (SELECT 1 FROM nova.inventory_reservations WHERE inventory_id IS NULL) THEN 'unlinked reservations'
        WHEN (SELECT sum(total_amount) FROM nova.orders) <> (SELECT sum(total_amount) FROM nova.seller_orders) THEN 'order totals'
        WHEN (SELECT sum(amount) FROM nova.payments) <> (SELECT sum(amount) FROM nova.payment_allocations) THEN 'payment totals'
        WHEN (SELECT coalesce(sum(refunded_amount), 0) FROM nova.payments) <> (SELECT coalesce(sum(refunded_amount), 0) FROM nova.payment_allocations) THEN 'refund totals'
        WHEN EXISTS (SELECT 1 FROM nova.refunds WHERE payment_allocation_id IS NULL) THEN 'unlinked refunds'
        WHEN EXISTS (SELECT 1 FROM nova.seller_orders so JOIN nova.orders o ON o.id = so.order_id
                     WHERE (so.status, so.placed_at, so.delivered_at, so.cancelled_at) IS DISTINCT FROM (o.status, o.placed_at, o.delivered_at, o.cancelled_at)) THEN 'status/timeline not preserved'
        WHEN EXISTS (SELECT 1 FROM nova.order_status_history WHERE seller_order_id IS NULL) THEN 'unlinked history'
        WHEN EXISTS (SELECT 1 FROM nova.shipments WHERE seller_order_id IS NULL) THEN 'unlinked shipments'
        WHEN EXISTS (SELECT 1 FROM nova.support_tickets WHERE order_id IS NOT NULL AND seller_order_id IS NULL) THEN 'unlinked tickets'
        WHEN EXISTS (SELECT 1 FROM nova.return_requests WHERE seller_order_id IS NULL) THEN 'unlinked returns'
        WHEN EXISTS (SELECT 1 FROM nova.orders o WHERE o.recipient_name IS NOT NULL
                     AND NOT EXISTS (SELECT 1 FROM nova.order_address_snapshots a WHERE a.order_id = o.id)) THEN 'address snapshots'
        WHEN EXISTS (SELECT 1 FROM nova.cart_items WHERE listing_variant_id IS NULL) THEN 'unlinked cart lines'
        WHEN EXISTS (SELECT 1 FROM nova.commission_records) OR EXISTS (SELECT 1 FROM nova.seller_ledger_entries) THEN 'invented financial history'
        END;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'V027 validation failed: %', v_bad;
    END IF;
    RAISE NOTICE 'V027 backfill OK: store %, % listings, % listing variants, % inventories, % seller orders, % lines, % allocations',
        v_store, n_listings, n_lv, (SELECT count(*) FROM nova.inventories), n_so, n_items, n_alloc;
END $$;

ALTER TABLE nova.sellers ENABLE TRIGGER USER;
ALTER TABLE nova.stores ENABLE TRIGGER USER;
ALTER TABLE nova.warehouses ENABLE TRIGGER USER;
ALTER TABLE nova.product_listings ENABLE TRIGGER USER;
ALTER TABLE nova.listing_variants ENABLE TRIGGER USER;
ALTER TABLE nova.inventory_movements ENABLE TRIGGER USER;
ALTER TABLE nova.inventory_reservations ENABLE TRIGGER USER;
ALTER TABLE nova.purchase_receipts ENABLE TRIGGER USER;
ALTER TABLE nova.purchase_receipt_items ENABLE TRIGGER USER;
ALTER TABLE nova.cart_items ENABLE TRIGGER USER;
ALTER TABLE nova.seller_orders ENABLE TRIGGER USER;
ALTER TABLE nova.order_items ENABLE TRIGGER USER;
ALTER TABLE nova.order_address_snapshots ENABLE TRIGGER USER;
ALTER TABLE nova.order_status_history ENABLE TRIGGER USER;
ALTER TABLE nova.payment_allocations ENABLE TRIGGER USER;
ALTER TABLE nova.refunds ENABLE TRIGGER USER;
ALTER TABLE nova.shipments ENABLE TRIGGER USER;
ALTER TABLE nova.support_tickets ENABLE TRIGGER USER;
ALTER TABLE nova.return_requests ENABLE TRIGGER USER;
ALTER TABLE nova.return_request_items ENABLE TRIGGER USER;
