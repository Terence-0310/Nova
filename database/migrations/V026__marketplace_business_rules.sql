-- =============================================================================
-- V026 — Marketplace invariants (functions + triggers).
-- Replaces v2 single-vendor trigger logic with store-scoped logic. Data is not
-- touched here (backfill is V027). Principle unchanged (ADR-003): the database
-- guards invariants, the backend orchestrates.
-- =============================================================================

-- =============================================================================
-- 1. INVENTORY (store inventories; inventory_balances is no longer written)
-- =============================================================================
CREATE OR REPLACE FUNCTION nova.trg_inventory_movements_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_inv  record;
    v_res  record;
    v_wh_store bigint;
BEGIN
    -- Locate / create the store inventory row.
    IF NEW.inventory_id IS NULL THEN
        IF NEW.listing_variant_id IS NULL OR NEW.warehouse_id IS NULL THEN
            RAISE EXCEPTION 'BR-05: a stock movement needs inventory_id or (warehouse_id, listing_variant_id)'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_inventory_required';
        END IF;
        SELECT store_id INTO v_wh_store FROM nova.warehouses WHERE id = NEW.warehouse_id;
        INSERT INTO nova.inventories (store_id, warehouse_id, listing_variant_id)
        VALUES (v_wh_store, NEW.warehouse_id, NEW.listing_variant_id)
        ON CONFLICT (warehouse_id, listing_variant_id) DO NOTHING;
        SELECT id INTO NEW.inventory_id FROM nova.inventories
         WHERE warehouse_id = NEW.warehouse_id AND listing_variant_id = NEW.listing_variant_id;
    END IF;

    SELECT i.store_id, i.warehouse_id, i.listing_variant_id, lv.product_variant_id INTO v_inv
      FROM nova.inventories i JOIN nova.listing_variants lv ON lv.id = i.listing_variant_id
     WHERE i.id = NEW.inventory_id;
    NEW.store_id           := v_inv.store_id;
    NEW.warehouse_id       := v_inv.warehouse_id;
    NEW.listing_variant_id := v_inv.listing_variant_id;
    NEW.variant_id         := v_inv.product_variant_id;

    -- Manual stock operations need inventory rights on THIS store (BR-01).
    IF NEW.movement_type IN ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'WRITE_OFF', 'RETURN_RESTOCK', 'DELIVERY_RETURN') THEN
        PERFORM nova.assert_store_access(NEW.store_id, 'INVENTORY');
    END IF;

    IF NEW.movement_type = 'SALE_SHIPMENT' THEN
        SELECT r.status, r.quantity, r.inventory_id INTO v_res FROM nova.inventory_reservations r WHERE r.id = NEW.reservation_id;
        IF NOT FOUND OR v_res.status <> 'CONSUMED' OR v_res.inventory_id IS DISTINCT FROM NEW.inventory_id
           OR NEW.quantity_delta <> -v_res.quantity THEN
            RAISE EXCEPTION 'BR-05: SALE_SHIPMENT must come from consuming reservation %', NEW.reservation_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_sale_from_reservation';
        END IF;
    END IF;

    NEW.operation_key := coalesce(NEW.operation_key, CASE NEW.movement_type
        WHEN 'SALE_SHIPMENT'   THEN 'SHIP:' || NEW.reservation_id
        WHEN 'RETURN_RESTOCK'  THEN 'RESTOCK:' || NEW.return_request_item_id
        WHEN 'DELIVERY_RETURN' THEN 'DELIVERY_RETURN:' || NEW.shipment_id || ':' || NEW.listing_variant_id
        WHEN 'RECEIPT'         THEN 'RECEIPT:' || NEW.purchase_receipt_id || ':' || NEW.listing_variant_id
        END);
    IF NEW.operation_key IS NULL THEN
        RAISE EXCEPTION 'BR-05: manual stock operations need an operation_key (idempotency)'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_operation_key_required';
    END IF;

    UPDATE nova.inventories
       SET on_hand = on_hand + NEW.quantity_delta, updated_at = now()
     WHERE id = NEW.inventory_id
    RETURNING on_hand INTO NEW.on_hand_after;          -- CHECK constraints reject negative stock

    NEW.recorded_at := now();
    NEW.created_by  := coalesce(NEW.created_by, nova.current_actor_id());
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION nova.trg_inventory_movements_apply() IS 'v3: applies a ledger row to nova.inventories (row-locked, CHECK-protected), derives store/warehouse/SKU, enforces store inventory rights for manual moves and an idempotent operation_key.';

CREATE OR REPLACE FUNCTION nova.trg_inventory_reservations_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_item record;
    v_inv_lv bigint;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT quantity, store_id, listing_variant_id, variant_id INTO v_item FROM nova.order_items WHERE id = NEW.order_item_id;
        IF NEW.status <> 'ACTIVE' OR NEW.quantity <> v_item.quantity THEN
            RAISE EXCEPTION 'BR-05: reservation must be ACTIVE and equal to the order line quantity (%)', v_item.quantity
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_matches_line';
        END IF;
        NEW.store_id   := v_item.store_id;
        NEW.variant_id := v_item.variant_id;
        IF NEW.inventory_id IS NULL THEN       -- MVP: the store inventory with enough stock (lowest id)
            SELECT id INTO NEW.inventory_id FROM nova.inventories
             WHERE store_id = v_item.store_id AND listing_variant_id = v_item.listing_variant_id
             ORDER BY (available >= NEW.quantity) DESC, id LIMIT 1;
        END IF;
        SELECT listing_variant_id, warehouse_id INTO v_inv_lv, NEW.warehouse_id FROM nova.inventories WHERE id = NEW.inventory_id;
        IF NEW.inventory_id IS NULL OR v_inv_lv <> v_item.listing_variant_id THEN
            RAISE EXCEPTION 'BR-05: no inventory of store SKU % to reserve', v_item.listing_variant_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventories_reserved_le_on_hand_ck';
        END IF;
        -- Row-locked atomic increment; CHECK reserved <= on_hand rejects overselling.
        UPDATE nova.inventories SET reserved = reserved + NEW.quantity, updated_at = now() WHERE id = NEW.inventory_id;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-05: reservations are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_transition';
    END IF;

    IF (NEW.order_item_id, NEW.variant_id, NEW.warehouse_id, NEW.quantity, NEW.reserved_at, NEW.inventory_id, NEW.store_id)
       IS DISTINCT FROM (OLD.order_item_id, OLD.variant_id, OLD.warehouse_id, OLD.quantity, OLD.reserved_at, OLD.inventory_id, OLD.store_id)
       OR OLD.status <> 'ACTIVE' OR NEW.status NOT IN ('RELEASED', 'CONSUMED') THEN
        RAISE EXCEPTION 'BR-05: reservation % can only move once from ACTIVE to RELEASED or CONSUMED (was %, requested %)',
            OLD.id, OLD.status, NEW.status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_transition';
    END IF;
    IF NEW.status = 'RELEASED' THEN
        NEW.released_at := coalesce(NEW.released_at, now());
        NEW.release_reason := coalesce(NEW.release_reason, 'ORDER_CANCELLED');
    ELSE
        NEW.consumed_at := coalesce(NEW.consumed_at, now());
    END IF;
    UPDATE nova.inventories SET reserved = reserved - OLD.quantity, updated_at = now() WHERE id = OLD.inventory_id;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION nova.trg_inventory_reservations_consume()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_cost bigint;
BEGIN
    SELECT unit_cost INTO v_cost FROM nova.order_items WHERE id = NEW.order_item_id;
    INSERT INTO nova.inventory_movements
        (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, unit_cost,
         reservation_id, occurred_at, operation_key)
    VALUES (NEW.warehouse_id, NEW.variant_id, NEW.inventory_id, 'SALE_SHIPMENT', -NEW.quantity, 0, v_cost,
            NEW.id, NEW.consumed_at, 'SHIP:' || NEW.id);
    RETURN NULL;
END;
$$;

-- Purchase receipts: store comes from the warehouse; lines are store SKUs.
CREATE FUNCTION nova.trg_purchase_receipts_store()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    NEW.store_id := (SELECT store_id FROM nova.warehouses WHERE id = NEW.warehouse_id);
    PERFORM nova.assert_store_access(NEW.store_id, 'INVENTORY');
    RETURN NEW;
END;
$$;
CREATE TRIGGER purchase_receipts_a_store BEFORE INSERT OR UPDATE ON nova.purchase_receipts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_purchase_receipts_store();

CREATE FUNCTION nova.trg_purchase_receipt_items_store()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_lv record;
    v_store bigint;
BEGIN
    SELECT store_id INTO v_store FROM nova.purchase_receipts WHERE id = NEW.receipt_id;
    SELECT store_id, product_variant_id INTO v_lv FROM nova.listing_variants WHERE id = NEW.listing_variant_id;
    IF NEW.listing_variant_id IS NULL OR v_lv.store_id IS DISTINCT FROM v_store THEN
        RAISE EXCEPTION 'BR-02: receipt line must be a SKU of the receiving store'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipt_items_same_store';
    END IF;
    NEW.variant_id := v_lv.product_variant_id;
    RETURN NEW;
END;
$$;
CREATE TRIGGER purchase_receipt_items_a_store BEFORE INSERT OR UPDATE ON nova.purchase_receipt_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_purchase_receipt_items_store();

CREATE OR REPLACE FUNCTION nova.trg_purchase_receipts_post()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM nova.purchase_receipt_items WHERE receipt_id = NEW.id) THEN
        RAISE EXCEPTION 'BR-INV-006: purchase receipt % has no items', NEW.receipt_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipts_not_empty';
    END IF;
    INSERT INTO nova.inventory_movements
        (warehouse_id, variant_id, listing_variant_id, movement_type, quantity_delta, on_hand_after, unit_cost,
         purchase_receipt_id, occurred_at, created_by)
    SELECT NEW.warehouse_id, i.variant_id, i.listing_variant_id, 'RECEIPT', i.quantity, 0, i.unit_cost,
           NEW.id, NEW.received_at, NEW.posted_by
    FROM nova.purchase_receipt_items i
    WHERE i.receipt_id = NEW.id
    ORDER BY i.listing_variant_id;
    RETURN NULL;
