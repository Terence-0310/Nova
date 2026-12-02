-- =============================================================================
-- Marketplace orders, after-sales and seller finance — all through nova_sim, i.e.
-- through the real triggers (allocations, commission snapshots, ledger, settlement).
-- Snapshot "as of" 2026-12-01 20:00 (Asia/Ho_Chi_Minh). Deterministic (setseed in 00_guard).
-- Includes the reconciliation showcase of the blueprint (shop A 300k + shop B 500k).
-- =============================================================================
\set ON_ERROR_STOP on

-- ---------------------------------------------------------------- scripted cases
DO $$
DECLARE
    c_admin  bigint := nova_sim.user_id('admin@nova.example.com');
    c_lumio  bigint := nova_sim.user_id('owner.lumio@shop.example.com');
    c_lstaff bigint := nova_sim.user_id('staff.lumio.cskh@shop.example.com');
    c_deskly bigint := nova_sim.user_id('owner.deskly@shop.example.com');
    c_kabo   bigint := nova_sim.user_id('owner.kabo@shop.example.com');
    c_tecca  bigint := nova_sim.user_id('owner.tecca@shop.example.com');
    v_order  bigint;
    v_so     bigint;
    v_t      timestamptz;
    v_ticket bigint;
    v_rr     bigint;
    v_rri    bigint;
