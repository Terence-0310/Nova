-- =============================================================================
-- nova_sim (v3 marketplace) — BACKEND SIMULATOR for dev seeds and database tests ONLY.
-- Runs the same SQL a Phase 02 Spring Boot service would run (multi-store checkout,
-- seller order lifecycle, payments, refunds, settlement) so that seeds and tests go
-- through the real triggers and constraints. NEVER install in production.
-- =============================================================================
\set ON_ERROR_STOP on

DROP SCHEMA IF EXISTS nova_sim CASCADE;
CREATE SCHEMA nova_sim;
COMMENT ON SCHEMA nova_sim IS 'Dev/test-only simulation of backend service operations (v3 marketplace). Not for production.';

CREATE FUNCTION nova_sim.set_actor(p_user_id bigint)
RETURNS void LANGUAGE sql AS
$$ SELECT set_config('nova.actor_user_id', coalesce(p_user_id::text, ''), true) $$;

CREATE FUNCTION nova_sim.user_id(p_email text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.users WHERE email = p_email $$;
CREATE FUNCTION nova_sim.store_id(p_slug text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.stores WHERE slug = p_slug $$;
CREATE FUNCTION nova_sim.lv(p_store_slug text, p_seller_sku text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT lv.id FROM nova.listing_variants lv JOIN nova.stores s ON s.id = lv.store_id
   WHERE s.slug = p_store_slug AND lv.seller_sku = p_seller_sku $$;
CREATE FUNCTION nova_sim.seller_order(p_order_id bigint, p_store_slug text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT so.id FROM nova.seller_orders so JOIN nova.stores s ON s.id = so.store_id
   WHERE so.order_id = p_order_id AND s.slug = p_store_slug $$;

-- Canonical request hash: sorted (listing_variant_id, qty) + payment method.
CREATE FUNCTION nova_sim.request_hash(p_items jsonb, p_method text) RETURNS bytea LANGUAGE sql IMMUTABLE AS
$$ SELECT sha256(convert_to(coalesce((SELECT string_agg((x->>'lv') || 'x' || (x->>'qty'), ',' ORDER BY (x->>'lv')::bigint)
                                      FROM jsonb_array_elements(p_items) x), '') || '|' || p_method, 'UTF8')) $$;

-- Multi-store checkout in ONE transaction. p_items: [{"lv": <listing_variant_id>, "qty": 2}, ...]
-- Shipping fee: p_shipping_fee per store (simulated flat fee). Returns the parent order id.
CREATE FUNCTION nova_sim.place_order(
    p_user_id         bigint,
    p_items           jsonb,
    p_method          text        DEFAULT 'COD',
    p_key             uuid        DEFAULT gen_random_uuid(),
    p_placed_at       timestamptz DEFAULT now(),
    p_shipping_fee    bigint      DEFAULT 20000,
    p_request_hash    bytea       DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql AS
$$
DECLARE
    v_hash    bytea := coalesce(p_request_hash, nova_sim.request_hash(p_items, p_method));
    v_order   bigint;
    v_addr    nova.addresses;
    v_so      bigint;
    v_payment bigint;
    s         record;
    v_sub     bigint;
    v_stores  integer;
BEGIN
    v_order := nova.find_checkout(p_user_id, p_key, v_hash);       -- replay → same order; other payload → conflict
    IF v_order IS NOT NULL THEN RETURN v_order; END IF;

    SELECT * INTO v_addr FROM nova.addresses WHERE user_id = p_user_id AND is_default AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'nova_sim: user % has no default address', p_user_id; END IF;

    -- Server-side prices of the requested SKUs (anything not publicly sellable is rejected by the DB later).
    CREATE TEMP TABLE IF NOT EXISTS sim_lines (lv bigint, qty integer, store_id bigint, price bigint) ON COMMIT DROP;
    TRUNCATE sim_lines;
    INSERT INTO sim_lines
    SELECT (x->>'lv')::bigint, (x->>'qty')::int, lv.store_id, lv.price_vnd
    FROM jsonb_array_elements(p_items) x JOIN nova.listing_variants lv ON lv.id = (x->>'lv')::bigint;
    SELECT sum(price * qty), count(DISTINCT store_id) INTO v_sub, v_stores FROM sim_lines;

    INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, merchandise_discount_amount, shipping_fee_amount,
                             shipping_discount_amount, total_amount, checkout_idempotency_key, checkout_request_hash,
                             placed_at, created_at)
    VALUES (p_user_id, p_method, v_sub, 0, p_shipping_fee * v_stores, 0, v_sub + p_shipping_fee * v_stores,
            p_key, v_hash, p_placed_at, p_placed_at)
    ON CONFLICT (user_id, checkout_idempotency_key) DO NOTHING
    RETURNING id INTO v_order;
    IF v_order IS NULL THEN                                       -- a concurrent retry with the same key won
        RETURN nova.find_checkout(p_user_id, p_key, v_hash);
    END IF;

    INSERT INTO nova.order_address_snapshots (order_id, recipient_name, recipient_phone, province, ward, address_line, created_at)
    VALUES (v_order, v_addr.recipient_name, v_addr.recipient_phone, v_addr.province, v_addr.ward, v_addr.address_line, p_placed_at);

    FOR s IN SELECT store_id, sum(price * qty) AS sub FROM sim_lines GROUP BY store_id ORDER BY store_id LOOP
        INSERT INTO nova.seller_orders (order_id, store_id, store_name, subtotal_amount, discount_amount, shipping_fee_amount,
                                        total_amount, placed_at, status_changed_at, seller_order_code, created_at)
        VALUES (v_order, s.store_id, '-', s.sub, 0, p_shipping_fee, s.sub + p_shipping_fee, p_placed_at, p_placed_at, '-', p_placed_at)
        RETURNING id INTO v_so;
        INSERT INTO nova.order_items (seller_order_id, order_id, listing_variant_id, quantity, unit_price, created_at,
                                      product_id, variant_id, sku, product_name, variant_name, line_subtotal, line_total)
        SELECT v_so, v_order, lv, qty, price, p_placed_at, 0, 0, '-', '-', '-', 0, 0
        FROM sim_lines WHERE store_id = s.store_id ORDER BY lv;
    END LOOP;

    -- Hold stock in a stable order (listing variant id) → no deadlock between concurrent checkouts.
    INSERT INTO nova.inventory_reservations (order_item_id, variant_id, warehouse_id, quantity, reserved_at)
    SELECT i.id, i.variant_id, 0, i.quantity, p_placed_at
    FROM nova.order_items i WHERE i.order_id = v_order ORDER BY i.listing_variant_id;

    INSERT INTO nova.payments (order_id, method, amount, status, idempotency_key, initiated_at, created_at)
    VALUES (v_order, p_method, v_sub + p_shipping_fee * v_stores,
            CASE p_method WHEN 'COD' THEN 'PENDING' ELSE 'INITIATED' END, gen_random_uuid(), p_placed_at, p_placed_at)
    RETURNING id INTO v_payment;
    INSERT INTO nova.payment_allocations (payment_id, order_id, seller_order_id, store_id, amount, created_at)
    SELECT v_payment, v_order, so.id, so.store_id, so.total_amount, p_placed_at
    FROM nova.seller_orders so WHERE so.order_id = v_order ORDER BY so.id;

    RETURN v_order;
END;
$$;

CREATE FUNCTION nova_sim.items(VARIADIC p_pairs bigint[]) RETURNS jsonb LANGUAGE sql IMMUTABLE AS
$$ SELECT jsonb_agg(jsonb_build_object('lv', p_pairs[i], 'qty', p_pairs[i + 1]))
   FROM generate_series(1, array_length(p_pairs, 1), 2) i $$;
COMMENT ON FUNCTION nova_sim.items(bigint[]) IS 'nova_sim.items(lv1, qty1, lv2, qty2, ...) → checkout items JSON.';

-- ---------------------------------------------------------------- seller order lifecycle
CREATE FUNCTION nova_sim.set_status(p_so bigint, p_status text, p_at timestamptz)
RETURNS void LANGUAGE sql AS
$$ UPDATE nova.seller_orders SET status = p_status, status_changed_at = p_at WHERE id = p_so $$;

CREATE FUNCTION nova_sim.confirm(p_so bigint, p_at timestamptz) RETURNS void LANGUAGE sql AS
$$ SELECT nova_sim.set_status(p_so, 'CONFIRMED', p_at) $$;

CREATE FUNCTION nova_sim.start_packing(p_so bigint, p_at timestamptz, p_provider text DEFAULT 'GHN')
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM nova_sim.set_status(p_so, 'PACKING', p_at);
    INSERT INTO nova.shipments (order_id, seller_order_id, provider_id, carrier_fee, cod_amount, created_at)
    SELECT so.order_id, so.id, sp.id, 18000,
           CASE WHEN o.payment_method = 'COD' THEN so.total_amount ELSE 0 END, p_at
    FROM nova.seller_orders so JOIN nova.orders o ON o.id = so.order_id, nova.shipping_providers sp
    WHERE so.id = p_so AND sp.code = p_provider;
END;
$$;

CREATE FUNCTION nova_sim.ship(p_so bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    UPDATE nova.shipments SET status = 'PICKED_UP', picked_up_at = p_at,
           tracking_number = coalesce(tracking_number, 'TRK' || lpad(id::text, 9, '0'))
     WHERE seller_order_id = p_so AND status = 'PENDING';
    PERFORM nova_sim.set_status(p_so, 'SHIPPING', p_at);
END;
$$;

CREATE FUNCTION nova_sim.deliver(p_so bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    UPDATE nova.shipments SET status = 'IN_TRANSIT' WHERE seller_order_id = p_so AND status = 'PICKED_UP';
    UPDATE nova.shipments SET status = 'DELIVERED', delivered_at = p_at WHERE seller_order_id = p_so AND status = 'IN_TRANSIT';
    PERFORM nova_sim.set_status(p_so, 'DELIVERED', p_at);       -- COD of THIS store is collected by the DB trigger
END;
$$;

CREATE FUNCTION nova_sim.complete(p_so bigint, p_at timestamptz) RETURNS void LANGUAGE sql AS
$$ SELECT nova_sim.set_status(p_so, 'COMPLETED', p_at) $$;

CREATE FUNCTION nova_sim.cancel(p_so bigint, p_at timestamptz, p_reason text, p_note text DEFAULT NULL)
RETURNS void LANGUAGE sql AS
$$ UPDATE nova.seller_orders SET status = 'CANCELLED', status_changed_at = p_at, cancel_reason_code = p_reason, cancel_note = p_note
   WHERE id = p_so $$;

-- Whole happy path of one seller order.
CREATE FUNCTION nova_sim.fulfil(p_so bigint, p_at timestamptz, p_until text DEFAULT 'COMPLETED', p_provider text DEFAULT 'GHN')
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM nova_sim.confirm(p_so, p_at + interval '1 hour');
    IF p_until = 'CONFIRMED' THEN RETURN; END IF;
    PERFORM nova_sim.start_packing(p_so, p_at + interval '3 hours', p_provider);
    IF p_until = 'PACKING' THEN RETURN; END IF;
    PERFORM nova_sim.ship(p_so, p_at + interval '20 hours');
    IF p_until = 'SHIPPING' THEN RETURN; END IF;
    PERFORM nova_sim.deliver(p_so, p_at + interval '2 days');
    IF p_until = 'DELIVERED' THEN RETURN; END IF;
    PERFORM nova_sim.complete(p_so, p_at + interval '9 days');
END;
$$;

CREATE FUNCTION nova_sim.fail_and_return(p_so bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
DECLARE
    v_shipment bigint;
BEGIN
    UPDATE nova.shipments SET status = 'FAILED', failed_at = p_at, failure_reason = 'Khách không nhận hàng'
     WHERE seller_order_id = p_so AND status IN ('PICKED_UP', 'IN_TRANSIT') RETURNING id INTO v_shipment;
    UPDATE nova.shipments SET status = 'RETURNED', returned_at = p_at + interval '2 days' WHERE id = v_shipment;
    PERFORM nova_sim.cancel(p_so, p_at + interval '2 days', 'DELIVERY_FAILED', 'Giao không thành công, hàng hoàn về shop');
    INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after,
                                          shipment_id, reason, occurred_at)
    SELECT 0, 0, r.inventory_id, 'DELIVERY_RETURN', i.quantity, 0, v_shipment, 'Hàng hoàn về sau giao thất bại', p_at + interval '2 days'
    FROM nova.order_items i JOIN nova.inventory_reservations r ON r.order_item_id = i.id
    WHERE i.seller_order_id = p_so ORDER BY r.inventory_id;
END;
$$;

-- ---------------------------------------------------------------- payments
CREATE FUNCTION nova_sim.pay_online(p_order_id bigint, p_at timestamptz, p_reference text)
RETURNS void LANGUAGE sql AS
$$ UPDATE nova.payments SET status = 'SUCCEEDED', provider_reference = p_reference, succeeded_at = p_at
   WHERE order_id = p_order_id AND status IN ('INITIATED', 'PENDING') $$;

CREATE FUNCTION nova_sim.process_payment_webhook(p_event_id text, p_order_id bigint, p_reference text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_event bigint;
    v_payment bigint;
BEGIN
    INSERT INTO nova.payment_events (method, provider_event_id, event_type, payload, signature_valid)
    VALUES ('SANDBOX_GATEWAY', p_event_id, 'payment.succeeded', jsonb_build_object('reference', p_reference), true)
    ON CONFLICT (method, provider_event_id) DO NOTHING
    RETURNING id INTO v_event;
    IF v_event IS NULL THEN RETURN 'DUPLICATE'; END IF;
    UPDATE nova.payments SET status = 'SUCCEEDED', provider_reference = p_reference, succeeded_at = now()
     WHERE order_id = p_order_id AND status IN ('INITIATED', 'PENDING') RETURNING id INTO v_payment;
    UPDATE nova.payment_events SET payment_id = v_payment, processed_at = now(),
           processing_status = CASE WHEN v_payment IS NULL THEN 'IGNORED' ELSE 'PROCESSED' END
     WHERE id = v_event;
    RETURN CASE WHEN v_payment IS NULL THEN 'IGNORED' ELSE 'PROCESSED' END;
END;
$$;

-- Refund part of a seller order's collected money (merchandise part drives the commission reversal).
CREATE FUNCTION nova_sim.refund(p_so bigint, p_amount bigint, p_merchandise bigint, p_at timestamptz,
                                p_reason text DEFAULT 'Hoàn tiền', p_return_request bigint DEFAULT NULL,
                                p_key uuid DEFAULT gen_random_uuid())
RETURNS bigint LANGUAGE plpgsql AS
$$
DECLARE
    v_id bigint;
BEGIN
    INSERT INTO nova.refunds (payment_id, order_id, payment_allocation_id, seller_order_id, return_request_id, amount,
                              merchandise_amount, reason, idempotency_key, requested_at, created_at)
    SELECT a.payment_id, a.order_id, a.id, a.seller_order_id, p_return_request, p_amount, p_merchandise, p_reason, p_key, p_at, p_at
    FROM nova.payment_allocations a WHERE a.seller_order_id = p_so AND a.status = 'COLLECTED'
    RETURNING id INTO v_id;
    UPDATE nova.refunds SET status = 'SUCCEEDED', provider_reference = 'RF-SIM-' || v_id, processed_at = p_at + interval '1 hour'
     WHERE id = v_id;
    RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------- settlement & payout (platform actor required)
CREATE FUNCTION nova_sim.settle(p_store_id bigint, p_from date, p_to date, p_approve boolean DEFAULT true)
RETURNS bigint LANGUAGE plpgsql AS
$$
DECLARE
    v_id bigint;
    v_total bigint;
BEGIN
    INSERT INTO nova.settlements (store_id, period_start, period_end) VALUES (p_store_id, p_from, p_to) RETURNING id INTO v_id;
    INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
    SELECT v_id, p_store_id, e.id, e.signed_amount
    FROM nova.seller_ledger_entries e
    WHERE e.store_id = p_store_id AND e.available_at <= (p_to + 1)::timestamptz
      AND NOT EXISTS (SELECT 1 FROM nova.settlement_items si WHERE si.ledger_entry_id = e.id)
    ORDER BY e.id;
    SELECT total_amount INTO v_total FROM nova.settlements WHERE id = v_id;
    IF p_approve AND v_total > 0 THEN
        UPDATE nova.settlements SET status = 'APPROVED' WHERE id = v_id;
    END IF;
    RETURN v_id;
END;
$$;

CREATE FUNCTION nova_sim.payout(p_settlement bigint, p_amount bigint DEFAULT NULL, p_succeed boolean DEFAULT true)
RETURNS bigint LANGUAGE plpgsql AS
$$
DECLARE
    v_id bigint;
BEGIN
    INSERT INTO nova.payouts (settlement_id, store_id, amount, idempotency_key)
    SELECT id, store_id, coalesce(p_amount, approved_amount - paid_amount), gen_random_uuid()
    FROM nova.settlements WHERE id = p_settlement
    RETURNING id INTO v_id;
    IF p_succeed THEN
        UPDATE nova.payouts SET status = 'SUCCEEDED', external_ref = 'SIM-PAYOUT-' || v_id, processed_at = now() WHERE id = v_id;
    END IF;
    RETURN v_id;
END;
$$;
