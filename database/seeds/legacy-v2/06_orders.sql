-- =============================================================================
-- 80 demo orders created through nova_sim (same SQL path as the future backend),
-- so every total, reservation, voucher usage, payment, shipment and status-history
-- row is produced by the real triggers/constraints. Snapshot: data "as of"
-- 2026-12-01 20:00 (Asia/Ho_Chi_Minh). Pseudo-random but deterministic (setseed).
-- =============================================================================
\set ON_ERROR_STOP on

DO $$
DECLARE
    c_customers bigint[];
    c_variants  bigint[];
    c_staff     bigint := nova_sim.user_id('staff.donhang@nova.example.com');
    c_providers text[] := ARRAY['GHN', 'GHTK', 'NOVA_SELF'];
    i           integer;
    v_user      bigint;
    v_items     jsonb;
    v_lines     integer;
    v_pick      bigint;
    v_picked    bigint[];
    v_subtotal  bigint;
    v_fee       bigint;
    v_method    text;
    v_voucher   text;
    v_cand      text;
    v_target    text;
    v_placed    timestamptz;
    v_oid       bigint;
    t           timestamptz;
    v_bundle    bigint := (SELECT id FROM nova.bundles WHERE code = 'PICK-STUDY-500');
BEGIN
    SELECT array_agg(u.id ORDER BY u.id) INTO c_customers
      FROM nova.users u JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id
     WHERE r.code = 'CUSTOMER' AND u.status = 'ACTIVE';
    SELECT array_agg(v.id ORDER BY v.id) INTO c_variants
      FROM nova.product_variants v JOIN nova.products p ON p.id = v.product_id
     WHERE v.status = 'ACTIVE' AND p.status = 'ACTIVE' AND v.sku <> 'TECCA-HUB6-SLV';

    FOR i IN 1..80 LOOP
        v_user := c_customers[1 + ((i * 7) % array_length(c_customers, 1))];
        v_target := CASE
            WHEN i <= 32 THEN 'COMPLETED'   WHEN i <= 42 THEN 'DELIVERED' WHEN i <= 50 THEN 'SHIPPING'
            WHEN i <= 55 THEN 'PACKING'     WHEN i <= 61 THEN 'CONFIRMED' WHEN i <= 70 THEN 'PENDING'
            WHEN i <= 75 THEN 'CANCEL_NEW'  WHEN i <= 78 THEN 'CANCEL_CONFIRMED' ELSE 'CANCEL_FAILED_DELIVERY' END;
        v_placed := CASE v_target
            WHEN 'COMPLETED'  THEN '2026-09-01 09:00+07'::timestamptz + (i - 1) * interval '60 hours'
            WHEN 'DELIVERED'  THEN '2026-11-20 09:00+07'::timestamptz + (i - 33) * interval '18 hours'
            WHEN 'SHIPPING'   THEN '2026-11-26 09:00+07'::timestamptz + (i - 43) * interval '9 hours'
            WHEN 'PACKING'    THEN '2026-11-29 08:00+07'::timestamptz + (i - 51) * interval '4 hours'
            WHEN 'CONFIRMED'  THEN '2026-11-30 08:00+07'::timestamptz + (i - 56) * interval '3 hours'
            WHEN 'PENDING'    THEN '2026-12-01 08:00+07'::timestamptz + (i - 62) * interval '1 hour'
            WHEN 'CANCEL_NEW' THEN '2026-10-01 10:00+07'::timestamptz + (i - 71) * interval '5 days'
            WHEN 'CANCEL_CONFIRMED' THEN '2026-10-25 10:00+07'::timestamptz + (i - 76) * interval '4 days'
            ELSE '2026-11-05 10:00+07'::timestamptz + (i - 79) * interval '7 days' END
            + (floor(random() * 5) * interval '1 hour');

        -- 1–3 distinct SKUs; every 10th order (i%10=3) buys the "study desk" combo.
        IF i % 10 = 3 THEN
            SELECT jsonb_agg(jsonb_build_object('variant_id', bi.variant_id, 'qty', bi.quantity, 'bundle_id', v_bundle))
              INTO v_items FROM nova.bundle_items bi WHERE bi.bundle_id = v_bundle AND NOT bi.is_optional;
        ELSE
            v_lines := 1 + floor(random() * 3)::int;
            v_picked := '{}';
            v_items := '[]'::jsonb;
            WHILE coalesce(array_length(v_picked, 1), 0) < v_lines LOOP
                v_pick := c_variants[1 + floor(random() * array_length(c_variants, 1))::int];
                IF NOT v_pick = ANY (v_picked) THEN
                    v_picked := v_picked || v_pick;
                    v_items := v_items || jsonb_build_object('variant_id', v_pick,
                                                             'qty', CASE WHEN random() < 0.2 THEN 2 ELSE 1 END);
                END IF;
            END LOOP;
        END IF;

        SELECT sum(v.price * (x ->> 'qty')::int) INTO v_subtotal
          FROM jsonb_array_elements(v_items) x JOIN nova.product_variants v ON v.id = (x ->> 'variant_id')::bigint;
        v_fee := CASE WHEN v_subtotal >= 1000000 THEN 0 ELSE 30000 END;
        v_method := CASE WHEN i IN (62, 77) OR i % 5 = 0 THEN 'BANK_TRANSFER'
                         WHEN i % 11 = 0 THEN 'SANDBOX_GATEWAY' ELSE 'COD' END;

        -- Voucher choice, validated like the backend would before calling checkout.
        v_voucher := NULL;
        FOREACH v_cand IN ARRAY ARRAY[
            CASE WHEN i % 9 = 0 THEN 'NOVASV50' END,
            CASE WHEN i % 6 = 0 THEN 'GIAM10' END,
            CASE WHEN i BETWEEN 33 AND 50 AND i % 3 = 0 THEN 'BF15' END,
            CASE WHEN i % 4 = 0 THEN 'FREESHIP30' END]
        LOOP
            CONTINUE WHEN v_cand IS NULL OR v_voucher IS NOT NULL;
            IF EXISTS (SELECT 1 FROM nova.vouchers vo
                       WHERE vo.code = v_cand AND vo.status IN ('ACTIVE', 'ENDED')
                         AND v_placed >= vo.starts_at AND v_placed < vo.ends_at
                         AND v_subtotal >= vo.min_order_amount
                         AND (vo.target = 'MERCHANDISE' OR v_fee > 0)
                         AND (SELECT count(*) FROM nova.order_discounts d JOIN nova.orders o ON o.id = d.order_id
                              WHERE d.voucher_id = vo.id AND o.user_id = v_user AND d.voucher_released_at IS NULL)
                             < vo.usage_limit_per_user) THEN
                v_voucher := v_cand;
            END IF;
        END LOOP;

        -- BF15 was ACTIVE during the campaign; it is ENDED in the snapshot.
        IF v_voucher = 'BF15' THEN UPDATE nova.vouchers SET status = 'ACTIVE' WHERE code = 'BF15'; END IF;

        PERFORM nova_sim.set_actor(v_user);
        v_oid := nova_sim.place_order(v_user, v_items, v_method, v_voucher, v_fee, gen_random_uuid(), v_placed);

        IF v_voucher = 'BF15' THEN UPDATE nova.vouchers SET status = 'ENDED' WHERE code = 'BF15'; END IF;

        -- Online payments: paid a few minutes after checkout (except the PENDING showcase orders).
        IF v_method <> 'COD' AND v_target NOT IN ('PENDING', 'CANCEL_NEW') THEN
            PERFORM nova_sim.pay_online(v_oid, v_placed + interval '12 minutes', 'BANKREF' || lpad(v_oid::text, 8, '0'));
        END IF;

        PERFORM nova_sim.set_actor(c_staff);
        t := v_placed;
        IF v_target IN ('COMPLETED', 'DELIVERED', 'SHIPPING', 'PACKING', 'CONFIRMED', 'CANCEL_CONFIRMED', 'CANCEL_FAILED_DELIVERY') THEN
            t := t + interval '2 hours';  PERFORM nova_sim.confirm(v_oid, t);
        END IF;
        IF v_target IN ('COMPLETED', 'DELIVERED', 'SHIPPING', 'PACKING', 'CANCEL_FAILED_DELIVERY') THEN
            t := t + interval '5 hours';  PERFORM nova_sim.start_packing(v_oid, t, c_providers[1 + i % 3]);
        END IF;
        IF v_target IN ('COMPLETED', 'DELIVERED', 'SHIPPING', 'CANCEL_FAILED_DELIVERY') THEN
            t := t + interval '18 hours'; PERFORM nova_sim.ship(v_oid, t);
        END IF;
        IF v_target IN ('COMPLETED', 'DELIVERED') THEN
            t := t + interval '2 days';   PERFORM nova_sim.deliver(v_oid, t);
        END IF;
        IF v_target = 'COMPLETED' THEN
            t := t + interval '3 days';   PERFORM nova_sim.complete(v_oid, t);
        ELSIF v_target = 'CANCEL_NEW' THEN
            PERFORM nova_sim.set_actor(v_user);   -- the customer cancels it
            PERFORM nova_sim.cancel(v_oid, t + interval '3 hours', 'CUSTOMER_REQUEST', 'Khách đặt nhầm màu');
        ELSIF v_target = 'CANCEL_CONFIRMED' THEN
            PERFORM nova_sim.cancel(v_oid, t + interval '1 day',
                    CASE WHEN i = 76 THEN 'UNREACHABLE_CUSTOMER' ELSE 'CUSTOMER_REQUEST' END,
                    CASE WHEN i = 76 THEN 'Gọi 3 lần không liên lạc được' ELSE 'Khách đổi ý trước khi đóng gói' END);
        ELSIF v_target = 'CANCEL_FAILED_DELIVERY' THEN
            PERFORM nova_sim.fail_and_return(v_oid, t + interval '1 day');
        END IF;
    END LOOP;