END;
$$;

-- Returned goods go back to stock only after QC, on the SAME store SKU as the order line.
CREATE OR REPLACE FUNCTION nova.trg_inventory_movements_check_restock()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    ri record;
BEGIN
    SELECT i.quantity, i.restock_decision, r.status, oi.listing_variant_id, oi.store_id INTO ri
      FROM nova.return_request_items i
      JOIN nova.return_requests r ON r.id = i.return_request_id
      JOIN nova.order_items oi ON oi.id = i.order_item_id
     WHERE i.id = NEW.return_request_item_id;
    IF ri.restock_decision <> 'RESTOCK' OR ri.status NOT IN ('RECEIVED', 'COMPLETED')
       OR ri.listing_variant_id IS DISTINCT FROM NEW.listing_variant_id OR ri.store_id IS DISTINCT FROM NEW.store_id
       OR NEW.quantity_delta > ri.quantity THEN
        RAISE EXCEPTION 'BR-05: restock must match a received, QC-passed return line of the same store SKU (≤ % units)', ri.quantity
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_restock_matches_return';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION nova.trg_inventory_movements_check_delivery_return()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_status  text;
    v_shipped integer;
BEGIN
    SELECT s.status, (SELECT sum(i.quantity) FROM nova.order_items i
                      WHERE i.seller_order_id = s.seller_order_id AND i.listing_variant_id = NEW.listing_variant_id)
      INTO v_status, v_shipped
      FROM nova.shipments s WHERE s.id = NEW.shipment_id;
    IF v_status IS DISTINCT FROM 'RETURNED' OR v_shipped IS NULL OR NEW.quantity_delta > v_shipped THEN
        RAISE EXCEPTION 'BR-05: delivery return must reference a RETURNED shipment and ≤ % shipped unit(s) of this SKU', coalesce(v_shipped, 0)
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_delivery_return_matches';
    END IF;
    RETURN NEW;
END;
$$;

-- =============================================================================
-- 2. CART
-- =============================================================================
CREATE FUNCTION nova.trg_cart_items_listing()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF NEW.listing_variant_id IS NULL THEN
        RAISE EXCEPTION 'BR-02: a cart line must reference a store SKU (listing_variant_id)'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'cart_items_listing_variant_required';
    END IF;
    NEW.variant_id := (SELECT product_variant_id FROM nova.listing_variants WHERE id = NEW.listing_variant_id);
    RETURN NEW;
END;
$$;
CREATE TRIGGER cart_items_a_listing BEFORE INSERT OR UPDATE ON nova.cart_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_cart_items_listing();

-- =============================================================================
-- 3. ORDERS: parent order (derived status), seller orders (own lifecycle), lines
-- =============================================================================
DROP TRIGGER orders_history_insert ON nova.orders;
DROP TRIGGER orders_history_update ON nova.orders;
DROP TRIGGER orders_lifecycle_guard ON nova.orders;
DROP TRIGGER orders_lifecycle_effects ON nova.orders;
DROP TRIGGER orders_create_warranty ON nova.orders;
DROP FUNCTION nova.trg_orders_history();
DROP FUNCTION nova.trg_orders_lifecycle_guard();
DROP FUNCTION nova.trg_orders_lifecycle_effects();
DROP FUNCTION nova.trg_orders_create_warranty();

