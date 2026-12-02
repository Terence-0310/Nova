-- BR-03 atomic multi-store checkout, BR-04 idempotency, BR-05 inventory, BR-06 independent fulfilment, BR-07 snapshots.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(35);

SELECT count(*) AS orders_before FROM nova.orders \gset
SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'SKU-P2', '1', 'shop-b', 'SKU-P2', '1') AS o \gset

-- ---------------------------------------------------------------- BR-03 checkout
SELECT is(ARRAY[(SELECT count(*)::int FROM nova.seller_orders WHERE order_id = :o),
                (SELECT count(*)::int FROM nova.order_items WHERE order_id = :o),
                (SELECT count(*)::int FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id WHERE i.order_id = :o),
                (SELECT count(*)::int FROM nova.payment_allocations WHERE order_id = :o),
                (SELECT count(*)::int FROM nova.commission_records c JOIN nova.seller_orders so ON so.id = c.seller_order_id WHERE so.order_id = :o)],
          ARRAY[2, 2, 2, 2, 2], 'TC-CHK-001: one checkout → 1 parent, 2 seller orders, lines, reservations, allocations, commission snapshots');
SELECT is((SELECT array_agg(right(seller_order_code, 2) || ':' || total_amount ORDER BY seller_order_code) FROM nova.seller_orders WHERE order_id = :o),
          ARRAY['-A:320000', '-B:520000'], 'TC-CHK-002: seller orders NOVA…-A / -B with their own totals (goods + 20k shipping)');
SELECT is((SELECT total_amount FROM nova.orders WHERE id = :o), 840000::bigint, 'TC-CHK-003: parent total = Σ seller orders = 840.000');
SELECT is((SELECT array_agg(rate_bps_snapshot ORDER BY c.store_id) FROM nova.commission_records c JOIN nova.seller_orders so ON so.id = c.seller_order_id
           WHERE so.order_id = :o), ARRAY[600, 400], 'TC-CHK-004: commission rule chosen per store at checkout (default 6%, store rule 4%)');
SELECT lives_ok('SET CONSTRAINTS ALL IMMEDIATE', 'TC-CHK-005: commit-time checks (totals, allocations) pass for a valid checkout');
SET CONSTRAINTS ALL DEFERRED;
SELECT nova_test.throws_constraint(
    $$SELECT nova_test.buy('cust.b@test.example.com', 'COD', 'shop-a', 'SKU-1', '1', 'shop-a', 'SKU-DRAFT', '1')$$,
    'order_items_listing_not_sellable', 'TC-CHK-006: one non-sellable SKU (listing pending review) rejects the checkout');
SELECT nova_test.throws_constraint(
    $$SELECT nova_test.buy('cust.b@test.example.com', 'COD', 'shop-b', 'SKU-1', '1', 'shop-a', 'SKU-1', '11')$$,
    'inventories_reserved_le_on_hand_ck', 'TC-CHK-007: a SKU without enough stock rejects the whole multi-store checkout');
SELECT is((SELECT count(*)::int FROM nova.orders), :orders_before + 1,
          'TC-CHK-008: rejected checkouts leave no parent order, seller order or line behind (rollback)');
SELECT nova_test.throws_as('admin@test.example.com',
    format($$UPDATE nova.stores SET status = 'SUSPENDED' WHERE id = %s; SELECT nova_test.buy('cust.b@test.example.com', 'COD', 'shop-b', 'SKU-P2', '1')$$,
           nova_test.store('shop-b')),
    'seller_orders_store_active', 'TC-CHK-009: a suspended store cannot receive orders');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, checkout_idempotency_key, checkout_request_hash)
      VALUES (nova_test.uid('cust.c@test.example.com'), 'COD', 100000, 100000, gen_random_uuid(), sha256('x'::bytea))$$,
    $$INSERT INTO nova.seller_orders (order_id, store_id, store_name, subtotal_amount, total_amount, placed_at, status_changed_at, seller_order_code)
      SELECT currval(pg_get_serial_sequence('nova.orders', 'id')), nova_test.store('shop-a'), '-', 100000, 100000, now(), now(), '-'$$,
    'SET CONSTRAINTS ALL IMMEDIATE'],
    'orders_totals_match_lines', 'TC-CHK-010: a seller order without lines (or totals ≠ Σ lines) is rejected at commit');

