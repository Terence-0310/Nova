-- =============================================================================
-- Marketplace concurrency with REAL parallel sessions (dblink connections a, b).
-- Each scenario: A opens a transaction and takes the lock, B sends the competing
-- statement asynchronously and is shown to be BLOCKED on a lock (pg_stat_activity),
-- then A commits and B's outcome is checked. Data is committed in nova_test only,
-- on the CON-* SKUs. Default isolation READ COMMITTED.
-- =============================================================================
SET search_path = tap, nova, public;
SELECT plan(30);

SELECT nova_test.dbl_open('a');
SELECT nova_test.dbl_open('b');
CREATE TEMP TABLE ids (k text PRIMARY KEY, v bigint);
INSERT INTO ids VALUES ('admin', nova_test.uid('admin@test.example.com')), ('owner_a', nova_test.uid('owner.a@test.example.com')),
                       ('owner_b', nova_test.uid('owner.b@test.example.com'));
SELECT v AS admin FROM ids WHERE k = 'admin' \gset
SELECT v AS owner_a FROM ids WHERE k = 'owner_a' \gset
SELECT v AS owner_b FROM ids WHERE k = 'owner_b' \gset

-- ---------------------------------------------------------------- S01 last unit of a store SKU
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'CON-LAST', '1')::text$$);
SELECT tap.dblink_send_query('b', $$SELECT nova_test.buy('cust.b@test.example.com', 'COD', 'shop-a', 'CON-LAST', '1')::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-001: [S01] second buyer waits on the store inventory row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'inventories_reserved_le_on_hand_ck', 'TC-CON-002: [S01] second checkout rejected after the first commits (no overselling)');
SELECT is(ARRAY[nova_test.inv('shop-a', 'CON-LAST', 'on_hand'), nova_test.inv('shop-a', 'CON-LAST', 'reserved'),
                (SELECT count(*)::int FROM nova.order_items WHERE listing_variant_id = nova_test.lv('shop-a', 'CON-LAST'))],
          ARRAY[1, 1, 1], 'TC-CON-003: [S01] one order holds the last unit; stock never negative');

-- ---------------------------------------------------------------- S02 double submit of a multi-store checkout
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_sim.place_order(nova_test.uid('cust.c@test.example.com'),
        nova_sim.items(nova_test.lv('shop-a', 'CON-A'), 1, nova_test.lv('shop-b', 'CON-B'), 1), 'COD', 'dddddddd-0000-4000-8000-000000000002')::text$$) AS id_a \gset
SELECT tap.dblink_send_query('b', $$SELECT nova_sim.place_order(nova_test.uid('cust.c@test.example.com'),
        nova_sim.items(nova_test.lv('shop-a', 'CON-A'), 1, nova_test.lv('shop-b', 'CON-B'), 1), 'COD', 'dddddddd-0000-4000-8000-000000000002')::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-004: [S02] the retry with the same key waits for the first request');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:' || :'id_a', 'TC-CON-005: [S02] the retry returns the SAME parent order');
SELECT is(ARRAY[(SELECT count(*)::int FROM nova.orders WHERE checkout_idempotency_key = 'dddddddd-0000-4000-8000-000000000002'),
                (SELECT count(*)::int FROM nova.seller_orders WHERE order_id = :id_a)],
          ARRAY[1, 2], 'TC-CON-006: [S02] one parent order with its two seller orders — no duplicate');

-- ---------------------------------------------------------------- S03 webhook re-delivered concurrently
SELECT nova_test.dbl_value('a', $$SELECT nova_test.buy('cust.c@test.example.com', 'SANDBOX_GATEWAY', 'shop-a', 'CON-A', '1')::text$$) AS id_w \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT is(nova_test.dbl_value('a', format($$SELECT nova_sim.process_payment_webhook('EVT-CON-1', %s, 'SBX-CON-1')$$, :id_w)), 'PROCESSED',
          'TC-CON-007: [S03] first delivery processed');
