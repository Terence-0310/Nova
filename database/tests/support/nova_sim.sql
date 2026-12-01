-- =============================================================================
-- nova_sim — BACKEND SIMULATOR for development seeds and database tests ONLY.
-- It performs the same SQL a Phase 02 service would run (checkout, status changes)
-- so that seeds and tests exercise the real triggers/constraints.
-- NEVER install in production. It is not part of Flyway migrations.
-- =============================================================================
\set ON_ERROR_STOP on

DROP SCHEMA IF EXISTS nova_sim CASCADE;
CREATE SCHEMA nova_sim;
COMMENT ON SCHEMA nova_sim IS 'Dev/test-only simulation of backend service operations. Not for production.';

CREATE FUNCTION nova_sim.set_actor(p_user_id bigint)
RETURNS void LANGUAGE sql AS
$$ SELECT set_config('nova.actor_user_id', coalesce(p_user_id::text, ''), true) $$;

CREATE FUNCTION nova_sim.user_id(p_email text)
RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.users WHERE email = p_email $$;

CREATE FUNCTION nova_sim.variant_id(p_sku text)
RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.product_variants WHERE sku = p_sku $$;

-- Checkout (one transaction in the caller). p_items: [{"variant_id":1,"qty":2,"bundle_id":null}, ...]
-- Returns the order id; replaying the same idempotency key returns the existing order.
CREATE FUNCTION nova_sim.place_order(
    p_user_id          bigint,
    p_items            jsonb,
    p_payment_method   text        DEFAULT 'COD',
    p_voucher_code     text        DEFAULT NULL,
    p_shipping_fee     bigint      DEFAULT 30000,
    p_idempotency_key  uuid        DEFAULT gen_random_uuid(),
    p_placed_at        timestamptz DEFAULT now(),
    p_warehouse_code   text        DEFAULT 'HCM-01')
RETURNS bigint
LANGUAGE plpgsql AS
$$
DECLARE
    v_order_id   bigint;
    v_addr       nova.addresses;
    v_wh         bigint;
    v_voucher    nova.vouchers;
    v_subtotal   bigint;
    v_lines      integer;
    v_merch_disc bigint := 0;
    v_ship_disc  bigint := 0;