-- ---------------------------------------------------------------- BR-04 idempotency
SELECT 'cccccccc-0000-4000-8000-000000000001'::uuid AS k \gset
SELECT nova_test.act('cust.c@test.example.com');
SELECT nova_sim.place_order(nova_test.uid('cust.c@test.example.com'), nova_sim.items(nova_test.lv('shop-a', 'SKU-2'), 1), 'COD', :'k') AS r1 \gset
SELECT nova_sim.place_order(nova_test.uid('cust.c@test.example.com'), nova_sim.items(nova_test.lv('shop-a', 'SKU-2'), 1), 'COD', :'k') AS r2 \gset
SELECT ok(:r1 = :r2 AND (SELECT count(*) FROM nova.orders WHERE checkout_idempotency_key = :'k') = 1,
          'TC-IDM-001: same key + same payload → the same order (retry / double tap)');
SELECT nova_test.throws_constraint(
    format($$SELECT nova_sim.place_order(nova_test.uid('cust.c@test.example.com'), nova_sim.items(nova_test.lv('shop-a', 'SKU-2'), 2), 'COD', %L)$$, :'k'),
    'orders_idempotency_conflict', 'TC-IDM-002: same key + different payload → conflict');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, checkout_idempotency_key)
      VALUES (nova_test.uid('cust.c@test.example.com'), 'COD', 1, 1, gen_random_uuid())$$,
    'orders_request_hash_required', 'TC-IDM-003: a checkout without request hash is refused');

-- ---------------------------------------------------------------- BR-07 snapshots
SELECT nova_test.act('owner.a@test.example.com');
UPDATE nova.listing_variants SET price_vnd = 999000, seller_sku = 'SKU-P2-NEW' WHERE id = nova_test.lv('shop-a', 'SKU-P2');
SELECT nova_test.act('admin@test.example.com');
UPDATE nova.stores SET name = 'Shop A đổi tên' WHERE slug = 'shop-a';
SELECT is((SELECT unit_price || '|' || seller_sku || '|' || store_name FROM nova.order_items WHERE order_id = :o AND store_id = nova_test.store('shop-a')),
          '300000|SKU-P2|Shop A', 'TC-SNP-001: later price/SKU/store-name changes never alter the order line');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.order_items (seller_order_id, listing_variant_id, quantity, unit_price, order_id, product_id, variant_id, sku, product_name, variant_name, line_subtotal, line_total)
             VALUES (%s, %s, 1, 120001, 0, 0, 0, '-', '-', '-', 0, 0)$$, nova_test.so(:o, 'shop-a'), nova_test.lv('shop-a', 'SKU-2')),
    'order_items_price_changed', 'TC-SNP-002: a stale price is detected (checkout must be re-confirmed)');
SELECT nova_test.throws_constraint(format($$UPDATE nova.order_items SET unit_price = 1 WHERE order_id = %s$$, :o),
    'order_items_immutable', 'TC-SNP-003: order lines are immutable snapshots');
SELECT nova_test.throws_constraint(format($$UPDATE nova.order_address_snapshots SET address_line = 'x' WHERE order_id = %s$$, :o),
    'order_address_snapshots_append_only', 'TC-SNP-004: the address snapshot never changes');
SELECT nova_test.throws_constraint(format($$UPDATE nova.seller_orders SET total_amount = 1 WHERE order_id = %s$$, :o),
    'seller_orders_immutable', 'TC-SNP-005: seller order money is immutable');
SELECT is((SELECT warranty_months || '|' || warranty_terms FROM nova.order_items WHERE order_id = :o AND store_id = nova_test.store('shop-b')),
          '12|Điều khoản test phiên bản 1', 'TC-SNP-006: warranty terms are snapshotted on the line at checkout');

-- ---------------------------------------------------------------- BR-05 inventory
SELECT is(ARRAY[nova_test.inv('shop-b', 'SKU-P2', 'on_hand'), nova_test.inv('shop-b', 'SKU-P2', 'reserved'), nova_test.inv('shop-b', 'SKU-P2')],
          ARRAY[100, 1, 99], 'TC-INV-001: checkout reserves (on_hand unchanged, available = on_hand − reserved)');
SELECT nova_test.act('owner.a@test.example.com');
SELECT nova_sim.fulfil(nova_test.so(:o, 'shop-a'), now(), 'SHIPPING');
SELECT is(ARRAY[nova_test.inv('shop-a', 'SKU-P2-NEW', 'on_hand'), nova_test.inv('shop-a', 'SKU-P2-NEW', 'reserved')], ARRAY[99, 0],
          'TC-INV-002: hand-over to the carrier decreases on_hand and reserved once');