SELECT tap.dblink_send_query('b', format($$SELECT nova_sim.process_payment_webhook('EVT-CON-1', %s, 'SBX-CON-1')$$, :id_w));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-008: [S03] duplicate delivery waits on the inbox key');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:DUPLICATE', 'TC-CON-009: [S03] duplicate recognised; payment recorded once');

-- ---------------------------------------------------------------- S04 concurrent refunds of one store share (170.000 collected)
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.refund(%s, 100000, 100000, now())$$, nova_test.so(:id_w, 'shop-a')));
SELECT tap.dblink_send_query('b', format($$SELECT nova_sim.refund(%s, 100000, 100000, now())::text$$, nova_test.so(:id_w, 'shop-a')));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-010: [S04] second refund waits on the allocation row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'payment_allocations_refunded_ck', 'TC-CON-011: [S04] refunds above the collected share are rejected');
SELECT is((SELECT refunded_amount FROM nova.payment_allocations WHERE seller_order_id = nova_test.so(:id_w, 'shop-a')), 100000::bigint,
          'TC-CON-012: [S04] refund counter = 100.000 (only the first refund)');

-- ---------------------------------------------------------------- deliver S02 order → ledger entries for both stores
SELECT nova_test.dbl_run('a', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_a));
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.fulfil(%s, now(), 'SHIPPING')$$, nova_test.so(:id_a, 'shop-a')));
SELECT nova_test.dbl_run('a', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_b));
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.fulfil(%s, now(), 'SHIPPING')$$, nova_test.so(:id_a, 'shop-b')));
SELECT nova_test.dbl_run('a', $$SELECT set_config('nova.actor_user_id', '', false)$$);
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.deliver(%s, now() + interval '2 days'), nova_sim.deliver(%s, now() + interval '2 days')$$,
                                   nova_test.so(:id_a, 'shop-a'), nova_test.so(:id_a, 'shop-b')));

-- ---------------------------------------------------------------- S05 the same ledger event posted by two sessions
SELECT nova_test.dbl_run('a', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :admin));
SELECT nova_test.dbl_run('b', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :admin));
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_run('a', format($$SELECT nova.post_ledger_adjustment(%s, 5000, 'Điều chỉnh', 'ADJ-CON-1')$$, nova_test.store('shop-b')));
SELECT tap.dblink_send_query('b', format($$SELECT nova.post_ledger_adjustment(%s, 5000, 'Điều chỉnh', 'ADJ-CON-1')::text$$, nova_test.store('shop-b')));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-013: [S05] the second posting of the same event waits on the event key');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'seller_ledger_entries_event_key_uk', 'TC-CON-014: [S05] the duplicate ledger posting is rejected');
SELECT is((SELECT count(*)::int FROM nova.seller_ledger_entries WHERE event_key = 'ADJ-CON-1'), 1, 'TC-CON-015: [S05] exactly one ledger entry');

-- ---------------------------------------------------------------- S06 one ledger entry pulled into two settlements
SELECT nova_test.dbl_value('a', format($$SELECT nova_sim.settle(%s, current_date, current_date + 15, false)::text$$, nova_test.store('shop-b'))) AS s1 \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$DELETE FROM nova.settlement_items WHERE settlement_id = %s$$, :s1));
SELECT tap.dblink_exec('a', format($$INSERT INTO nova.settlements (store_id, period_start, period_end) VALUES (%s, current_date + 16, current_date + 30)$$, nova_test.store('shop-b')));
SELECT tap.dblink_exec('a', format($$INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
        SELECT currval(pg_get_serial_sequence('nova.settlements', 'id')), %s, id, 0 FROM nova.seller_ledger_entries WHERE event_key = 'ADJ-CON-1'$$, nova_test.store('shop-b')));