BEGIN
    SELECT id INTO v_order_id FROM nova.orders
     WHERE user_id = p_user_id AND checkout_idempotency_key = p_idempotency_key;
    IF FOUND THEN
        RETURN v_order_id;                      -- idempotent replay
    END IF;

    SELECT * INTO v_addr FROM nova.addresses WHERE user_id = p_user_id AND is_default AND deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'nova_sim: user % has no default address', p_user_id; END IF;
    SELECT id INTO v_wh FROM nova.warehouses WHERE code = p_warehouse_code;

    -- Prices come from the catalog, never from the client.
    IF to_regclass('pg_temp.sim_lines') IS NULL THEN
    CREATE TEMP TABLE sim_lines (
        variant_id bigint, qty integer, bundle_id bigint, price bigint, cost bigint, sku text, variant_name text,
        option_values jsonb, product_id bigint, product_name text, image_url text, policy_id bigint,
        provider text, months smallint, terms text, line_subtotal bigint, discount bigint DEFAULT 0
    ) ON COMMIT DROP;
    END IF;
    TRUNCATE sim_lines;
    INSERT INTO sim_lines
    SELECT x.variant_id, x.qty, x.bundle_id, v.price, v.cost_price, v.sku, v.variant_name, v.option_values,
           p.id, p.name,
           (SELECT url FROM nova.product_images im WHERE im.product_id = p.id AND im.is_primary),
           wp.id, wp.provider, coalesce(wp.duration_months, 0), wp.terms, v.price * x.qty, 0
    FROM jsonb_to_recordset(p_items) AS x(variant_id bigint, qty integer, bundle_id bigint)
    JOIN nova.product_variants v ON v.id = x.variant_id AND v.status = 'ACTIVE'
    JOIN nova.products p ON p.id = v.product_id AND p.status = 'ACTIVE'
    LEFT JOIN nova.warranty_policies wp ON wp.id = p.warranty_policy_id;
    SELECT count(*), sum(line_subtotal) INTO v_lines, v_subtotal FROM sim_lines;
    IF v_lines <> jsonb_array_length(p_items) THEN
        RAISE EXCEPTION 'nova_sim: some items are not sellable';
    END IF;

    IF p_voucher_code IS NOT NULL THEN
        SELECT * INTO v_voucher FROM nova.vouchers WHERE code = p_voucher_code;
        IF v_voucher.target = 'MERCHANDISE' THEN
            v_merch_disc := nova.voucher_max_discount(v_voucher.discount_type, v_voucher.discount_value,
                                                      v_voucher.max_discount_amount, v_subtotal);
            -- pro-rata allocation (floor), remainder on the largest line
            UPDATE sim_lines SET discount = (v_merch_disc * line_subtotal) / v_subtotal;
            UPDATE sim_lines SET discount = discount + (v_merch_disc - (SELECT sum(discount) FROM sim_lines))
             WHERE variant_id = (SELECT variant_id FROM sim_lines ORDER BY line_subtotal DESC, variant_id LIMIT 1);
        ELSE
            v_ship_disc := nova.voucher_max_discount(v_voucher.discount_type, v_voucher.discount_value,
                                                     v_voucher.max_discount_amount, p_shipping_fee);
        END IF;
    END IF;

    INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, merchandise_discount_amount,
                             shipping_fee_amount, shipping_discount_amount, total_amount,
                             recipient_name, recipient_phone, shipping_province, shipping_ward, shipping_address_line,
                             checkout_idempotency_key, placed_at, created_at)
    VALUES (p_user_id, p_payment_method, v_subtotal, v_merch_disc, p_shipping_fee, v_ship_disc,
            v_subtotal - v_merch_disc + p_shipping_fee - v_ship_disc,
            v_addr.recipient_name, v_addr.recipient_phone, v_addr.province, v_addr.ward, v_addr.address_line,
            p_idempotency_key, p_placed_at, p_placed_at)
    ON CONFLICT (user_id, checkout_idempotency_key) DO NOTHING
    RETURNING id INTO v_order_id;

    IF v_order_id IS NULL THEN
        -- A concurrent request with the same key won the race (it has committed); return its order.
        SELECT id INTO v_order_id FROM nova.orders
         WHERE user_id = p_user_id AND checkout_idempotency_key = p_idempotency_key;
        RETURN v_order_id;
    END IF;

    INSERT INTO nova.order_items (order_id, variant_id, product_id, sku, product_name, variant_name, option_values,
                                  image_url, unit_price, unit_cost, quantity, line_subtotal, discount_amount,
                                  line_total, warranty_policy_id, warranty_provider, warranty_months,
                                  warranty_terms, source_bundle_id, created_at)
    SELECT v_order_id, variant_id, product_id, sku, product_name, variant_name, option_values, image_url,
           price, cost, qty, line_subtotal, discount, line_subtotal - discount,
           CASE WHEN months > 0 THEN policy_id END, CASE WHEN months > 0 THEN provider END, months,
           CASE WHEN months > 0 THEN terms END, bundle_id, p_placed_at
    FROM sim_lines ORDER BY variant_id;

    -- Reserve stock in variant_id order (consistent lock order → no deadlocks between checkouts).
    INSERT INTO nova.inventory_reservations (order_item_id, variant_id, warehouse_id, quantity, reserved_at)
    SELECT i.id, i.variant_id, v_wh, i.quantity, p_placed_at
    FROM nova.order_items i WHERE i.order_id = v_order_id ORDER BY i.variant_id;

    IF v_voucher.id IS NOT NULL THEN
        INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount, created_at)
        VALUES (v_order_id, v_voucher.id, v_voucher.target, v_voucher.code,
                CASE v_voucher.target WHEN 'MERCHANDISE' THEN v_merch_disc ELSE v_ship_disc END, p_placed_at);
    END IF;

    INSERT INTO nova.payments (order_id, method, amount, status, idempotency_key, initiated_at, created_at)
    VALUES (v_order_id, p_payment_method, v_subtotal - v_merch_disc + p_shipping_fee - v_ship_disc,
            CASE p_payment_method WHEN 'COD' THEN 'PENDING' ELSE 'INITIATED' END,
            gen_random_uuid(), p_placed_at, p_placed_at);

    RETURN v_order_id;
END;
$$;

CREATE FUNCTION nova_sim.pay_online(p_order_id bigint, p_at timestamptz, p_reference text)
RETURNS void LANGUAGE sql AS
$$
    UPDATE nova.payments SET status = 'SUCCEEDED', provider_reference = p_reference, succeeded_at = p_at
     WHERE order_id = p_order_id AND status IN ('INITIATED', 'PENDING');
$$;

CREATE FUNCTION nova_sim.set_status(p_order_id bigint, p_status text, p_at timestamptz)
RETURNS void LANGUAGE sql AS
$$ UPDATE nova.orders SET status = p_status, status_changed_at = p_at WHERE id = p_order_id $$;

CREATE FUNCTION nova_sim.confirm(p_order_id bigint, p_at timestamptz)
RETURNS void LANGUAGE sql AS $$ SELECT nova_sim.set_status(p_order_id, 'CONFIRMED', p_at) $$;

CREATE FUNCTION nova_sim.start_packing(p_order_id bigint, p_at timestamptz, p_provider text DEFAULT 'GHN')
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM nova_sim.set_status(p_order_id, 'PACKING', p_at);
    INSERT INTO nova.shipments (order_id, provider_id, carrier_fee, cod_amount, created_at)
    SELECT o.id, sp.id, 25000, CASE o.payment_method WHEN 'COD' THEN o.total_amount ELSE 0 END, p_at
    FROM nova.orders o, nova.shipping_providers sp
    WHERE o.id = p_order_id AND sp.code = p_provider;