END $$;

-- Order 62 (BANK_TRANSFER, pending): first attempt failed, a second attempt is waiting.
DO $$
DECLARE
    v_oid bigint := (SELECT id FROM nova.orders ORDER BY id OFFSET 61 LIMIT 1);
BEGIN
    UPDATE nova.payments SET status = 'FAILED', failure_code = 'INSUFFICIENT_FUNDS',
                             failure_message = 'Ngân hàng từ chối (minh họa)', failed_at = placed.placed_at + interval '20 minutes'
      FROM (SELECT placed_at FROM nova.orders WHERE id = v_oid) placed
     WHERE order_id = v_oid AND status = 'INITIATED';
    INSERT INTO nova.payments (order_id, method, amount, status, idempotency_key, initiated_at, created_at, expires_at)
    SELECT id, payment_method, total_amount, 'INITIATED', gen_random_uuid(), placed_at + interval '30 minutes',
           placed_at + interval '30 minutes', placed_at + interval '1 day'
    FROM nova.orders WHERE id = v_oid;
END $$;

-- Order 77 was paid by bank transfer and then cancelled → full refund.
SELECT nova_sim.set_actor(nova_sim.user_id('staff.donhang@nova.example.com'));
INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key, requested_at, created_at)
SELECT p.id, p.order_id, p.amount, 'Hoàn tiền do hủy đơn đã thanh toán', gen_random_uuid(), o.cancelled_at, o.cancelled_at
FROM nova.orders o JOIN nova.payments p ON p.order_id = o.id AND p.status = 'SUCCEEDED'
WHERE o.status = 'CANCELLED';
UPDATE nova.refunds SET status = 'SUCCEEDED', provider_reference = 'RFREF' || lpad(id::text, 8, '0'),
                        processed_at = requested_at + interval '1 day'
WHERE return_request_id IS NULL;

-- Webhook inbox for successful online payments; one webhook is delivered twice and
-- deduplicated by the (method, provider_event_id) unique key.
INSERT INTO nova.payment_events (method, provider_event_id, payment_id, event_type, payload, signature_valid,
                                 processing_status, received_at, processed_at)
SELECT p.method, 'EVT-' || p.provider_reference, p.id, 'payment.succeeded',
       jsonb_build_object('reference', p.provider_reference, 'amount', p.amount, 'currency', 'VND', 'sample', true),
       true, 'PROCESSED', p.succeeded_at, p.succeeded_at + interval '2 seconds'
FROM nova.payments p WHERE p.method <> 'COD' AND p.status = 'SUCCEEDED';

INSERT INTO nova.payment_events (method, provider_event_id, payment_id, event_type, payload, signature_valid, received_at)
SELECT method, provider_event_id, payment_id, event_type, payload, signature_valid, received_at + interval '30 seconds'
FROM nova.payment_events ORDER BY id LIMIT 1
ON CONFLICT (method, provider_event_id) DO NOTHING;   -- duplicate delivery → ignored
