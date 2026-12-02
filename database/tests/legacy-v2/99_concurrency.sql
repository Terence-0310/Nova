-- =============================================================================
-- Concurrency tests with REAL parallel sessions (dblink connections 'a' and 'b').
-- Each scenario: session A opens a transaction and takes the lock, session B sends
-- the competing statement asynchronously and is shown to be BLOCKED on a lock,
-- then A commits and B's outcome is checked. Data is committed (nova_test only),
-- using SKUs/vouchers reserved for this file (CON-*), default isolation READ COMMITTED.
-- =============================================================================
SET search_path = tap, nova, public;
SELECT plan(23);

SELECT nova_test.dbl_open('a');
SELECT nova_test.dbl_open('b');

-- ---------------------------------------------------------------- S01 last unit
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.a@test.example.com', 'CON-LAST-01', 1)::text$$);
SELECT tap.dblink_send_query('b', $$SELECT nova_test.order1('cust.b@test.example.com', 'CON-LAST-01', 1)::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-001: [S01] second buyer waits on the stock row locked by the first');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'inventory_balances_reserved_le_on_hand_ck',
               'TC-CON-002: [S01] after the first commits, the second checkout fails (no overselling)');
SELECT is(ARRAY[nova_test.on_hand('CON-LAST-01'), nova_test.reserved('CON-LAST-01'), nova_test.available('CON-LAST-01'),
                (SELECT count(*)::int FROM nova.order_items WHERE sku = 'CON-LAST-01')],
          ARRAY[1, 1, 0, 1], 'TC-CON-003: [S01] exactly one order holds the last unit; stock never negative');

-- ---------------------------------------------------------------- S02 double-click checkout
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.c@test.example.com', 'CON-STOCK-A', 1, NULL, 'COD',
                                       'c0c0c0c0-0000-4000-8000-000000000002')::text$$) AS id_a \gset
SELECT tap.dblink_send_query('b', $$SELECT nova_test.order1('cust.c@test.example.com', 'CON-STOCK-A', 1, NULL, 'COD',
                                       'c0c0c0c0-0000-4000-8000-000000000002')::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-004: [S02] retried checkout with the same key waits for the first');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:' || :'id_a', 'TC-CON-005: [S02] the retry returns the SAME order id');
SELECT is(ARRAY[(SELECT count(*)::int FROM nova.orders WHERE checkout_idempotency_key = 'c0c0c0c0-0000-4000-8000-000000000002'),
                (SELECT sum(r.quantity)::int FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id
                 WHERE i.order_id = :id_a)],
          ARRAY[1, 1], 'TC-CON-006: [S02] one order and one reservation — no duplicate from double submit');

-- ---------------------------------------------------------------- S03 webhook re-delivered concurrently
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.c@test.example.com', 'CON-STOCK-B', 1, NULL, 'BANK_TRANSFER')::text$$) AS id_w \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT is(nova_test.dbl_value('a', format($$SELECT nova_sim.process_payment_webhook('EVT-CON-1', %s, 'CON-REF-1')$$, :id_w)),
          'PROCESSED', 'TC-CON-007: [S03] first webhook delivery is processed');
SELECT tap.dblink_send_query('b', format($$SELECT nova_sim.process_payment_webhook('EVT-CON-1', %s, 'CON-REF-1')$$, :id_w));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-008: [S03] duplicate delivery waits on the inbox unique key');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:DUPLICATE', 'TC-CON-009: [S03] duplicate delivery is recognised and ignored');
SELECT is(ARRAY[(SELECT count(*)::int FROM nova.payment_events WHERE provider_event_id = 'EVT-CON-1'),
                (SELECT count(*)::int FROM nova.payments WHERE order_id = :id_w AND status = 'SUCCEEDED')],
          ARRAY[1, 1], 'TC-CON-010: [S03] one event row and one successful payment — revenue counted once');

-- ---------------------------------------------------------------- S04 last voucher slot
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.a@test.example.com', 'CON-STOCK-A', 1, 'CONONE1')::text$$);
SELECT tap.dblink_send_query('b', $$SELECT nova_test.order1('cust.b@test.example.com', 'CON-STOCK-B', 1, 'CONONE1')::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-011: [S04] second redemption waits on the voucher row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'vouchers_used_count_ck', 'TC-CON-012: [S04] second redemption is rejected');
SELECT is(ARRAY[(SELECT used_count FROM nova.vouchers WHERE code = 'CONONE1'),
                (SELECT count(*)::int FROM nova.order_discounts WHERE voucher_code = 'CONONE1')],
          ARRAY[1, 1], 'TC-CON-013: [S04] voucher limit of 1 is never exceeded');

-- ---------------------------------------------------------------- S05 cancel twice at the same time
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.b@test.example.com', 'CON-STOCK-A', 2, 'TPCT10')::text$$) AS id_c \gset
SELECT nova_test.reserved('CON-STOCK-A') AS res_before \gset
SELECT used_count AS vc_before FROM nova.vouchers WHERE code = 'TPCT10' \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$UPDATE nova.orders SET status = 'CANCELLED', cancel_reason_code = 'CUSTOMER_REQUEST' WHERE id = %s$$, :id_c));
SELECT tap.dblink_send_query('b', format($$WITH x AS (UPDATE nova.orders SET status = 'CANCELLED', cancel_reason_code = 'CUSTOMER_REQUEST'
                                           WHERE id = %s RETURNING 1) SELECT count(*)::text FROM x$$, :id_c));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-014: [S05] second cancellation waits on the order row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT nova_test.dbl_wait('b');