CREATE OR REPLACE FUNCTION nova.trg_orders_before_write()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING_CONFIRMATION' OR NEW.payment_status <> 'UNPAID' THEN
            RAISE EXCEPTION 'BR-03: a new order must start as PENDING_CONFIRMATION / UNPAID'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_initial_state';
        END IF;
        IF NEW.checkout_request_hash IS NULL THEN
            RAISE EXCEPTION 'BR-04: checkout_request_hash is required (idempotency conflict detection)'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_request_hash_required';
        END IF;
        NEW.status_changed_at := NEW.placed_at;
        RETURN NEW;
    END IF;
    IF (NEW.order_code, NEW.user_id, NEW.payment_method, NEW.currency, NEW.subtotal_amount,
        NEW.merchandise_discount_amount, NEW.shipping_fee_amount, NEW.shipping_discount_amount,
        NEW.total_amount, NEW.checkout_idempotency_key, NEW.checkout_request_hash, NEW.placed_at,
        NEW.recipient_name, NEW.recipient_phone, NEW.shipping_province, NEW.shipping_ward, NEW.shipping_address_line)
       IS DISTINCT FROM
       (OLD.order_code, OLD.user_id, OLD.payment_method, OLD.currency, OLD.subtotal_amount,
        OLD.merchandise_discount_amount, OLD.shipping_fee_amount, OLD.shipping_discount_amount,
        OLD.total_amount, OLD.checkout_idempotency_key, OLD.checkout_request_hash, OLD.placed_at,
        OLD.recipient_name, OLD.recipient_phone, OLD.shipping_province, OLD.shipping_ward, OLD.shipping_address_line) THEN
        RAISE EXCEPTION 'BR-07: order % money/identity/address fields are immutable after checkout', OLD.order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_immutable_snapshot';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status_changed_at IS NOT DISTINCT FROM OLD.status_changed_at OR NEW.status_changed_at < OLD.status_changed_at THEN
            NEW.status_changed_at := greatest(OLD.status_changed_at, now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION nova.trg_orders_before_write() IS 'v3 parent order guard: initial state, request hash required, immutable money/identity/address. Status is derived (only nova.refresh_order_status writes it).';

-- Progress rank used to derive the parent status.
CREATE FUNCTION nova.order_status_rank(p_status text)
RETURNS integer LANGUAGE sql IMMUTABLE AS
$$ SELECT CASE p_status WHEN 'PENDING_CONFIRMATION' THEN 1 WHEN 'CONFIRMED' THEN 2 WHEN 'PACKING' THEN 3
                       WHEN 'SHIPPING' THEN 4 WHEN 'DELIVERED' THEN 5 WHEN 'COMPLETED' THEN 6 ELSE 99 END $$;

CREATE FUNCTION nova.refresh_order_status(p_order_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_new      text;
    v_changed  timestamptz;
    v_cancel   timestamptz;
    v_reason   text;
BEGIN
    SELECT CASE WHEN bool_and(status = 'CANCELLED') THEN 'CANCELLED'
                ELSE (array_agg(status ORDER BY nova.order_status_rank(status)) FILTER (WHERE status <> 'CANCELLED'))[1] END,
           max(status_changed_at),
           max(cancelled_at),
           CASE WHEN count(DISTINCT cancel_reason_code) FILTER (WHERE status = 'CANCELLED') = 1
                     AND min(cancel_reason_code) FILTER (WHERE status = 'CANCELLED') IN
                         ('CUSTOMER_REQUEST', 'OUT_OF_STOCK', 'PAYMENT_FAILED', 'PAYMENT_TIMEOUT', 'UNREACHABLE_CUSTOMER',
                          'DELIVERY_FAILED', 'SUSPECTED_FRAUD')
                THEN min(cancel_reason_code) FILTER (WHERE status = 'CANCELLED') ELSE 'OTHER' END
      INTO v_new, v_changed, v_cancel, v_reason
      FROM nova.seller_orders WHERE order_id = p_order_id;
    IF v_new IS NULL THEN RETURN; END IF;

    UPDATE nova.orders
       SET status = v_new,
           status_changed_at = greatest(status_changed_at, v_changed),
           cancelled_at = CASE WHEN v_new = 'CANCELLED' THEN v_cancel END,
           cancel_reason_code = CASE WHEN v_new = 'CANCELLED' THEN v_reason END,
           version = version + 1
     WHERE id = p_order_id AND status IS DISTINCT FROM v_new;
END;
$$;
COMMENT ON FUNCTION nova.refresh_order_status(bigint) IS 'Derives the parent order status from its seller orders: CANCELLED if all are cancelled, else the least advanced non-cancelled status. Never copies one status onto other seller orders.';

-- Totals: parent = Σ seller orders; seller order = Σ lines; v3 orders need an address snapshot.
CREATE OR REPLACE FUNCTION nova.assert_order_totals(p_order_id bigint)
RETURNS void
LANGUAGE plpgsql AS
$$
DECLARE
    o record;
    s record;
    v_bad text;
BEGIN
    SELECT * INTO o FROM nova.orders WHERE id = p_order_id;
    SELECT count(*) AS n, coalesce(sum(subtotal_amount), 0) AS sub, coalesce(sum(discount_amount), 0) AS disc,
           coalesce(sum(shipping_fee_amount), 0) AS ship, coalesce(sum(total_amount), 0) AS tot
      INTO s FROM nova.seller_orders WHERE order_id = p_order_id;

    IF s.n = 0 THEN
        v_bad := 'no seller order';
    ELSIF o.subtotal_amount <> s.sub OR o.merchandise_discount_amount <> s.disc
          OR o.shipping_fee_amount - o.shipping_discount_amount <> s.ship OR o.total_amount <> s.tot THEN
        v_bad := format('parent totals %s/%s/%s/%s ≠ Σ seller orders %s/%s/%s/%s', o.subtotal_amount,
                        o.merchandise_discount_amount, o.shipping_fee_amount - o.shipping_discount_amount, o.total_amount,
                        s.sub, s.disc, s.ship, s.tot);
    ELSIF EXISTS (SELECT 1 FROM nova.seller_orders so
                  LEFT JOIN LATERAL (SELECT count(*) AS n, coalesce(sum(line_subtotal), 0) AS sub,
                                            coalesce(sum(discount_amount), 0) AS disc
                                     FROM nova.order_items WHERE seller_order_id = so.id) i ON true
                  WHERE so.order_id = p_order_id AND (i.n = 0 OR so.subtotal_amount <> i.sub OR so.discount_amount <> i.disc)) THEN
        v_bad := 'a seller order has no lines or its totals differ from Σ lines';
    ELSIF EXISTS (SELECT 1 FROM nova.order_items WHERE order_id = p_order_id AND seller_order_id IS NULL) THEN
        v_bad := 'order line without seller order';
    ELSIF o.checkout_request_hash IS NOT NULL AND NOT EXISTS (SELECT 1 FROM nova.order_address_snapshots WHERE order_id = p_order_id) THEN
        v_bad := 'missing address snapshot';
    ELSIF EXISTS (SELECT 1 FROM nova.order_discounts WHERE order_id = p_order_id)
          AND (o.merchandise_discount_amount <> (SELECT coalesce(sum(amount), 0) FROM nova.order_discounts WHERE order_id = p_order_id AND target = 'MERCHANDISE')
            OR o.shipping_discount_amount <> (SELECT coalesce(sum(amount), 0) FROM nova.order_discounts WHERE order_id = p_order_id AND target = 'SHIPPING')) THEN
        v_bad := 'legacy voucher totals differ';
    END IF;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'BR-03: order % is inconsistent at commit: %', o.order_code, v_bad
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_totals_match_lines';
    END IF;
END;
$$;
COMMENT ON FUNCTION nova.assert_order_totals(bigint) IS 'Commit-time check (deferred): parent = Σ seller orders = Σ lines, every seller order has lines, v3 orders have an address snapshot. Any failure rolls back the whole checkout.';

CREATE OR REPLACE FUNCTION nova.trg_assert_order_totals()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_TABLE_NAME = 'orders' THEN
        PERFORM nova.assert_order_totals(NEW.id);
    ELSE
        PERFORM nova.assert_order_totals(NEW.order_id);
    END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER seller_orders_totals_match AFTER INSERT ON nova.seller_orders
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_order_totals();

-- ---------------------------------------------------------------- seller orders
CREATE FUNCTION nova.trg_seller_orders_before_write()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    o      record;
    st     record;
    v_n    integer;
    v_actor bigint := nova.current_actor_id();
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO o FROM nova.orders WHERE id = NEW.order_id;
        SELECT s.status AS store_status, s.name, se.status AS seller_status INTO st
          FROM nova.stores s JOIN nova.sellers se ON se.id = s.seller_id WHERE s.id = NEW.store_id;
        IF o.status <> 'PENDING_CONFIRMATION' OR NEW.status <> 'PENDING_CONFIRMATION' THEN
            RAISE EXCEPTION 'BR-03: seller orders are created at checkout as PENDING_CONFIRMATION'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_initial_state';
        END IF;
        IF st.store_status <> 'ACTIVE' OR st.seller_status <> 'APPROVED' THEN
            RAISE EXCEPTION 'BR-03: store % cannot take orders (store %, seller %)', NEW.store_id, st.store_status, st.seller_status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_store_active';
        END IF;
        PERFORM 1 FROM nova.orders WHERE id = NEW.order_id FOR UPDATE;       -- serialise code letters
        SELECT count(*) INTO v_n FROM nova.seller_orders WHERE order_id = NEW.order_id;
        NEW.seller_order_code := o.order_code || '-' || chr(65 + v_n);
        NEW.store_name        := st.name;
        NEW.placed_at         := o.placed_at;
        NEW.status_changed_at := o.placed_at;
        RETURN NEW;
    END IF;

    IF (NEW.seller_order_code, NEW.order_id, NEW.store_id, NEW.store_name, NEW.subtotal_amount, NEW.discount_amount,
        NEW.shipping_fee_amount, NEW.total_amount, NEW.placed_at)
       IS DISTINCT FROM (OLD.seller_order_code, OLD.order_id, OLD.store_id, OLD.store_name, OLD.subtotal_amount,
        OLD.discount_amount, OLD.shipping_fee_amount, OLD.total_amount, OLD.placed_at) THEN
        RAISE EXCEPTION 'BR-07: seller order % identity/money fields are immutable', OLD.seller_order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_immutable';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT EXISTS (SELECT 1 FROM nova.order_status_transitions t WHERE t.from_status = OLD.status AND t.to_status = NEW.status) THEN
            RAISE EXCEPTION 'BR-06: invalid seller order transition % → % (%)', OLD.status, NEW.status, OLD.seller_order_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_status_transition';
        END IF;
        -- who may move it: the customer may cancel a pending seller order; otherwise the store (ORDERS) or platform/system
        IF NOT (NEW.status = 'CANCELLED' AND OLD.status = 'PENDING_CONFIRMATION'
                AND v_actor = (SELECT user_id FROM nova.orders WHERE id = NEW.order_id)) THEN
            PERFORM nova.assert_store_access(NEW.store_id, 'ORDERS');
        END IF;
        IF NEW.status_changed_at IS NOT DISTINCT FROM OLD.status_changed_at THEN
            NEW.status_changed_at := now();
        ELSIF NEW.status_changed_at < OLD.status_changed_at THEN
            RAISE EXCEPTION 'BR-06: status_changed_at cannot go back in time'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_status_time_monotonic';
        END IF;
        CASE NEW.status
            WHEN 'CONFIRMED' THEN NEW.confirmed_at := NEW.status_changed_at;
            WHEN 'PACKING'   THEN NEW.packing_at   := NEW.status_changed_at;
            WHEN 'SHIPPING'  THEN NEW.shipped_at   := NEW.status_changed_at;
            WHEN 'DELIVERED' THEN NEW.delivered_at := NEW.status_changed_at;
            WHEN 'COMPLETED' THEN NEW.completed_at := NEW.status_changed_at;
            WHEN 'CANCELLED' THEN
                NEW.cancelled_at := NEW.status_changed_at;
                NEW.cancelled_by := coalesce(NEW.cancelled_by, v_actor);
            ELSE NULL;
        END CASE;
    ELSE
        IF NEW.status_changed_at IS DISTINCT FROM OLD.status_changed_at
           OR (NEW.confirmed_at, NEW.packing_at, NEW.shipped_at, NEW.delivered_at, NEW.completed_at, NEW.cancelled_at)
              IS DISTINCT FROM (OLD.confirmed_at, OLD.packing_at, OLD.shipped_at, OLD.delivered_at, OLD.completed_at, OLD.cancelled_at) THEN
            RAISE EXCEPTION 'BR-06: milestone timestamps change only together with a status change'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_milestones_managed';
        END IF;
        PERFORM nova.assert_store_access(NEW.store_id, 'ORDERS');
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER seller_orders_before_write BEFORE INSERT OR UPDATE ON nova.seller_orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_seller_orders_before_write();
CREATE TRIGGER seller_orders_no_delete BEFORE DELETE ON nova.seller_orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_seller_orders_lifecycle_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_shipment text;
BEGIN
    SELECT s.status INTO v_shipment FROM nova.shipments s WHERE s.seller_order_id = NEW.id AND s.status <> 'CANCELLED';
    IF NEW.status = 'SHIPPING' AND coalesce(v_shipment, '') NOT IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED') THEN
        RAISE EXCEPTION 'BR-06: seller order % cannot be SHIPPING without a picked-up shipment', NEW.seller_order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_shipping_requires_shipment';
    ELSIF NEW.status = 'DELIVERED' AND coalesce(v_shipment, '') <> 'DELIVERED' THEN
        RAISE EXCEPTION 'BR-06: seller order % cannot be DELIVERED before its shipment is delivered', NEW.seller_order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_delivered_requires_shipment';
    ELSIF NEW.status = 'COMPLETED' AND NOT EXISTS (SELECT 1 FROM nova.payment_allocations a
                                                   WHERE a.seller_order_id = NEW.id AND a.status = 'COLLECTED') THEN
        RAISE EXCEPTION 'BR-08: seller order % cannot be COMPLETED before its money is collected', NEW.seller_order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_completed_requires_payment';
    ELSIF NEW.status = 'CANCELLED' AND OLD.status = 'SHIPPING' AND coalesce(v_shipment, '') NOT IN ('FAILED', 'RETURNED') THEN
        RAISE EXCEPTION 'BR-06: a shipping seller order can only be cancelled after a failed/returned delivery'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_cancel_in_transit';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER seller_orders_lifecycle_guard BEFORE UPDATE OF status ON nova.seller_orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_seller_orders_lifecycle_guard();

CREATE FUNCTION nova.trg_seller_orders_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    INSERT INTO nova.order_status_history (order_id, seller_order_id, from_status, to_status, changed_at, changed_by, note)
    VALUES (NEW.order_id, NEW.id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END, NEW.status, NEW.status_changed_at,
            nova.current_actor_id(),
            CASE WHEN NEW.status = 'CANCELLED' THEN left(NEW.cancel_reason_code || coalesce(': ' || NEW.cancel_note, ''), 500) END);
    RETURN NULL;
END;
$$;
CREATE TRIGGER seller_orders_history_insert AFTER INSERT ON nova.seller_orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_seller_orders_history();
CREATE TRIGGER seller_orders_history_update AFTER UPDATE OF status ON nova.seller_orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_seller_orders_history();

-- ---------------------------------------------------------------- order lines (store SKU snapshot)
CREATE OR REPLACE FUNCTION nova.trg_order_items_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    so  record;
    lv  record;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-07: order lines are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
    ELSIF TG_OP = 'INSERT' THEN
        SELECT id, order_id, store_id, status, store_name INTO so FROM nova.seller_orders WHERE id = NEW.seller_order_id;
        IF NOT FOUND OR so.status <> 'PENDING_CONFIRMATION' THEN
            RAISE EXCEPTION 'BR-03: lines can only be added to a seller order at checkout'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
        END IF;
        SELECT v.*, coalesce(pl.title_override, p.name) AS title, pv.variant_name AS master_name, pv.option_values AS opts,
               pv.sku AS master_code, coalesce(pl.warranty_policy_id, p.warranty_policy_id) AS policy_id,
               (SELECT url FROM nova.product_images im WHERE im.product_id = p.id AND im.is_primary) AS img
          INTO lv
          FROM nova.v_public_listing_variants pub
          JOIN nova.listing_variants v ON v.id = pub.listing_variant_id
          JOIN nova.product_listings pl ON pl.id = v.listing_id
          JOIN nova.products p ON p.id = v.product_id
          JOIN nova.product_variants pv ON pv.id = v.product_variant_id
         WHERE pub.listing_variant_id = NEW.listing_variant_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'BR-03: store SKU % is not publicly sellable (listing/store/product not approved or active)', NEW.listing_variant_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_listing_not_sellable';
        END IF;
        IF lv.store_id <> so.store_id THEN
            RAISE EXCEPTION 'BR-02: SKU % belongs to another store than seller order %', NEW.listing_variant_id, NEW.seller_order_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_listing_variant_fk';
        END IF;
        -- price comes from the database; a stale client/backend price is a conflict, never silently accepted
        IF NEW.unit_price IS NOT NULL AND NEW.unit_price <> lv.price_vnd THEN
            RAISE EXCEPTION 'BR-07: price of % changed (% → %), checkout must be re-confirmed', lv.seller_sku, NEW.unit_price, lv.price_vnd
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_price_changed';
        END IF;
        NEW.order_id      := so.order_id;
        NEW.store_id      := so.store_id;
        NEW.store_name    := so.store_name;
        NEW.product_id    := lv.product_id;
        NEW.variant_id    := lv.product_variant_id;
        NEW.sku           := lv.master_code;
        NEW.seller_sku    := lv.seller_sku;
        NEW.product_name  := lv.title;
        NEW.variant_name  := lv.master_name;
        NEW.option_values := coalesce(lv.opts, '{}'::jsonb);
        NEW.image_url     := lv.img;
        NEW.unit_price    := lv.price_vnd;
        NEW.unit_cost     := lv.cost_price_vnd;
        NEW.discount_amount := coalesce(NEW.discount_amount, 0);
        NEW.line_subtotal := lv.price_vnd * NEW.quantity;
        NEW.line_total    := NEW.line_subtotal - NEW.discount_amount;
        SELECT CASE WHEN w.duration_months > 0 THEN w.id END, CASE WHEN w.duration_months > 0 THEN w.provider END,
               coalesce(w.duration_months, 0), CASE WHEN w.duration_months > 0 THEN w.terms END
          INTO NEW.warranty_policy_id, NEW.warranty_provider, NEW.warranty_months, NEW.warranty_terms
          FROM (SELECT 1) x LEFT JOIN nova.warranty_policies w ON w.id = lv.policy_id;
        RETURN NEW;
    END IF;
    IF (NEW.order_id, NEW.variant_id, NEW.product_id, NEW.sku, NEW.product_name, NEW.variant_name, NEW.option_values,
        NEW.image_url, NEW.unit_price, NEW.unit_cost, NEW.quantity, NEW.line_subtotal, NEW.discount_amount, NEW.line_total,
        NEW.warranty_policy_id, NEW.warranty_provider, NEW.warranty_months, NEW.warranty_terms, NEW.source_bundle_id,
        NEW.created_at, NEW.seller_order_id, NEW.store_id, NEW.listing_variant_id, NEW.seller_sku, NEW.store_name)
       IS DISTINCT FROM
       (OLD.order_id, OLD.variant_id, OLD.product_id, OLD.sku, OLD.product_name, OLD.variant_name, OLD.option_values,
        OLD.image_url, OLD.unit_price, OLD.unit_cost, OLD.quantity, OLD.line_subtotal, OLD.discount_amount, OLD.line_total,
        OLD.warranty_policy_id, OLD.warranty_provider, OLD.warranty_months, OLD.warranty_terms, OLD.source_bundle_id,
        OLD.created_at, OLD.seller_order_id, OLD.store_id, OLD.listing_variant_id, OLD.seller_sku, OLD.store_name) THEN
        RAISE EXCEPTION 'BR-07: order line % is an immutable snapshot', OLD.id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
    END IF;
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION nova.trg_order_items_guard() IS 'v3: a line can only be added at checkout for a publicly sellable SKU of the seller order''s store; the database sets price and snapshot (name, master code, seller SKU, store name, warranty). Immutable afterwards except the return counter.';

CREATE FUNCTION nova.trg_order_address_snapshots_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF (SELECT status FROM nova.orders WHERE id = NEW.order_id) <> 'PENDING_CONFIRMATION'
       OR EXISTS (SELECT 1 FROM nova.seller_orders WHERE order_id = NEW.order_id AND status <> 'PENDING_CONFIRMATION') THEN
        RAISE EXCEPTION 'BR-07: the address snapshot is written once at checkout'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_address_snapshots_append_only';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_address_snapshots_guard BEFORE INSERT ON nova.order_address_snapshots
    FOR EACH ROW EXECUTE FUNCTION nova.trg_order_address_snapshots_guard();

-- Idempotency lookup for the backend: same key + same hash → existing order; different hash → conflict.
CREATE FUNCTION nova.find_checkout(p_user_id bigint, p_key uuid, p_request_hash bytea)
RETURNS bigint
LANGUAGE plpgsql STABLE AS
$$
DECLARE
    v_id   bigint;
    v_hash bytea;
BEGIN
    SELECT id, checkout_request_hash INTO v_id, v_hash FROM nova.orders
     WHERE user_id = p_user_id AND checkout_idempotency_key = p_key;
    IF v_id IS NOT NULL AND v_hash IS DISTINCT FROM p_request_hash THEN
        RAISE EXCEPTION 'BR-04: idempotency key % was already used with a different checkout payload', p_key
            USING ERRCODE = 'unique_violation', CONSTRAINT = 'orders_idempotency_conflict';
    END IF;
    RETURN v_id;
END;
$$;
COMMENT ON FUNCTION nova.find_checkout(bigint, uuid, bytea) IS 'Checkout idempotency (BR-04): returns the order already created for (user, key) when the payload hash matches, NULL when the key is new, raises orders_idempotency_conflict when the same key comes with another payload.';

-- =============================================================================
-- 4. PAYMENTS: allocations per seller order, COD collected only at delivery
-- =============================================================================
-- With COD, one store may already have collected (and refund) while another has not delivered:
-- the refund cap moves to the allocation level (payment_allocations_refund_only_collected_ck).
ALTER TABLE nova.payments DROP CONSTRAINT payments_refund_only_succeeded_ck;

CREATE FUNCTION nova.trg_payment_allocations_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    so record;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT store_id, total_amount INTO so FROM nova.seller_orders WHERE id = NEW.seller_order_id;
        NEW.store_id := so.store_id;
        IF NEW.amount IS NULL THEN NEW.amount := so.total_amount; END IF;
        IF NEW.amount <> so.total_amount OR NEW.status <> 'PENDING' OR NEW.refunded_amount <> 0 THEN
            RAISE EXCEPTION 'BR-08: allocation must be PENDING and equal to the seller order total (%)', so.total_amount
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_allocations_amount_matches';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.payment_id, NEW.order_id, NEW.seller_order_id, NEW.store_id, NEW.amount)
       IS DISTINCT FROM (OLD.payment_id, OLD.order_id, OLD.seller_order_id, OLD.store_id, OLD.amount) THEN
        RAISE EXCEPTION 'BR-08: allocation identity/amount is immutable'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_allocations_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('COLLECTED', 'VOIDED') THEN
            RAISE EXCEPTION 'BR-08: invalid allocation transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_allocations_status_transition';
        END IF;
        IF NEW.status = 'COLLECTED' THEN NEW.collected_at := coalesce(NEW.collected_at, now()); END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER payment_allocations_guard BEFORE INSERT OR UPDATE ON nova.payment_allocations
    FOR EACH ROW EXECUTE FUNCTION nova.trg_payment_allocations_guard();
CREATE TRIGGER payment_allocations_no_delete BEFORE DELETE ON nova.payment_allocations
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

-- Σ allocations of a payment must equal the payment (checked at COMMIT).
CREATE FUNCTION nova.assert_payment_allocations(p_payment_id bigint)
RETURNS void
LANGUAGE plpgsql AS
$$
DECLARE
    v_amount bigint;
    v_sum    bigint;
BEGIN
    SELECT p.amount, (SELECT coalesce(sum(a.amount), 0) FROM nova.payment_allocations a WHERE a.payment_id = p.id)
      INTO v_amount, v_sum FROM nova.payments p WHERE p.id = p_payment_id;
    IF v_sum <> v_amount THEN
        RAISE EXCEPTION 'BR-08: Σ allocations % ≠ payment amount % (payment %)', v_sum, v_amount, p_payment_id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'payment_allocations_sum_matches';
    END IF;
END;
$$;
CREATE FUNCTION nova.trg_assert_payment_allocations()
RETURNS trigger LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_TABLE_NAME = 'payments' THEN PERFORM nova.assert_payment_allocations(NEW.id);
    ELSE PERFORM nova.assert_payment_allocations(NEW.payment_id); END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER payments_allocations_match AFTER INSERT ON nova.payments
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_payment_allocations();
CREATE CONSTRAINT TRIGGER payment_allocations_sum_match AFTER INSERT ON nova.payment_allocations
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_payment_allocations();

-- Online payment confirmed → every pending allocation collected; failed attempt → allocations void.
CREATE FUNCTION nova.trg_payments_allocations_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    IF NEW.status = 'SUCCEEDED' THEN
        UPDATE nova.payment_allocations SET status = 'COLLECTED', collected_at = NEW.succeeded_at
         WHERE payment_id = NEW.id AND status = 'PENDING';
    ELSIF NEW.status IN ('FAILED', 'CANCELLED', 'EXPIRED') THEN
        UPDATE nova.payment_allocations SET status = 'VOIDED' WHERE payment_id = NEW.id AND status = 'PENDING';
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER payments_allocations_follow AFTER UPDATE OF status ON nova.payments
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_payments_allocations_follow();

-- COD: when no allocation is pending any more, the payment is settled by the allocations.
CREATE FUNCTION nova.refresh_payment_from_allocations(p_payment_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_pending   integer;
    v_collected integer;
    v_last      timestamptz;
BEGIN
    SELECT count(*) FILTER (WHERE status = 'PENDING'), count(*) FILTER (WHERE status = 'COLLECTED'), max(collected_at)
      INTO v_pending, v_collected, v_last
      FROM nova.payment_allocations WHERE payment_id = p_payment_id;
    IF v_pending > 0 THEN RETURN; END IF;
    UPDATE nova.payments
       SET status = CASE WHEN v_collected > 0 THEN 'SUCCEEDED' ELSE 'CANCELLED' END,
           succeeded_at = CASE WHEN v_collected > 0 THEN v_last END,
           failure_code = CASE WHEN v_collected > 0 THEN NULL ELSE 'ALL_SELLER_ORDERS_CANCELLED' END
     WHERE id = p_payment_id AND method = 'COD' AND status IN ('INITIATED', 'PENDING');
END;
$$;

CREATE FUNCTION nova.trg_payment_allocations_after()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    PERFORM nova.refresh_payment_from_allocations(NEW.payment_id);
    IF NEW.status = 'COLLECTED' THEN
        PERFORM nova.post_seller_order_revenue(NEW.seller_order_id);
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER payment_allocations_after AFTER UPDATE OF status ON nova.payment_allocations
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_payment_allocations_after();

-- Refunds: per allocation (and still per payment for the parent payment status).
CREATE OR REPLACE FUNCTION nova.trg_refunds_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    a record;
    v_payment_status text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING' THEN
            RAISE EXCEPTION 'BR-08: a refund starts as PENDING'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
        END IF;
        IF NEW.payment_allocation_id IS NULL THEN
            RAISE EXCEPTION 'BR-08: a v3 refund must target a payment allocation (seller order)'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_allocation_required';
        END IF;
        -- Lock the allocation, then the payment (stable order). CHECKs reject over-refunds (BR-08).
        UPDATE nova.payment_allocations SET refunded_amount = refunded_amount + NEW.amount
         WHERE id = NEW.payment_allocation_id
        RETURNING payment_id, seller_order_id, status INTO a;
        IF a.status <> 'COLLECTED' THEN
            RAISE EXCEPTION 'BR-08: only collected money can be refunded'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_payment_succeeded';
        END IF;
        IF a.payment_id <> NEW.payment_id THEN
            RAISE EXCEPTION 'BR-08: allocation belongs to another payment'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_allocation_fk';
        END IF;
        UPDATE nova.payments SET refunded_amount = refunded_amount + NEW.amount
         WHERE id = NEW.payment_id RETURNING status INTO v_payment_status;
        NEW.seller_order_id := a.seller_order_id;
        NEW.merchandise_amount := coalesce(NEW.merchandise_amount,
            least(NEW.amount, (SELECT subtotal_amount - discount_amount FROM nova.seller_orders WHERE id = a.seller_order_id)));
        NEW.requested_by := coalesce(NEW.requested_by, nova.current_actor_id());
        RETURN NEW;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-08: refunds are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
    END IF;
    IF (NEW.payment_id, NEW.order_id, NEW.amount, NEW.idempotency_key, NEW.requested_at, NEW.return_request_id,
        NEW.payment_allocation_id, NEW.seller_order_id, NEW.merchandise_amount)
       IS DISTINCT FROM (OLD.payment_id, OLD.order_id, OLD.amount, OLD.idempotency_key, OLD.requested_at, OLD.return_request_id,
        OLD.payment_allocation_id, OLD.seller_order_id, OLD.merchandise_amount) THEN
        RAISE EXCEPTION 'BR-08: refund % amount/identity fields are immutable', OLD.refund_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('SUCCEEDED', 'FAILED', 'CANCELLED') THEN
            RAISE EXCEPTION 'BR-08: invalid refund transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
        END IF;
        NEW.processed_at := coalesce(NEW.processed_at, now());
        IF NEW.status IN ('FAILED', 'CANCELLED') THEN
            UPDATE nova.payment_allocations SET refunded_amount = refunded_amount - OLD.amount WHERE id = OLD.payment_allocation_id;
            UPDATE nova.payments SET refunded_amount = refunded_amount - OLD.amount WHERE id = OLD.payment_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION nova.trg_refunds_ledger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    PERFORM nova.post_refund_ledger(NEW.id);
    RETURN NULL;
END;
$$;
CREATE TRIGGER refunds_ledger AFTER UPDATE OF status ON nova.refunds
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'SUCCEEDED')
    EXECUTE FUNCTION nova.trg_refunds_ledger();

-- =============================================================================
-- 5. COMMISSION, LEDGER, SETTLEMENT, PAYOUT
-- =============================================================================
CREATE FUNCTION nova.select_commission_rule(p_store_id bigint, p_at timestamptz)
RETURNS bigint
LANGUAGE sql STABLE AS
$$
    SELECT id FROM nova.commission_rules
    WHERE status = 'ACTIVE' AND effective_from <= p_at AND (effective_to IS NULL OR effective_to > p_at)
      AND (scope = 'PLATFORM_DEFAULT' OR (scope = 'STORE' AND store_id = p_store_id))
    ORDER BY CASE scope WHEN 'STORE' THEN 1 ELSE 2 END
    LIMIT 1
$$;
COMMENT ON FUNCTION nova.select_commission_rule(bigint, timestamptz) IS 'Rule selection (at checkout time = order placed_at): an ACTIVE STORE rule wins over the PLATFORM_DEFAULT rule. NULL when nothing applies.';

-- Commission snapshot created automatically with the seller order (not for the platform-operated store).
CREATE FUNCTION nova.trg_seller_orders_commission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_rule bigint;
    v_rate integer;
    v_base bigint := NEW.subtotal_amount - NEW.discount_amount;
BEGIN
    IF EXISTS (SELECT 1 FROM nova.stores s JOIN nova.sellers se ON se.id = s.seller_id
               WHERE s.id = NEW.store_id AND se.is_platform_operated) THEN
        RETURN NULL;     -- Nova selling its own stock: no commission, no payable
    END IF;
    v_rule := nova.select_commission_rule(NEW.store_id, NEW.placed_at);
    IF v_rule IS NULL THEN
        RAISE EXCEPTION 'BR-09: no active commission rule for store % at %', NEW.store_id, NEW.placed_at
            USING ERRCODE = 'check_violation', CONSTRAINT = 'commission_rule_required';
    END IF;
    SELECT rate_bps INTO v_rate FROM nova.commission_rules WHERE id = v_rule;
    INSERT INTO nova.commission_records (seller_order_id, store_id, rule_id, rate_bps_snapshot, base_amount, fee_amount, created_at)
    VALUES (NEW.id, NEW.store_id, v_rule, v_rate, v_base, (v_base * v_rate) / 10000, NEW.placed_at);
    RETURN NULL;
END;
$$;
CREATE TRIGGER seller_orders_commission AFTER INSERT ON nova.seller_orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_seller_orders_commission();

CREATE FUNCTION nova.trg_commission_records_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-09: commission records are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'commission_records_immutable';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF (NEW.seller_order_id, NEW.store_id, NEW.rule_id, NEW.rate_bps_snapshot, NEW.base_amount, NEW.fee_amount, NEW.created_at)
           IS DISTINCT FROM (OLD.seller_order_id, OLD.store_id, OLD.rule_id, OLD.rate_bps_snapshot, OLD.base_amount, OLD.fee_amount, OLD.created_at)
           OR (NEW.status IS DISTINCT FROM OLD.status AND (OLD.status <> 'PENDING' OR NEW.status NOT IN ('RECOGNIZED', 'CANCELLED')))
           OR (NEW.reversed_amount <> OLD.reversed_amount AND NEW.status <> 'RECOGNIZED') THEN
            RAISE EXCEPTION 'BR-09: commission snapshot is immutable (only PENDING → RECOGNIZED/CANCELLED and reversals of recognised commission)'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'commission_records_immutable';
        END IF;
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER commission_records_guard BEFORE UPDATE OR DELETE ON nova.commission_records
    FOR EACH ROW EXECUTE FUNCTION nova.trg_commission_records_guard();

-- Recognition: a delivered seller order whose money is collected → SALE_CREDIT + COMMISSION_DEBIT, once.
CREATE FUNCTION nova.post_seller_order_revenue(p_seller_order_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    so record;
    a  record;
    c  record;
    v_at timestamptz;
BEGIN
    SELECT so.*, st.payout_hold_days, se.is_platform_operated INTO so
      FROM nova.seller_orders so JOIN nova.stores st ON st.id = so.store_id JOIN nova.sellers se ON se.id = st.seller_id
     WHERE so.id = p_seller_order_id;
    IF so.is_platform_operated OR so.status NOT IN ('DELIVERED', 'COMPLETED') THEN RETURN; END IF;
    SELECT * INTO a FROM nova.payment_allocations WHERE seller_order_id = p_seller_order_id AND status = 'COLLECTED' LIMIT 1;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT * INTO c FROM nova.commission_records WHERE seller_order_id = p_seller_order_id;
    v_at := greatest(so.delivered_at, a.collected_at);

    INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key,
                                            description, occurred_at, available_at)
    VALUES (so.store_id, so.id, 'SALE_CREDIT', a.amount, 'SO:' || so.id || ':SALE',
            'Tiền bán đơn ' || so.seller_order_code, v_at, v_at + make_interval(days => so.payout_hold_days))
    ON CONFLICT (event_key) DO NOTHING;
    IF c.fee_amount > 0 THEN
        INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key,
                                                commission_record_id, description, occurred_at, available_at)
        VALUES (so.store_id, so.id, 'COMMISSION_DEBIT', -c.fee_amount, 'SO:' || so.id || ':COMMISSION', c.id,
                format('Hoa hồng %s bps trên %s đ', c.rate_bps_snapshot, c.base_amount), v_at,
                v_at + make_interval(days => so.payout_hold_days))
        ON CONFLICT (event_key) DO NOTHING;
    END IF;
    UPDATE nova.commission_records SET status = 'RECOGNIZED', recognized_at = v_at
     WHERE seller_order_id = p_seller_order_id AND status = 'PENDING';
END;
$$;
COMMENT ON FUNCTION nova.post_seller_order_revenue(bigint) IS 'Idempotent (event_key) posting of SALE_CREDIT (= allocation amount, incl. store shipping fee) and COMMISSION_DEBIT when a seller order is delivered AND its money collected. Available for settlement after the store payout_hold_days.';

CREATE FUNCTION nova.post_refund_ledger(p_refund_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    r record;
    c record;
    v_rev bigint;
BEGIN
    SELECT rf.*, so.store_id INTO r FROM nova.refunds rf JOIN nova.seller_orders so ON so.id = rf.seller_order_id
     WHERE rf.id = p_refund_id AND rf.status = 'SUCCEEDED';
    IF NOT FOUND THEN RETURN; END IF;
    -- No sale was credited yet (e.g. cancelled before delivery): nothing to reverse in the ledger.
    IF NOT EXISTS (SELECT 1 FROM nova.seller_ledger_entries WHERE event_key = 'SO:' || r.seller_order_id || ':SALE') THEN
        RETURN;
    END IF;
    INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key, refund_id,
                                            description, occurred_at, available_at)
    VALUES (r.store_id, r.seller_order_id, 'REFUND_DEBIT', -r.amount, 'RF:' || r.id || ':DEBIT', r.id,
            'Hoàn tiền ' || r.refund_code, r.processed_at, r.processed_at)
    ON CONFLICT (event_key) DO NOTHING;
    -- Commission reversal proportional to the refunded merchandise, never above what remains.
    SELECT * INTO c FROM nova.commission_records WHERE seller_order_id = r.seller_order_id FOR UPDATE;
    IF FOUND AND NOT EXISTS (SELECT 1 FROM nova.seller_ledger_entries WHERE event_key = 'RF:' || r.id || ':COMMISSION') THEN
        v_rev := least((coalesce(r.merchandise_amount, r.amount) * c.rate_bps_snapshot) / 10000, c.fee_amount - c.reversed_amount);
        IF v_rev > 0 THEN
            UPDATE nova.commission_records SET reversed_amount = reversed_amount + v_rev WHERE id = c.id;
            INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key,
                                                    refund_id, commission_record_id, description, occurred_at, available_at)
            VALUES (r.store_id, r.seller_order_id, 'COMMISSION_REVERSAL', v_rev, 'RF:' || r.id || ':COMMISSION', r.id, c.id,
                    'Hoàn hoa hồng theo ' || r.refund_code, r.processed_at, r.processed_at);
        END IF;
    END IF;