END;
$$;

CREATE FUNCTION nova_sim.ship(p_order_id bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    UPDATE nova.shipments
       SET status = 'PICKED_UP', picked_up_at = p_at,
           tracking_number = coalesce(tracking_number, 'TRK' || lpad(id::text, 9, '0'))
     WHERE order_id = p_order_id AND status = 'PENDING';
    PERFORM nova_sim.set_status(p_order_id, 'SHIPPING', p_at);
END;
$$;

CREATE FUNCTION nova_sim.deliver(p_order_id bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    UPDATE nova.shipments SET status = 'IN_TRANSIT'
     WHERE order_id = p_order_id AND status = 'PICKED_UP';
    UPDATE nova.shipments SET status = 'DELIVERED', delivered_at = p_at
     WHERE order_id = p_order_id AND status = 'IN_TRANSIT';
    -- COD: the carrier collected the cash at the door.
    UPDATE nova.payments SET status = 'SUCCEEDED', succeeded_at = p_at
     WHERE order_id = p_order_id AND method = 'COD' AND status = 'PENDING';
    PERFORM nova_sim.set_status(p_order_id, 'DELIVERED', p_at);
END;
$$;

CREATE FUNCTION nova_sim.complete(p_order_id bigint, p_at timestamptz)
RETURNS void LANGUAGE sql AS $$ SELECT nova_sim.set_status(p_order_id, 'COMPLETED', p_at) $$;

CREATE FUNCTION nova_sim.cancel(p_order_id bigint, p_at timestamptz, p_reason text, p_note text DEFAULT NULL)
RETURNS void LANGUAGE sql AS
$$
    UPDATE nova.orders
       SET status = 'CANCELLED', status_changed_at = p_at, cancel_reason_code = p_reason, cancel_note = p_note
     WHERE id = p_order_id;
$$;

-- Failed delivery: carrier fails, parcel returns, order cancelled, stock put back.
CREATE FUNCTION nova_sim.fail_and_return(p_order_id bigint, p_at timestamptz)
RETURNS void LANGUAGE plpgsql AS
$$
DECLARE
    v_shipment bigint;
BEGIN
    UPDATE nova.shipments SET status = 'FAILED', failed_at = p_at, failure_reason = 'Khách không nhận hàng'
     WHERE order_id = p_order_id AND status IN ('PICKED_UP', 'IN_TRANSIT')
    RETURNING id INTO v_shipment;
    UPDATE nova.shipments SET status = 'RETURNED', returned_at = p_at + interval '2 days' WHERE id = v_shipment;
    PERFORM nova_sim.cancel(p_order_id, p_at + interval '2 days', 'DELIVERY_FAILED', 'Giao không thành công, hàng hoàn về kho');
    INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after,
                                          shipment_id, reason, occurred_at)
    SELECT r.warehouse_id, i.variant_id, 'DELIVERY_RETURN', i.quantity, 0, v_shipment,
           'Hàng hoàn về sau giao thất bại', p_at + interval '2 days'
    FROM nova.order_items i JOIN nova.inventory_reservations r ON r.order_item_id = i.id
    WHERE i.order_id = p_order_id ORDER BY i.variant_id;
END;
$$;

-- Webhook handler as the backend would implement it: inbox insert is the idempotency gate.
-- Returns 'PROCESSED' for the first delivery, 'DUPLICATE' for any re-delivery.
CREATE FUNCTION nova_sim.process_payment_webhook(p_event_id text, p_order_id bigint, p_reference text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_event bigint;
    v_payment bigint;
BEGIN
    INSERT INTO nova.payment_events (method, provider_event_id, event_type, payload, signature_valid)
    VALUES ('BANK_TRANSFER', p_event_id, 'payment.succeeded', jsonb_build_object('reference', p_reference), true)
    ON CONFLICT (method, provider_event_id) DO NOTHING
    RETURNING id INTO v_event;
    IF v_event IS NULL THEN
        RETURN 'DUPLICATE';
    END IF;
    UPDATE nova.payments SET status = 'SUCCEEDED', provider_reference = p_reference, succeeded_at = now()
     WHERE order_id = p_order_id AND status IN ('INITIATED', 'PENDING')
    RETURNING id INTO v_payment;
    UPDATE nova.payment_events
       SET payment_id = v_payment, processed_at = now(),
           processing_status = CASE WHEN v_payment IS NULL THEN 'IGNORED' ELSE 'PROCESSED' END
     WHERE id = v_event;
    RETURN CASE WHEN v_payment IS NULL THEN 'IGNORED' ELSE 'PROCESSED' END;
END;
$$;