SELECT is((SELECT count(*)::int FROM nova.inventory_movements m JOIN nova.inventory_reservations r ON r.id = m.reservation_id
           JOIN nova.order_items i ON i.id = r.order_item_id WHERE i.order_id = :o AND m.operation_key = 'SHIP:' || r.id), 1,
          'TC-INV-003: the shipment movement carries its idempotent operation key');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
      SELECT 0, 0, id, 'ADJUSTMENT_IN', 1, 0, 'x', 'ADJ-1' FROM nova.inventories LIMIT 1$$ || ';' ||
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
      SELECT 0, 0, id, 'ADJUSTMENT_IN', 1, 0, 'x', 'ADJ-1' FROM nova.inventories LIMIT 1$$,
    'inventory_movements_operation_key_uk', 'TC-INV-004: replaying the same stock operation key is rejected');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason)
      SELECT 0, 0, id, 'ADJUSTMENT_IN', 1, 0, 'x' FROM nova.inventories LIMIT 1$$,
    'inventory_movements_operation_key_required', 'TC-INV-005: manual stock operations need an operation key');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
             SELECT 0, 0, id, 'ADJUSTMENT_OUT', -1000, 0, 'x', 'ADJ-NEG' FROM nova.inventories WHERE listing_variant_id = %s$$, nova_test.lv('shop-a', 'SKU-1')),
    'inventories_on_hand_ck', 'TC-INV-006: stock never goes negative');

-- ---------------------------------------------------------------- BR-06 independent fulfilment
SELECT is((SELECT status FROM nova.orders WHERE id = :o), 'PENDING_CONFIRMATION',
          'TC-FUL-001: parent status = least advanced seller order (A shipping, B pending)');
SELECT nova_test.act('owner.b@test.example.com');
SELECT nova_sim.cancel(nova_test.so(:o, 'shop-b'), now(), 'OUT_OF_STOCK');
SELECT is(ARRAY[(SELECT status FROM nova.seller_orders WHERE id = nova_test.so(:o, 'shop-a')),
                (SELECT status FROM nova.orders WHERE id = :o)]::text[], ARRAY['SHIPPING', 'SHIPPING'],
          'TC-FUL-002: cancelling shop B never cancels shop A; parent follows the remaining seller order');
SELECT is(ARRAY[nova_test.inv('shop-b', 'SKU-P2', 'reserved'), (SELECT count(*)::int FROM nova.inventory_reservations r
                JOIN nova.order_items i ON i.id = r.order_item_id WHERE i.seller_order_id = nova_test.so(:o, 'shop-b') AND r.status = 'RELEASED')],
          ARRAY[0, 1], 'TC-FUL-003: the cancelled seller order releases exactly its reservation');
SELECT nova_test.throws_constraint(
    format($$UPDATE nova.inventory_reservations SET status = 'RELEASED' WHERE order_item_id IN (SELECT id FROM nova.order_items WHERE seller_order_id = %s)$$,
           nova_test.so(:o, 'shop-b')),
    'inventory_reservations_transition', 'TC-FUL-004: a reservation cannot be released twice');
SELECT is((SELECT status FROM nova.payment_allocations WHERE seller_order_id = nova_test.so(:o, 'shop-b')), 'VOIDED',
          'TC-FUL-005: the COD share of the cancelled store is voided, not collected');
SELECT nova_test.buy('cust.c@test.example.com', 'COD', 'shop-b', 'SKU-1', '1') AS ob \gset
SELECT nova_test.throws_as('staff.a.orders@test.example.com',
    format($$UPDATE nova.seller_orders SET status = 'CONFIRMED' WHERE id = %s$$, nova_test.so(:ob, 'shop-b')),
    'store_access_denied', 'TC-FUL-006: staff of shop A cannot process a seller order of shop B');
SELECT nova_test.buy('cust.b@test.example.com', 'COD', 'shop-a', 'SKU-1', '1') AS o2 \gset
SELECT nova_test.throws_as('cust.a@test.example.com',
    format($$SELECT nova_sim.cancel(%s, now(), 'CUSTOMER_REQUEST')$$, nova_test.so(:o2, 'shop-a')),
    'store_access_denied', 'TC-FUL-007: a customer cannot cancel someone else''s seller order');
SELECT nova_test.lives_as('cust.b@test.example.com',
    format($$SELECT nova_sim.cancel(%s, now(), 'CUSTOMER_REQUEST')$$, nova_test.so(:o2, 'shop-a')),
    'TC-FUL-008: the customer can cancel their own pending seller order');
SELECT is((SELECT status FROM nova.orders WHERE id = :o2), 'CANCELLED', 'TC-FUL-009: parent is CANCELLED when all its seller orders are');
SELECT nova_test.buy('cust.c@test.example.com', 'COD', 'shop-a', 'SKU-2', '1') AS o3 \gset
SELECT nova_test.throws_constraint(format($$UPDATE nova.seller_orders SET status = 'SHIPPING' WHERE id = %s$$, nova_test.so(:o3, 'shop-a')),
    'seller_orders_status_transition', 'TC-FUL-010: seller orders follow the transition matrix (no PENDING → SHIPPING)');

SELECT * FROM finish();
ROLLBACK;