SELECT is(ARRAY[nova_test.reserved('CON-STOCK-A'),
                (SELECT count(*)::int FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id
                 WHERE i.order_id = :id_c AND r.status = 'RELEASED')],
          ARRAY[:res_before - 2, 1], 'TC-CON-015: [S05] stock released exactly once (no double release)');
SELECT is(ARRAY[(SELECT used_count FROM nova.vouchers WHERE code = 'TPCT10'),
                (SELECT count(*)::int FROM nova.order_status_history WHERE order_id = :id_c AND to_status = 'CANCELLED')],
          ARRAY[:vc_before - 1, 1], 'TC-CON-016: [S05] voucher slot returned once and one CANCELLED history row');

-- ---------------------------------------------------------------- S06 two staff, optimistic locking
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.a@test.example.com', 'CON-STOCK-B', 1)::text$$) AS id_s \gset
SELECT version AS v0 FROM nova.orders WHERE id = :id_s \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$UPDATE nova.orders SET status = 'CONFIRMED', version = version + 1 WHERE id = %s AND version = %s$$, :id_s, :v0));
SELECT tap.dblink_send_query('b', format($$WITH x AS (UPDATE nova.orders SET status = 'CANCELLED', cancel_reason_code = 'OUT_OF_STOCK',
                                           version = version + 1 WHERE id = %s AND version = %s RETURNING 1) SELECT count(*)::text FROM x$$, :id_s, :v0));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-017: [S06] second staff update waits on the order row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:0', 'TC-CON-018: [S06] stale update affects 0 rows (optimistic lock → backend returns 409)');
SELECT is((SELECT array_agg(to_status ORDER BY id)::text[] FROM nova.order_status_history WHERE order_id = :id_s),
          ARRAY['PENDING_CONFIRMATION', 'CONFIRMED'], 'TC-CON-019: [S06] no lost update: only the first change is applied and logged');

-- ---------------------------------------------------------------- S07a concurrent refunds
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.b@test.example.com', 'CON-STOCK-B', 1, NULL, 'BANK_TRANSFER')::text$$) AS id_r \gset
SELECT nova_test.dbl_value('a', format($$SELECT nova_sim.pay_online(%s, now(), 'CON-REF-R')::text$$, :id_r));
SELECT id AS pay_r FROM nova.payments WHERE order_id = :id_r AND status = 'SUCCEEDED' \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key)
                                    VALUES (%s, %s, 100000, 'Hoàn A', gen_random_uuid())$$, :pay_r, :id_r));
SELECT tap.dblink_send_query('b', format($$WITH x AS (INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key)
                                           VALUES (%s, %s, 100000, 'Hoàn B', gen_random_uuid()) RETURNING 1) SELECT count(*)::text FROM x$$, :pay_r, :id_r));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-020: [S07] second refund waits on the payment row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'payments_refunded_ck', 'TC-CON-021: [S07] refunds above the paid amount (180k) are rejected');

-- ---------------------------------------------------------------- S07b concurrent return requests
SELECT nova_test.dbl_value('a', $$SELECT nova_test.order1('cust.a@test.example.com', 'CON-STOCK-A', 1)::text$$) AS id_t \gset
SELECT nova_test.dbl_value('a', format($$SELECT nova_test.deliver(%s)::text$$, :id_t));
SELECT id AS item_t FROM nova.order_items WHERE order_id = :id_t \gset
SELECT nova_test.dbl_value('a', format($$
    WITH t AS (INSERT INTO nova.support_tickets (customer_id, order_id, category, subject)
               SELECT user_id, id, 'RETURN', 'Trả ' || g FROM nova.orders, generate_series(1, 2) g WHERE id = %s RETURNING id, order_id),
         x AS (INSERT INTO nova.return_requests (order_id, ticket_id, reason_code)
                                SELECT order_id, id, 'DEFECTIVE' FROM t RETURNING 1) SELECT count(*)::text FROM x$$, :id_t));
SELECT min(id) AS rr_a, max(id) AS rr_b FROM nova.return_requests WHERE order_id = :id_t \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
                                    VALUES (%s, %s, %s, 1)$$, :rr_a, :id_t, :item_t));
SELECT tap.dblink_send_query('b', format($$WITH x AS (INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
                                           VALUES (%s, %s, %s, 1) RETURNING 1) SELECT count(*)::text FROM x$$, :rr_b, :id_t, :item_t));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-022: [S07] second return request waits on the order line');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'order_items_return_claimed_ck', 'TC-CON-023: [S07] returning more than bought is rejected under concurrency');

SELECT tap.dblink_disconnect('a');
SELECT tap.dblink_disconnect('b');
SELECT * FROM finish();