BEGIN
    -- S1 Reconciliation showcase: Deskly 300k + Lumio 500k, 20k shipping each, paid online → 840k.
    v_t := '2026-11-03 10:00+07';
    PERFORM nova_sim.set_actor(nova_sim.user_id('an.nguyen@example.com'));
    v_order := nova_sim.place_order(nova_sim.user_id('an.nguyen@example.com'),
               nova_sim.items(nova_sim.lv('deskly-studio', 'LS-SILVER'), 1, nova_sim.lv('lumio-official', 'H2-WHITE'), 1),
               'SANDBOX_GATEWAY', 'aaaaaaaa-0000-4000-8000-000000000001', v_t);
    PERFORM nova_sim.set_actor(NULL);
    PERFORM nova_sim.pay_online(v_order, v_t + interval '5 minutes', 'SBX-RECON-0001');
    PERFORM nova_sim.set_actor(c_deskly); PERFORM nova_sim.fulfil(nova_sim.seller_order(v_order, 'deskly-studio'), v_t, 'SHIPPING');
    PERFORM nova_sim.set_actor(c_lumio);  PERFORM nova_sim.fulfil(nova_sim.seller_order(v_order, 'lumio-official'), v_t, 'SHIPPING');
    PERFORM nova_sim.set_actor(NULL);     -- carrier confirms delivery (system)
    PERFORM nova_sim.deliver(nova_sim.seller_order(v_order, 'deskly-studio'), v_t + interval '2 days');
    PERFORM nova_sim.deliver(nova_sim.seller_order(v_order, 'lumio-official'), v_t + interval '2 days');
    PERFORM nova_sim.set_actor(c_deskly); PERFORM nova_sim.complete(nova_sim.seller_order(v_order, 'deskly-studio'), v_t + interval '9 days');
    PERFORM nova_sim.set_actor(c_lumio);  PERFORM nova_sim.complete(nova_sim.seller_order(v_order, 'lumio-official'), v_t + interval '9 days');

    -- S2 Multi-store COD: Kabo cancels its part (out of stock) — Lumio still delivers; Kabo COD share is voided.
    v_t := '2026-11-06 14:00+07';
    PERFORM nova_sim.set_actor(nova_sim.user_id('binh.tran@example.com'));
    v_order := nova_sim.place_order(nova_sim.user_id('binh.tran@example.com'),
               nova_sim.items(nova_sim.lv('kabo-cable-house', 'HUB6-GRAY'), 1, nova_sim.lv('lumio-official', 'M1-WHITE'), 2),
               'COD', 'aaaaaaaa-0000-4000-8000-000000000002', v_t);
    PERFORM nova_sim.set_actor(c_kabo);
    PERFORM nova_sim.cancel(nova_sim.seller_order(v_order, 'kabo-cable-house'), v_t + interval '3 hours', 'OUT_OF_STOCK', 'Hub lỗi khi kiểm tra trước giao');
    PERFORM nova_sim.set_actor(c_lstaff);       -- Lumio order staff (no finance right) handles fulfilment
    PERFORM nova_sim.fulfil(nova_sim.seller_order(v_order, 'lumio-official'), v_t, 'SHIPPING');
    PERFORM nova_sim.set_actor(NULL);
    PERFORM nova_sim.deliver(nova_sim.seller_order(v_order, 'lumio-official'), v_t + interval '2 days');
    PERFORM nova_sim.set_actor(c_lstaff);
    PERFORM nova_sim.complete(nova_sim.seller_order(v_order, 'lumio-official'), v_t + interval '9 days');

    -- S3 Failed COD delivery at Deskly: parcel returned, stock put back, seller order cancelled.
    v_t := '2026-11-12 09:00+07';
    PERFORM nova_sim.set_actor(nova_sim.user_id('chi.le@example.com'));
    v_order := nova_sim.place_order(nova_sim.user_id('chi.le@example.com'),
               nova_sim.items(nova_sim.lv('deskly-studio', 'LAMP-W'), 1), 'COD', 'aaaaaaaa-0000-4000-8000-000000000003', v_t);
    PERFORM nova_sim.set_actor(c_deskly);
    PERFORM nova_sim.fulfil(nova_sim.seller_order(v_order, 'deskly-studio'), v_t, 'SHIPPING');
    PERFORM nova_sim.fail_and_return(nova_sim.seller_order(v_order, 'deskly-studio'), v_t + interval '2 days');

    -- S4 Prepaid multi-store; Tecca cannot fulfil → its share refunded in full; later Tecca is suspended.
    v_t := '2026-11-14 20:00+07';
    PERFORM nova_sim.set_actor(nova_sim.user_id('dung.pham@example.com'));
    v_order := nova_sim.place_order(nova_sim.user_id('dung.pham@example.com'),
               nova_sim.items(nova_sim.lv('tecca-hub-shop', 'HUB4A'), 1, nova_sim.lv('kabo-cable-house', 'CC100-2M'), 1),
               'SANDBOX_GATEWAY', 'aaaaaaaa-0000-4000-8000-000000000004', v_t);
    PERFORM nova_sim.set_actor(NULL);
    PERFORM nova_sim.pay_online(v_order, v_t + interval '3 minutes', 'SBX-0004');
    PERFORM nova_sim.set_actor(c_tecca);
    PERFORM nova_sim.cancel(nova_sim.seller_order(v_order, 'tecca-hub-shop'), v_t + interval '1 day', 'STORE_REJECTED', 'Shop tạm ngừng nhận đơn');
    PERFORM nova_sim.set_actor(c_admin);
    PERFORM nova_sim.refund(nova_sim.seller_order(v_order, 'tecca-hub-shop'), 259000, 239000, v_t + interval '1 day 2 hours',
                            'Hoàn tiền phần đơn shop đã hủy');
    PERFORM nova_sim.set_actor(c_kabo);
    PERFORM nova_sim.fulfil(nova_sim.seller_order(v_order, 'kabo-cable-house'), v_t, 'SHIPPING');
    PERFORM nova_sim.set_actor(NULL);
    PERFORM nova_sim.deliver(nova_sim.seller_order(v_order, 'kabo-cable-house'), v_t + interval '2 days');

    -- S5 Return NOT_COMPATIBLE after delivery (Lumio): QC passed → restock, partial refund, commission reversal.
    v_t := '2026-11-08 11:00+07';
    PERFORM nova_sim.set_actor(nova_sim.user_id('giang.hoang@example.com'));
    v_order := nova_sim.place_order(nova_sim.user_id('giang.hoang@example.com'),
               nova_sim.items(nova_sim.lv('lumio-official', 'M1-PINK'), 1, nova_sim.lv('lumio-official', 'PD20-W'), 1),
               'COD', 'aaaaaaaa-0000-4000-8000-000000000005', v_t);
    v_so := nova_sim.seller_order(v_order, 'lumio-official');
    PERFORM nova_sim.set_actor(c_lumio); PERFORM nova_sim.fulfil(v_so, v_t, 'SHIPPING');
    PERFORM nova_sim.set_actor(NULL);    PERFORM nova_sim.deliver(v_so, v_t + interval '2 days');
    PERFORM nova_sim.set_actor(nova_sim.user_id('giang.hoang@example.com'));
    INSERT INTO nova.support_tickets (customer_id, seller_order_id, order_item_id, category, subject, created_at)
    SELECT nova_sim.user_id('giang.hoang@example.com'), v_so, i.id, 'RETURN', 'Sạc không vừa máy', v_t + interval '3 days'
      FROM nova.order_items i WHERE i.seller_order_id = v_so AND i.seller_sku = 'PD20-W' RETURNING id INTO v_ticket;
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at)
    VALUES (v_ticket, nova_sim.user_id('giang.hoang@example.com'), 'CUSTOMER_MESSAGE', 'Máy mình dùng Lightning, mua nhầm.', v_t + interval '3 days');
    INSERT INTO nova.return_requests (order_id, seller_order_id, ticket_id, reason_code, requested_at, created_at)
    VALUES (v_order, v_so, v_ticket, 'NOT_COMPATIBLE', v_t + interval '3 days', v_t + interval '3 days') RETURNING id INTO v_rr;
    INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
    SELECT v_rr, v_order, i.id, 1 FROM nova.order_items i WHERE i.seller_order_id = v_so AND i.seller_sku = 'PD20-W'
    RETURNING id INTO v_rri;
    PERFORM nova_sim.set_actor(c_lstaff);
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at)
    VALUES (v_ticket, c_lstaff, 'STAFF_REPLY', 'Lumio nhận lại hàng, bạn gửi kèm hộp nhé.', v_t + interval '3 days 2 hours');
    UPDATE nova.return_requests SET status = 'APPROVED', resolution = 'REFUND' WHERE id = v_rr;
    UPDATE nova.return_requests SET status = 'RECEIVED', received_at = v_t + interval '5 days' WHERE id = v_rr;
    PERFORM nova_sim.set_actor(c_lumio);       -- QC is inventory work (owner)
    UPDATE nova.return_request_items SET item_condition = 'UNOPENED', restock_decision = 'RESTOCK' WHERE id = v_rri;
    INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after,
                                          return_request_item_id, reason, occurred_at)
    SELECT 0, 0, r.inventory_id, 'RETURN_RESTOCK', 1, 0, v_rri, 'QC đạt, nhập lại kho', v_t + interval '5 days'
      FROM nova.inventory_reservations r JOIN nova.return_request_items ri ON ri.order_item_id = r.order_item_id WHERE ri.id = v_rri;
    PERFORM nova_sim.set_actor(c_admin);
    PERFORM nova_sim.refund(v_so, 189000, 189000, v_t + interval '5 days', 'Hoàn tiền đổi trả không tương thích', v_rr);
    PERFORM nova_sim.set_actor(c_lumio);
    UPDATE nova.return_requests SET status = 'COMPLETED', completed_at = v_t + interval '5 days 3 hours' WHERE id = v_rr;
    UPDATE nova.support_tickets SET status = 'RESOLVED' WHERE id = v_ticket;
    PERFORM nova_sim.complete(v_so, v_t + interval '9 days');