END;
$$;
COMMENT ON FUNCTION nova.post_refund_ledger(bigint) IS 'Idempotent REFUND_DEBIT (−refund) and COMMISSION_REVERSAL (+floor(merchandise × rate), capped by the remaining commission) for a successful refund of an already credited seller order.';

-- Manual corrections only by platform staff, always as new entries (never edits).
CREATE FUNCTION nova.post_ledger_adjustment(p_store_id bigint, p_amount bigint, p_description text, p_event_key text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_id bigint;
BEGIN
    IF nova.current_actor_id() IS NULL OR NOT nova.user_has_platform_role(nova.current_actor_id()) THEN
        RAISE EXCEPTION 'BR-09: ledger adjustments require a platform actor'
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'platform_role_required';
    END IF;
    INSERT INTO nova.seller_ledger_entries (store_id, entry_type, signed_amount, event_key, description, available_at, created_by)
    VALUES (p_store_id, 'ADJUSTMENT', p_amount, p_event_key, p_description, now(), nova.current_actor_id())
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;

-- Settlements
CREATE FUNCTION nova.trg_settlements_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_ok boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM nova.assert_platform_actor('create settlements');
        IF NEW.status <> 'DRAFT' OR NEW.total_amount <> 0 OR NEW.paid_amount <> 0 THEN
            RAISE EXCEPTION 'BR-09: a settlement starts as an empty DRAFT'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'settlements_status_transition';
        END IF;
        NEW.created_by := coalesce(NEW.created_by, nova.current_actor_id());
        RETURN NEW;
    END IF;
    IF (NEW.store_id, NEW.period_start, NEW.period_end) IS DISTINCT FROM (OLD.store_id, OLD.period_start, OLD.period_end)
       OR (OLD.status <> 'DRAFT' AND NEW.total_amount <> OLD.total_amount) THEN
        RAISE EXCEPTION 'BR-09: settlement store/period/total are frozen once approved'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'settlements_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'DRAFT'    THEN NEW.status IN ('APPROVED', 'CANCELLED')
            WHEN 'APPROVED' THEN NEW.status = 'PAID'
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-09: invalid settlement transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'settlements_status_transition';
        END IF;
        IF NEW.status IN ('APPROVED', 'CANCELLED') THEN
            PERFORM nova.assert_platform_actor('approve or cancel settlements');
        END IF;
        IF NEW.status = 'APPROVED' THEN
            NEW.approved_amount := NEW.total_amount;
            NEW.approved_at := coalesce(NEW.approved_at, now());
            NEW.approved_by := coalesce(NEW.approved_by, nova.current_actor_id());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER settlements_guard BEFORE INSERT OR UPDATE ON nova.settlements
    FOR EACH ROW EXECUTE FUNCTION nova.trg_settlements_guard();
CREATE TRIGGER settlements_no_delete BEFORE DELETE ON nova.settlements
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

-- A cancelled draft frees its entries for a later settlement.
CREATE FUNCTION nova.trg_settlements_cancelled()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    DELETE FROM nova.settlement_items WHERE settlement_id = NEW.id;
    RETURN NULL;
END;
$$;
CREATE TRIGGER settlements_cancelled AFTER UPDATE OF status ON nova.settlements
    FOR EACH ROW WHEN (NEW.status = 'CANCELLED' AND OLD.status = 'DRAFT')
    EXECUTE FUNCTION nova.trg_settlements_cancelled();

CREATE FUNCTION nova.trg_settlement_items_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    s record;
    e record;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'BR-09: settlement items are immutable'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'settlement_items_immutable';
    END IF;
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO s FROM nova.settlements WHERE id = NEW.settlement_id FOR UPDATE;
        SELECT * INTO e FROM nova.seller_ledger_entries WHERE id = NEW.ledger_entry_id;
        IF s.status <> 'DRAFT' THEN
            RAISE EXCEPTION 'BR-09: entries can only be added to a DRAFT settlement'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'settlement_items_immutable';
        END IF;
        IF e.available_at > (s.period_end + 1)::timestamptz THEN
            RAISE EXCEPTION 'BR-09: ledger entry % is not yet eligible (available %)', e.id, e.available_at
                USING ERRCODE = 'check_violation', CONSTRAINT = 'settlement_items_entry_eligible';
        END IF;
        NEW.store_id := s.store_id;
        NEW.amount   := e.signed_amount;
        UPDATE nova.settlements SET total_amount = total_amount + NEW.amount WHERE id = NEW.settlement_id;
        RETURN NEW;
    END IF;
    -- DELETE: only while DRAFT (or via cancellation of a draft)
    SELECT * INTO s FROM nova.settlements WHERE id = OLD.settlement_id FOR UPDATE;
    IF s.status NOT IN ('DRAFT', 'CANCELLED') THEN
        RAISE EXCEPTION 'BR-09: items of an approved settlement cannot be removed'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'settlement_items_immutable';
    END IF;
    IF s.status = 'DRAFT' THEN
        UPDATE nova.settlements SET total_amount = total_amount - OLD.amount WHERE id = OLD.settlement_id;
    END IF;
    RETURN OLD;
END;
$$;
CREATE TRIGGER settlement_items_apply BEFORE INSERT OR UPDATE OR DELETE ON nova.settlement_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_settlement_items_apply();

-- Payouts: Σ non-failed payouts ≤ approved amount (counter + CHECK on settlements.paid_amount).
CREATE FUNCTION nova.trg_payouts_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    s record;
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM nova.assert_platform_actor('execute payouts');
        UPDATE nova.settlements SET paid_amount = paid_amount + NEW.amount
         WHERE id = NEW.settlement_id RETURNING * INTO s;       -- row lock; CHECK paid ≤ approved
        IF s.status <> 'APPROVED' OR NEW.status <> 'PENDING' THEN
            RAISE EXCEPTION 'BR-09: payouts are created PENDING for an APPROVED settlement'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payouts_settlement_approved';
        END IF;
        NEW.store_id := s.store_id;
        NEW.requested_by := coalesce(NEW.requested_by, nova.current_actor_id());
        RETURN NEW;
    END IF;
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-09: payouts are never deleted' USING ERRCODE = 'check_violation', CONSTRAINT = 'payouts_status_transition';
    END IF;
    IF (NEW.settlement_id, NEW.store_id, NEW.amount, NEW.idempotency_key, NEW.requested_at)
       IS DISTINCT FROM (OLD.settlement_id, OLD.store_id, OLD.amount, OLD.idempotency_key, OLD.requested_at) THEN
        RAISE EXCEPTION 'BR-09: payout amount/identity is immutable' USING ERRCODE = 'check_violation', CONSTRAINT = 'payouts_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('SUCCEEDED', 'FAILED', 'CANCELLED') THEN
            RAISE EXCEPTION 'BR-09: invalid payout transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payouts_status_transition';
        END IF;
        PERFORM nova.assert_platform_actor('confirm payouts');
        NEW.processed_at := coalesce(NEW.processed_at, now());
        IF NEW.status IN ('FAILED', 'CANCELLED') THEN
            UPDATE nova.settlements SET paid_amount = paid_amount - OLD.amount WHERE id = OLD.settlement_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER payouts_apply BEFORE INSERT OR UPDATE OR DELETE ON nova.payouts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_payouts_apply();

CREATE FUNCTION nova.trg_payouts_settle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    UPDATE nova.settlements s SET status = 'PAID', paid_at = NEW.processed_at
     WHERE s.id = NEW.settlement_id AND s.status = 'APPROVED' AND s.paid_amount = s.approved_amount
       AND NOT EXISTS (SELECT 1 FROM nova.payouts p WHERE p.settlement_id = s.id AND p.status = 'PENDING');
    RETURN NULL;
END;
$$;
CREATE TRIGGER payouts_settle AFTER UPDATE OF status ON nova.payouts
    FOR EACH ROW WHEN (NEW.status = 'SUCCEEDED' AND OLD.status = 'PENDING')
    EXECUTE FUNCTION nova.trg_payouts_settle();

-- Store finance read API (enforces FINANCE permission in the database).
CREATE FUNCTION nova.store_finance_summary(p_store_id bigint)
RETURNS TABLE (balance bigint, unsettled bigint, unsettled_available bigint, in_approved_settlements bigint, paid_out bigint)
LANGUAGE plpgsql STABLE
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    IF nova.current_actor_id() IS NULL OR NOT nova.store_member_can(nova.current_actor_id(), p_store_id, 'FINANCE') THEN
        RAISE EXCEPTION 'BR-01: finance of store % is not visible to this user', p_store_id
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'store_access_denied';
    END IF;
    RETURN QUERY
    SELECT coalesce(sum(e.signed_amount), 0)::bigint,
           coalesce(sum(e.signed_amount) FILTER (WHERE si.id IS NULL), 0)::bigint,
           coalesce(sum(e.signed_amount) FILTER (WHERE si.id IS NULL AND e.available_at <= now()), 0)::bigint,
           coalesce(sum(e.signed_amount) FILTER (WHERE st.status = 'APPROVED'), 0)::bigint,
           (SELECT coalesce(sum(p.amount), 0) FROM nova.payouts p WHERE p.store_id = p_store_id AND p.status = 'SUCCEEDED')::bigint
    FROM nova.seller_ledger_entries e
    LEFT JOIN nova.settlement_items si ON si.ledger_entry_id = e.id
    LEFT JOIN nova.settlements st ON st.id = si.settlement_id
    WHERE e.store_id = p_store_id;
END;
$$;
COMMENT ON FUNCTION nova.store_finance_summary(bigint) IS 'Seller finance dashboard numbers, only for platform staff or members of THIS store with can_view_finance (BR-01). balance = Σ ledger; unsettled = not yet in a settlement.';

-- =============================================================================
-- 6. SELLER ORDER SIDE EFFECTS (stock, allocations, commission, warranty, parent)
-- =============================================================================
CREATE FUNCTION nova.trg_seller_orders_effects()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_row record;
    v_missing integer;
    v_start date;
BEGIN
    IF NEW.status = 'SHIPPING' THEN
        SELECT count(*) INTO v_missing FROM nova.order_items i
         WHERE i.seller_order_id = NEW.id
           AND NOT EXISTS (SELECT 1 FROM nova.inventory_reservations r WHERE r.order_item_id = i.id AND r.status = 'ACTIVE');
        IF v_missing > 0 THEN
            RAISE EXCEPTION 'BR-05: % line(s) of % have no active stock reservation', v_missing, NEW.seller_order_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_orders_shipping_requires_reservations';
        END IF;
        FOR v_row IN SELECT r.id FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id
                     WHERE i.seller_order_id = NEW.id AND r.status = 'ACTIVE' ORDER BY r.inventory_id FOR UPDATE OF r
        LOOP
            UPDATE nova.inventory_reservations SET status = 'CONSUMED', consumed_at = NEW.shipped_at WHERE id = v_row.id;
        END LOOP;

    ELSIF NEW.status = 'CANCELLED' THEN
        FOR v_row IN SELECT r.id FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id
                     WHERE i.seller_order_id = NEW.id AND r.status = 'ACTIVE' ORDER BY r.inventory_id FOR UPDATE OF r
        LOOP
            UPDATE nova.inventory_reservations SET status = 'RELEASED', released_at = NEW.cancelled_at,
                   release_reason = 'SELLER_ORDER_CANCELLED' WHERE id = v_row.id;
        END LOOP;
        -- COD money of THIS store will never be collected; online money stays collected until refunded.
        UPDATE nova.payment_allocations a SET status = 'VOIDED'
          FROM nova.payments p
         WHERE a.payment_id = p.id AND a.seller_order_id = NEW.id AND a.status = 'PENDING' AND p.method = 'COD';
        UPDATE nova.commission_records SET status = 'CANCELLED' WHERE seller_order_id = NEW.id AND status = 'PENDING';
        UPDATE nova.shipments SET status = 'CANCELLED' WHERE seller_order_id = NEW.id AND status = 'PENDING';

    ELSIF NEW.status = 'DELIVERED' THEN
        -- COD: the carrier collected this store's share at the door.
        UPDATE nova.payment_allocations a SET status = 'COLLECTED', collected_at = NEW.delivered_at
          FROM nova.payments p
         WHERE a.payment_id = p.id AND a.seller_order_id = NEW.id AND a.status = 'PENDING' AND p.method = 'COD';
        v_start := (NEW.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
        INSERT INTO nova.warranty_records (order_item_id, quantity, provider, starts_on, ends_on, created_at)
        SELECT i.id, i.quantity, i.warranty_provider, v_start,
               (v_start + make_interval(months => i.warranty_months) - interval '1 day')::date, NEW.delivered_at
          FROM nova.order_items i WHERE i.seller_order_id = NEW.id AND i.warranty_months > 0
        ON CONFLICT (order_item_id) DO NOTHING;
        PERFORM nova.post_seller_order_revenue(NEW.id);
    END IF;
    PERFORM nova.refresh_order_status(NEW.order_id);
    RETURN NULL;
END;
$$;
COMMENT ON FUNCTION nova.trg_seller_orders_effects() IS 'AFTER a seller order status change: SHIPPING consumes its reservations; CANCELLED releases them, voids its COD allocation and commission, cancels a pending shipment (other stores untouched); DELIVERED collects COD, creates warranty records and posts revenue. Always re-derives the parent status.';
CREATE TRIGGER seller_orders_effects AFTER UPDATE OF status ON nova.seller_orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_seller_orders_effects();

-- =============================================================================
-- 7. SHIPMENTS per seller order
-- =============================================================================
CREATE OR REPLACE FUNCTION nova.trg_shipments_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_ok boolean;
    so record;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT id, order_id, store_id, status INTO so FROM nova.seller_orders WHERE id = NEW.seller_order_id;
        IF NOT FOUND OR so.status NOT IN ('CONFIRMED', 'PACKING') OR NEW.status <> 'PENDING' THEN
            RAISE EXCEPTION 'BR-06: a shipment is created as PENDING for a CONFIRMED/PACKING seller order (is %)', so.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_status_transition';
        END IF;
        NEW.order_id := so.order_id;
        NEW.store_id := so.store_id;
        PERFORM nova.assert_store_access(NEW.store_id, 'ORDERS');
        RETURN NEW;
    END IF;
    IF NEW.order_id <> OLD.order_id OR NEW.provider_id <> OLD.provider_id
       OR NEW.seller_order_id IS DISTINCT FROM OLD.seller_order_id OR NEW.store_id IS DISTINCT FROM OLD.store_id
       OR (OLD.tracking_number IS NOT NULL AND NEW.tracking_number IS DISTINCT FROM OLD.tracking_number) THEN
        RAISE EXCEPTION 'BR-06: shipment % order/carrier/tracking number cannot be changed', OLD.shipment_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'PENDING'    THEN NEW.status IN ('PICKED_UP', 'CANCELLED')
            WHEN 'PICKED_UP'  THEN NEW.status IN ('IN_TRANSIT', 'DELIVERED', 'FAILED')
            WHEN 'IN_TRANSIT' THEN NEW.status IN ('DELIVERED', 'FAILED')
            WHEN 'FAILED'     THEN NEW.status IN ('IN_TRANSIT', 'RETURNED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-06: invalid shipment transition % → % (%)', OLD.status, NEW.status, OLD.shipment_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_status_transition';
        END IF;
        CASE NEW.status
            WHEN 'PICKED_UP' THEN NEW.picked_up_at := coalesce(NEW.picked_up_at, now());
            WHEN 'DELIVERED' THEN NEW.delivered_at := coalesce(NEW.delivered_at, now());
            WHEN 'FAILED'    THEN NEW.failed_at    := coalesce(NEW.failed_at, now());
            WHEN 'RETURNED'  THEN NEW.returned_at  := coalesce(NEW.returned_at, now());
            ELSE NULL;
        END CASE;
        IF NEW.status IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED') AND NEW.tracking_number IS NULL
           AND (SELECT code FROM nova.shipping_providers WHERE id = NEW.provider_id) <> 'NOVA_SELF' THEN
            RAISE EXCEPTION 'BR-06: a carrier shipment needs a tracking number once picked up'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_tracking_required';
        END IF;
    END IF;
    IF NEW.store_id IS NOT NULL THEN
        PERFORM nova.assert_store_access(NEW.store_id, 'ORDERS');
    END IF;
    RETURN NEW;
END;
$$;

-- =============================================================================
-- 8. NOVA CARE scoped to seller orders
-- =============================================================================
CREATE OR REPLACE FUNCTION nova.trg_support_tickets_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_owner bigint;
    v_ok boolean;
    so record;
    v_actor bigint := nova.current_actor_id();
BEGIN
    IF TG_OP = 'INSERT' OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.customer_id <> OLD.customer_id
       OR NEW.seller_order_id IS DISTINCT FROM OLD.seller_order_id OR NEW.order_item_id IS DISTINCT FROM OLD.order_item_id THEN
        IF NEW.order_item_id IS NOT NULL AND NEW.seller_order_id IS NULL THEN
            SELECT seller_order_id INTO NEW.seller_order_id FROM nova.order_items WHERE id = NEW.order_item_id;
        END IF;
        IF NEW.seller_order_id IS NOT NULL THEN
            SELECT order_id, store_id INTO so FROM nova.seller_orders WHERE id = NEW.seller_order_id;
            NEW.order_id := so.order_id;
            NEW.store_id := so.store_id;
        END IF;
        IF NEW.order_id IS NOT NULL THEN
            SELECT user_id INTO v_owner FROM nova.orders WHERE id = NEW.order_id;
            IF v_owner <> NEW.customer_id THEN
                RAISE EXCEPTION 'BR-10: order % does not belong to customer %', NEW.order_id, NEW.customer_id
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_order_owner';
            END IF;
        END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
        -- customers open tickets for themselves (staff/platform may open on their behalf)
        IF v_actor IS NOT NULL AND v_actor <> NEW.customer_id AND NOT nova.user_has_platform_role(v_actor)
           AND NOT (NEW.store_id IS NOT NULL AND nova.store_member_can(v_actor, NEW.store_id, 'ORDERS')) THEN
            RAISE EXCEPTION 'BR-10: user % cannot open a ticket for customer %', v_actor, NEW.customer_id
                USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_tickets_actor_allowed';
        END IF;
        IF NEW.status <> 'OPEN' THEN
            RAISE EXCEPTION 'BR-10: a ticket starts as OPEN'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'OPEN'             THEN NEW.status IN ('IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED')
            WHEN 'IN_PROGRESS'      THEN NEW.status IN ('WAITING_CUSTOMER', 'RESOLVED')
            WHEN 'WAITING_CUSTOMER' THEN NEW.status IN ('IN_PROGRESS', 'RESOLVED', 'CLOSED')
            WHEN 'RESOLVED'         THEN NEW.status IN ('IN_PROGRESS', 'CLOSED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-10: invalid ticket transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_status_transition';
        END IF;
        IF NEW.status = 'RESOLVED' THEN NEW.resolved_at := coalesce(NEW.resolved_at, now()); END IF;
        IF NEW.status = 'IN_PROGRESS' THEN NEW.resolved_at := NULL; END IF;
        IF NEW.status = 'CLOSED' THEN NEW.closed_at := coalesce(NEW.closed_at, now()); END IF;
    END IF;
    -- handling side: the store of the case, or platform staff; customer may only close/reopen
    IF v_actor IS NOT NULL AND v_actor <> NEW.customer_id AND NOT nova.user_has_platform_role(v_actor)
       AND NOT (NEW.store_id IS NOT NULL AND nova.store_member_can(v_actor, NEW.store_id, 'ORDERS')) THEN
        RAISE EXCEPTION 'BR-10: user % cannot handle ticket %', v_actor, OLD.ticket_code
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_tickets_actor_allowed';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION nova.trg_support_ticket_messages_author()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    t record;
BEGIN
    IF NEW.author_id IS NULL THEN RETURN NEW; END IF;
    SELECT customer_id, store_id INTO t FROM nova.support_tickets WHERE id = NEW.ticket_id;
    IF NEW.author_id = t.customer_id THEN
        IF NEW.message_type <> 'CUSTOMER_MESSAGE' THEN
            RAISE EXCEPTION 'BR-10: customers can only post CUSTOMER_MESSAGE'
                USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_ticket_messages_author_allowed';
        END IF;
    ELSIF NOT nova.user_has_platform_role(NEW.author_id)
          AND NOT (t.store_id IS NOT NULL AND nova.store_member_can(NEW.author_id, t.store_id, 'ORDERS')) THEN
        RAISE EXCEPTION 'BR-10: user % may not write in this ticket', NEW.author_id
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_ticket_messages_author_allowed';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER support_ticket_messages_author BEFORE INSERT ON nova.support_ticket_messages
    FOR EACH ROW EXECUTE FUNCTION nova.trg_support_ticket_messages_author();

CREATE OR REPLACE FUNCTION nova.trg_return_requests_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    so record;
    t record;
    v_ok boolean;
    v_actor bigint := nova.current_actor_id();
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO so FROM nova.seller_orders WHERE id = NEW.seller_order_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'BR-10: a return must reference a seller order'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_order_delivered';
        END IF;
        NEW.order_id := so.order_id;
        NEW.store_id := so.store_id;
        IF so.status NOT IN ('DELIVERED', 'COMPLETED') THEN
            RAISE EXCEPTION 'BR-10: seller order % is % — only delivered goods can be returned', so.seller_order_code, so.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_order_delivered';
        END IF;
        SELECT * INTO t FROM nova.support_tickets WHERE id = NEW.ticket_id;
        IF t.category <> 'RETURN' OR t.seller_order_id IS DISTINCT FROM NEW.seller_order_id THEN
            RAISE EXCEPTION 'BR-10: ticket % must be a RETURN ticket of the same seller order', t.ticket_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_ticket_matches';
        END IF;
        IF NEW.status <> 'REQUESTED' THEN
            RAISE EXCEPTION 'BR-10: a return request starts as REQUESTED'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.order_id, NEW.ticket_id, NEW.reason_code, NEW.requested_at, NEW.seller_order_id, NEW.store_id)
       IS DISTINCT FROM (OLD.order_id, OLD.ticket_id, OLD.reason_code, OLD.requested_at, OLD.seller_order_id, OLD.store_id) THEN
        RAISE EXCEPTION 'BR-10: return % identity fields are immutable', OLD.return_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'REQUESTED' THEN NEW.status IN ('APPROVED', 'REJECTED', 'CANCELLED')
            WHEN 'APPROVED'  THEN NEW.status IN ('RECEIVED', 'CANCELLED')
            WHEN 'RECEIVED'  THEN NEW.status IN ('COMPLETED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-10: invalid return transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_status_transition';
        END IF;
        -- the customer may cancel; decisions belong to the store (or platform escalation)
        IF NOT (NEW.status = 'CANCELLED' AND v_actor = (SELECT user_id FROM nova.orders WHERE id = NEW.order_id)) THEN
            PERFORM nova.assert_store_access(NEW.store_id, 'ORDERS');
        END IF;
        IF NEW.status IN ('APPROVED', 'REJECTED') THEN NEW.decided_at := coalesce(NEW.decided_at, now()); END IF;
        IF NEW.status = 'RECEIVED' THEN NEW.received_at := coalesce(NEW.received_at, now()); END IF;
        IF NEW.status = 'COMPLETED' THEN NEW.completed_at := coalesce(NEW.completed_at, now()); END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION nova.trg_return_request_items_seller_order()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT seller_order_id, order_id INTO NEW.seller_order_id, NEW.order_id
          FROM nova.return_requests WHERE id = NEW.return_request_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER return_request_items_a_seller_order BEFORE INSERT ON nova.return_request_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_return_request_items_seller_order();

-- Restock decisions are QC work of the store.
CREATE FUNCTION nova.trg_return_request_items_qc()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF (NEW.item_condition, NEW.restock_decision) IS DISTINCT FROM (OLD.item_condition, OLD.restock_decision) THEN
        PERFORM nova.assert_store_access((SELECT store_id FROM nova.return_requests WHERE id = NEW.return_request_id), 'INVENTORY');
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER return_request_items_qc BEFORE UPDATE ON nova.return_request_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_return_request_items_qc();

CREATE OR REPLACE FUNCTION nova.trg_product_reviews_verified()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_owner  bigint;
    v_status text;
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.order_item_id, NEW.user_id, NEW.product_id, NEW.variant_id, NEW.created_at)
       IS NOT DISTINCT FROM (OLD.order_item_id, OLD.user_id, OLD.product_id, OLD.variant_id, OLD.created_at) THEN
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            NEW.moderated_at := coalesce(NEW.moderated_at, now());
            NEW.moderated_by := coalesce(NEW.moderated_by, nova.current_actor_id());
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'BR-REV-002: review author/line cannot be changed'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'product_reviews_immutable';
    END IF;
    SELECT o.user_id, coalesce(so.status, o.status) INTO v_owner, v_status
      FROM nova.order_items i JOIN nova.orders o ON o.id = i.order_id
      LEFT JOIN nova.seller_orders so ON so.id = i.seller_order_id
     WHERE i.id = NEW.order_item_id;
    IF v_owner <> NEW.user_id OR v_status NOT IN ('DELIVERED', 'COMPLETED') THEN
        RAISE EXCEPTION 'BR-REV-001: only the buyer of a delivered order line can review it'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'product_reviews_verified_purchase';
    END IF;
    RETURN NEW;
END;
$$;

-- v2 vouchers are not redeemable on v3 checkouts (P1 redesign: seller vs platform funded).
CREATE FUNCTION nova.trg_order_discounts_legacy_only()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF EXISTS (SELECT 1 FROM nova.orders WHERE id = NEW.order_id AND checkout_request_hash IS NOT NULL) THEN
        RAISE EXCEPTION 'P1: vouchers are not available on marketplace checkouts yet'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_legacy_only';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_discounts_a_legacy_only BEFORE INSERT ON nova.order_discounts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_order_discounts_legacy_only();