SELECT tap.dblink_send_query('b', format($$WITH x AS (INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
        SELECT %s, %s, id, 0 FROM nova.seller_ledger_entries WHERE event_key = 'ADJ-CON-1' RETURNING 1) SELECT count(*)::text FROM x$$, :s1, nova_test.store('shop-b')));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-016: [S06] the same entry added to a second settlement waits');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'settlement_items_ledger_entry_uk', 'TC-CON-017: [S06] a ledger entry is never settled twice');

-- ---------------------------------------------------------------- S07 two payouts racing for one approved settlement
SELECT tap.dblink_exec('a', format($$INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
        SELECT %s, store_id, id, 0 FROM nova.seller_ledger_entries e WHERE store_id = %s
        AND NOT EXISTS (SELECT 1 FROM nova.settlement_items si WHERE si.ledger_entry_id = e.id)$$, :s1, nova_test.store('shop-b')));
SELECT tap.dblink_exec('a', format($$UPDATE nova.settlements SET status = 'APPROVED' WHERE id = %s$$, :s1));
SELECT approved_amount AS appr FROM nova.settlements WHERE id = :s1 \gset
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.payout(%s, %s, false)$$, :s1, :appr));
SELECT tap.dblink_send_query('b', format($$SELECT nova_sim.payout(%s, 1, false)::text$$, :s1));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-018: [S07] the second payout waits on the settlement row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), 'settlements_paid_ck', 'TC-CON-019: [S07] payouts never exceed the approved amount');
SELECT is((SELECT paid_amount = approved_amount FROM nova.settlements WHERE id = :s1), true, 'TC-CON-020: [S07] paid counter = approved amount');

-- ---------------------------------------------------------------- S08 concurrent cancellation of one seller order
SELECT nova_test.dbl_value('a', $$SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'CON-A', '2', 'shop-b', 'CON-B', '1')::text$$) AS id_c \gset
SELECT nova_test.inv('shop-a', 'CON-A', 'reserved') AS res_before \gset
SELECT nova_test.dbl_run('a', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_a));
SELECT nova_test.dbl_run('b', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_a));
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_run('a', format($$SELECT nova_sim.cancel(%s, now(), 'OUT_OF_STOCK')$$, nova_test.so(:id_c, 'shop-a')));
SELECT tap.dblink_send_query('b', format($$WITH x AS (UPDATE nova.seller_orders SET status = 'CANCELLED', cancel_reason_code = 'OUT_OF_STOCK'
        WHERE id = %s AND status <> 'CANCELLED' RETURNING 1) SELECT count(*)::text FROM x$$, nova_test.so(:id_c, 'shop-a')));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-021: [S08] the second cancellation waits on the seller order row');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:0', 'TC-CON-022: [S08] the second cancellation finds nothing to do');
SELECT is(ARRAY[nova_test.inv('shop-a', 'CON-A', 'reserved'), (SELECT CASE status WHEN 'PENDING_CONFIRMATION' THEN 1 ELSE 0 END FROM nova.seller_orders WHERE id = nova_test.so(:id_c, 'shop-b'))],
          ARRAY[:res_before - 2, 1], 'TC-CON-023: [S08] shop A stock released exactly once; shop B seller order untouched');

-- ---------------------------------------------------------------- S09 two staff, optimistic locking
SELECT version AS v0 FROM nova.seller_orders WHERE id = nova_test.so(:id_c, 'shop-b') \gset
SELECT nova_test.dbl_run('a', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_b));
SELECT nova_test.dbl_run('b', format($$SELECT set_config('nova.actor_user_id', '%s', false)$$, :owner_b));
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT tap.dblink_exec('a', format($$UPDATE nova.seller_orders SET status = 'CONFIRMED', version = version + 1 WHERE id = %s AND version = %s$$, nova_test.so(:id_c, 'shop-b'), :v0));
SELECT tap.dblink_send_query('b', format($$WITH x AS (UPDATE nova.seller_orders SET status = 'CANCELLED', cancel_reason_code = 'OUT_OF_STOCK', version = version + 1
        WHERE id = %s AND version = %s RETURNING 1) SELECT count(*)::text FROM x$$, nova_test.so(:id_c, 'shop-b'), :v0));
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-024: [S09] the second staff update waits');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT is(nova_test.dbl_wait('b'), 'OK:0', 'TC-CON-025: [S09] the stale update affects 0 rows (backend → HTTP 409)');
SELECT is((SELECT status FROM nova.seller_orders WHERE id = nova_test.so(:id_c, 'shop-b')), 'CONFIRMED', 'TC-CON-026: [S09] no lost update');