END $$;

-- ---------------------------------------------------------------- generated everyday orders
DO $$
DECLARE
    c_customers bigint[];
    c_offers    bigint[];
    i integer;
    v_user bigint;
    v_items jsonb;
    v_picked bigint[];
    v_pick bigint;
    v_lines integer;
    v_placed timestamptz;
    v_method text;
    v_order bigint;
    so record;
    v_age interval;
    v_until text;
    v_n integer := 0;
BEGIN
    SELECT array_agg(u.id ORDER BY u.id) INTO c_customers
      FROM nova.users u JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id
     WHERE r.code = 'CUSTOMER' AND u.status = 'ACTIVE' AND u.email LIKE '%@example.com' AND u.email NOT LIKE '%@shop.example.com'
       AND u.email NOT LIKE '%@nova.example.com';
    SELECT array_agg(listing_variant_id ORDER BY listing_variant_id) INTO c_offers
      FROM nova.v_public_listing_variants pub
     WHERE store_slug IN ('lumio-official', 'deskly-studio', 'kabo-cable-house', 'nova-legacy-store')
       AND (SELECT coalesce(sum(available), 0) FROM nova.inventories i WHERE i.listing_variant_id = pub.listing_variant_id) >= 5;

    FOR i IN 1..26 LOOP
        v_user := c_customers[1 + (i * 5) % array_length(c_customers, 1)];
        v_placed := '2026-11-04 09:00+07'::timestamptz + (i - 1) * interval '25 hours' + floor(random() * 6) * interval '1 hour';
        v_lines := 1 + floor(random() * 3)::int;
        v_picked := '{}'; v_items := '[]';
        WHILE coalesce(array_length(v_picked, 1), 0) < v_lines LOOP
            v_pick := c_offers[1 + floor(random() * array_length(c_offers, 1))::int];
            IF NOT v_pick = ANY (v_picked) THEN
                v_picked := v_picked || v_pick;
                v_items := v_items || jsonb_build_object('lv', v_pick, 'qty', CASE WHEN random() < 0.2 THEN 2 ELSE 1 END);
            END IF;
        END LOOP;
        v_method := CASE WHEN i % 3 = 0 THEN 'SANDBOX_GATEWAY' ELSE 'COD' END;

        PERFORM nova_sim.set_actor(v_user);
        v_order := nova_sim.place_order(v_user, v_items, v_method, gen_random_uuid(), v_placed);
        IF v_method <> 'COD' AND i % 7 <> 0 THEN
            PERFORM nova_sim.set_actor(NULL);
            PERFORM nova_sim.pay_online(v_order, v_placed + interval '4 minutes', 'SBX-' || lpad(v_order::text, 6, '0'));
        END IF;

        v_age := '2026-12-01 20:00+07'::timestamptz - v_placed;
        v_until := CASE WHEN v_age >= interval '10 days' THEN 'COMPLETED' WHEN v_age >= interval '3 days' THEN 'DELIVERED'
                        WHEN v_age >= interval '36 hours' THEN 'SHIPPING' WHEN v_age >= interval '12 hours' THEN 'PACKING'
                        WHEN v_age >= interval '2 hours' THEN 'CONFIRMED' ELSE 'PENDING' END;
        FOR so IN SELECT s.id, se.owner_user_id, se.is_platform_operated FROM nova.seller_orders s
                  JOIN nova.stores st ON st.id = s.store_id JOIN nova.sellers se ON se.id = st.seller_id
                  WHERE s.order_id = v_order ORDER BY s.id LOOP
            v_n := v_n + 1;
            PERFORM nova_sim.set_actor(CASE WHEN so.is_platform_operated THEN nova_sim.user_id('staff.donhang@nova.example.com')
                                            ELSE so.owner_user_id END);
            IF v_n % 9 = 0 AND v_until <> 'PENDING' THEN                    -- a store cancels ITS part only
                PERFORM nova_sim.cancel(so.id, v_placed + interval '2 hours', 'OUT_OF_STOCK', 'Hết hàng tại kho shop');
                CONTINUE;
            END IF;
            -- unpaid online orders are not shipped
            CONTINUE WHEN v_until = 'PENDING'
                OR (v_method <> 'COD' AND NOT EXISTS (SELECT 1 FROM nova.payments WHERE order_id = v_order AND status = 'SUCCEEDED'));
            IF v_until IN ('DELIVERED', 'COMPLETED') THEN
                PERFORM nova_sim.fulfil(so.id, v_placed, 'SHIPPING');
                PERFORM nova_sim.set_actor(NULL);
                PERFORM nova_sim.deliver(so.id, v_placed + interval '2 days');
                IF v_until = 'COMPLETED' THEN
                    PERFORM nova_sim.set_actor(CASE WHEN so.is_platform_operated THEN nova_sim.user_id('staff.donhang@nova.example.com')
                                                    ELSE so.owner_user_id END);
                    PERFORM nova_sim.complete(so.id, v_placed + interval '9 days');
                END IF;
            ELSE
                PERFORM nova_sim.fulfil(so.id, v_placed, v_until);
            END IF;
        END LOOP;
    END LOOP;
END $$;

-- ---------------------------------------------------------------- settlement & payout (platform)
SELECT nova_sim.set_actor(nova_sim.user_id('admin@nova.example.com'));
-- Period 1 (01–15.11): settled and paid for every store with eligible entries.
SELECT nova_sim.payout(nova_sim.settle(s.id, DATE '2026-11-01', DATE '2026-11-15'))
FROM nova.stores s
WHERE s.slug IN ('lumio-official', 'deskly-studio', 'kabo-cable-house')
  AND EXISTS (SELECT 1 FROM nova.seller_ledger_entries e WHERE e.store_id = s.id AND e.available_at <= '2026-11-16 00:00+07');

-- Refund AFTER settlement (showcase): the full merchandise of the Deskly part of the reconciliation
-- order is refunded (shipping not refunded) → REFUND_DEBIT -300.000, COMMISSION_REVERSAL +18.000 (−282.000 net).
SELECT nova_sim.refund(nova_sim.seller_order(o.id, 'deskly-studio'), 300000, 300000, '2026-11-25 10:00+07',
                       'Hoàn tiền hàng sau khi đã đối soát (minh họa)')
FROM nova.orders o WHERE o.checkout_idempotency_key = 'aaaaaaaa-0000-4000-8000-000000000001';

-- Period 2 (16–30.11): Lumio approved (payout still pending); Deskly kept as DRAFT for review
-- (it contains the post-settlement refund; a draft can only be approved if its total is > 0).
SELECT nova_sim.settle(nova_sim.store_id('lumio-official'), DATE '2026-11-16', DATE '2026-11-30');
SELECT nova_sim.settle(nova_sim.store_id('deskly-studio'), DATE '2026-11-16', DATE '2026-11-30', false);

-- Tecca is suspended by the platform after repeated cancellations; its history stays intact.
UPDATE nova.stores SET status = 'SUSPENDED', status_reason = 'Hủy đơn nhiều lần (minh họa)' WHERE slug = 'tecca-hub-shop';