-- ---------------------------------------------------------------- S10 deadlock detection (opposite lock order on purpose)
SELECT id AS inv1 FROM nova.inventories WHERE listing_variant_id = nova_test.lv('shop-a', 'CON-A') \gset
SELECT id AS inv2 FROM nova.inventories WHERE listing_variant_id = nova_test.lv('shop-b', 'CON-B') \gset
SELECT tap.dblink_exec('a', 'BEGIN'); SELECT tap.dblink_exec('b', 'BEGIN');
SELECT tap.dblink_exec('a', format('UPDATE nova.inventories SET updated_at = now() WHERE id = %s', :inv1));
SELECT tap.dblink_exec('b', format('UPDATE nova.inventories SET updated_at = now() WHERE id = %s', :inv2));
SELECT tap.dblink_send_query('a', format($$WITH x AS (UPDATE nova.inventories SET updated_at = now() WHERE id = %s RETURNING 1) SELECT count(*)::text FROM x$$, :inv2));
SELECT pg_sleep(0.2);
SELECT tap.dblink_send_query('b', format($$WITH x AS (UPDATE nova.inventories SET updated_at = now() WHERE id = %s RETURNING 1) SELECT count(*)::text FROM x$$, :inv1));
SELECT nova_test.dbl_wait('a') || ' / ' || nova_test.dbl_wait('b') AS dl \gset
SELECT tap.dblink_exec('a', 'ROLLBACK'); SELECT tap.dblink_exec('b', 'ROLLBACK');
SELECT is((length(:'dl') - length(replace(:'dl', '40P01', ''))) / 5, 1,
          'TC-CON-027: [S10] PostgreSQL detects the deadlock and aborts exactly one transaction (40P01 → backend retries)');
SELECT is((SELECT count(*)::int FROM nova.inventories WHERE id IN (:inv1, :inv2) AND reserved <= on_hand), 2,
          'TC-CON-028: [S10] data stays consistent after the deadlock rollback');

-- ---------------------------------------------------------------- S11 sorted locking: crossed multi-store checkouts both succeed
SELECT tap.dblink_exec('a', 'BEGIN');
SELECT nova_test.dbl_value('a', $$SELECT nova_sim.place_order(nova_test.uid('cust.a@test.example.com'),
        nova_sim.items(nova_test.lv('shop-a', 'CON-A'), 1, nova_test.lv('shop-b', 'CON-B'), 1), 'COD')::text$$);
SELECT tap.dblink_send_query('b', $$SELECT nova_sim.place_order(nova_test.uid('cust.b@test.example.com'),
        nova_sim.items(nova_test.lv('shop-b', 'CON-B'), 1, nova_test.lv('shop-a', 'CON-A'), 1), 'COD')::text$$);
SELECT ok(nova_test.dbl_is_blocked('b'), 'TC-CON-029: [S11] crossed checkout waits (same lock order, no deadlock)');
SELECT tap.dblink_exec('a', 'COMMIT');
SELECT matches(nova_test.dbl_wait('b'), '^OK:[0-9]+$', 'TC-CON-030: [S11] both checkouts succeed — stable lock order prevents deadlocks');

SELECT tap.dblink_disconnect('a');
SELECT tap.dblink_disconnect('b');
SELECT * FROM finish();
