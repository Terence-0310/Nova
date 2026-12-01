-- Orders: totals, snapshots, idempotency, lifecycle and its side effects.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(28);

SELECT nova_sim.set_actor(nova_test.uid('staff@test.example.com'));

-- 2 x 500k + 1 x 200k, voucher 10% capped at 30k, shipping 30k.
SELECT nova_sim.place_order(nova_test.uid('cust.a@test.example.com'),
       jsonb_build_array(jsonb_build_object('variant_id', nova_test.vid('TST-KB-01'), 'qty', 2),
                         jsonb_build_object('variant_id', nova_test.vid('TST-KB-02'), 'qty', 1)),
       'COD', 'TPCT10', 30000) AS o1 \gset
SELECT is((SELECT ARRAY[subtotal_amount, merchandise_discount_amount, shipping_fee_amount, total_amount] FROM nova.orders WHERE id = :o1),
          ARRAY[1200000, 30000, 30000, 1200000]::bigint[], 'TC-ORD-001: totals computed from catalog prices and capped voucher');
SELECT is((SELECT sum(discount_amount)::bigint FROM nova.order_items WHERE order_id = :o1), 30000::bigint,
          'TC-ORD-002: voucher discount fully allocated to order lines (Σ line discounts = order discount)');
SELECT lives_ok('SET CONSTRAINTS ALL IMMEDIATE', 'TC-ORD-003: deferred totals check passes for a correct order');
SET CONSTRAINTS ALL DEFERRED;

SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, recipient_name, recipient_phone,
                               shipping_province, shipping_ward, shipping_address_line, checkout_idempotency_key)
      VALUES (nova_test.uid('cust.b@test.example.com'), 'COD', 999, 999, 'B', '0922222222', 'HCM', 'P', 'x', gen_random_uuid())$$,
    'SET CONSTRAINTS ALL IMMEDIATE'],
    'orders_totals_match_lines', 'TC-ORD-004: an order without lines is rejected at commit');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, recipient_name, recipient_phone,
                               shipping_province, shipping_ward, shipping_address_line, checkout_idempotency_key)
      VALUES (nova_test.uid('cust.b@test.example.com'), 'COD', 100, 100, 'B', '0922222222', 'HCM', 'P', 'x', gen_random_uuid())$$,
    $$INSERT INTO nova.order_items (order_id, variant_id, product_id, sku, product_name, variant_name, unit_price, unit_cost,
                                    quantity, line_subtotal, line_total)
      SELECT currval(pg_get_serial_sequence('nova.orders', 'id')), v.id, v.product_id, v.sku, 'x', 'x', v.price, 0, 1, v.price, v.price
      FROM nova.product_variants v WHERE v.sku = 'TST-KB-02'$$,
    'SET CONSTRAINTS ALL IMMEDIATE'],
    'orders_totals_match_lines', 'TC-ORD-005: header subtotal different from Σ lines is rejected at commit');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, recipient_name, recipient_phone,
                               shipping_province, shipping_ward, shipping_address_line, checkout_idempotency_key)
      VALUES (nova_test.uid('cust.b@test.example.com'), 'COD', 100000, 1, 'B', '0922222222', 'HCM', 'P', 'x', gen_random_uuid())$$,
    'orders_total_formula_ck', 'TC-ORD-006: total must equal subtotal - discounts + shipping');
SELECT nova_test.throws_constraint(
    format($$UPDATE nova.order_items SET unit_price = 1 WHERE order_id = %s$$, :o1),
    'order_items_immutable', 'TC-ORD-007: order line snapshot cannot be edited');
SELECT nova_test.throws_constraint(
    format($$DELETE FROM nova.order_items WHERE order_id = %s$$, :o1),
    'order_items_immutable', 'TC-ORD-008: order lines are never deleted');

UPDATE nova.product_variants SET price = 777000, variant_name = 'Tên mới' WHERE sku = 'TST-KB-01';
UPDATE nova.addresses SET address_line = '999 Đường Đã Đổi' WHERE user_id = nova_test.uid('cust.a@test.example.com');
SELECT is((SELECT unit_price FROM nova.order_items WHERE order_id = :o1 AND sku = 'TST-KB-01'), 500000::bigint,
          'TC-ORD-009: catalog price change does not change historical order price');
SELECT is((SELECT shipping_address_line FROM nova.orders WHERE id = :o1), '1 Đường Test',
          'TC-ORD-010: editing the address book does not change the order address snapshot');
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET total_amount = 1 WHERE id = %s$$, :o1),
    'orders_immutable_snapshot', 'TC-ORD-011: order money fields are immutable after checkout');

SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'SHIPPING' WHERE id = %s$$, :o1),
    'orders_status_transition', 'TC-ORD-012: skipping states (PENDING → SHIPPING) is rejected');
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'CANCELLED' WHERE id = %s$$, :o1),
    'orders_cancelled_consistency_ck', 'TC-ORD-013: cancelling requires a reason code');

-- Idempotent checkout: replaying the same key returns the same order.
SELECT 'b7d4c0a2-0000-4000-8000-000000000001'::uuid AS k \gset
SELECT nova_test.order1('cust.b@test.example.com', 'TST-MANY-01', 1, NULL, 'COD', :'k') AS r1 \gset
SELECT nova_test.order1('cust.b@test.example.com', 'TST-MANY-01', 1, NULL, 'COD', :'k') AS r2 \gset
SELECT ok(:r1 = :r2 AND (SELECT count(*) FROM nova.orders WHERE checkout_idempotency_key = :'k') = 1,
          'TC-ORD-014: retrying checkout with the same idempotency key returns the same single order');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.orders (user_id, payment_method, subtotal_amount, total_amount, recipient_name, recipient_phone,
                                      shipping_province, shipping_ward, shipping_address_line, checkout_idempotency_key)
             VALUES (nova_test.uid('cust.b@test.example.com'), 'COD', 1, 1, 'B', '0922222222', 'HCM', 'P', 'x', %L)$$, :'k'),
    'orders_idempotency_uk', 'TC-ORD-015: a raw duplicate (user, idempotency key) is rejected by the unique key');

-- Lifecycle side effects.
SELECT nova_test.order1('cust.c@test.example.com', 'TST-KB-02', 2, 'TFIX20') AS o2 \gset
SELECT (SELECT used_count FROM nova.vouchers WHERE code = 'TFIX20') AS used_before \gset
SELECT nova_sim.cancel(:o2, now(), 'CUSTOMER_REQUEST');
SELECT is(ARRAY[(SELECT count(*)::int FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id
                 WHERE i.order_id = :o2 AND r.status = 'RELEASED'), nova_test.reserved('TST-KB-02') - 1],
          ARRAY[1, 0], 'TC-ORD-016: cancelling releases exactly the reserved quantity of that order');
SELECT is((SELECT used_count FROM nova.vouchers WHERE code = 'TFIX20'), :used_before - 1,
          'TC-ORD-017: cancelling returns the voucher usage slot');
SELECT is((SELECT array_agg(to_status ORDER BY id)::text[] FROM nova.order_status_history WHERE order_id = :o2),
          ARRAY['PENDING_CONFIRMATION', 'CANCELLED'], 'TC-ORD-018: every status change is written to history by trigger');
SELECT is((SELECT changed_by FROM nova.order_status_history WHERE order_id = :o2 AND to_status = 'CANCELLED'),
          nova_test.uid('staff@test.example.com'), 'TC-ORD-019: history records the acting user (SET LOCAL nova.actor_user_id)');
SELECT nova_test.throws_constraint(format($$UPDATE nova.order_status_history SET to_status = 'COMPLETED' WHERE order_id = %s$$, :o2),
    'order_status_history_append_only', 'TC-ORD-020: status history cannot be rewritten');
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'CONFIRMED' WHERE id = %s$$, :o2),
    'orders_status_transition', 'TC-ORD-021: CANCELLED is terminal');
SELECT nova_test.throws_constraint(format($$DELETE FROM nova.orders WHERE id = %s$$, :o2),
    'orders_append_only', 'TC-ORD-022: orders are never hard-deleted');

-- Shipping prerequisites and stock consumption.
SELECT nova_sim.confirm(:o1, now());
SELECT nova_sim.set_status(:o1, 'PACKING', now());
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'SHIPPING' WHERE id = %s$$, :o1),
    'orders_shipping_requires_shipment', 'TC-ORD-023: SHIPPING requires a picked-up shipment');
INSERT INTO nova.shipments (order_id, provider_id) SELECT :o1, id FROM nova.shipping_providers WHERE code = 'GHN';
SELECT nova_test.on_hand('TST-KB-01') AS onhand_before \gset
SELECT nova_sim.ship(:o1, now());
SELECT is(nova_test.on_hand('TST-KB-01'), :onhand_before - 2, 'TC-ORD-024: handing over to the carrier decrements on_hand exactly once');
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET shipping_address_line = 'Đổi' WHERE id = %s$$, :o1),
    'orders_address_locked', 'TC-ORD-025: delivery address cannot change once shipping');
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'DELIVERED' WHERE id = %s$$, :o1),
    'orders_delivered_requires_shipment', 'TC-ORD-026: DELIVERED requires the shipment to be delivered');
SELECT nova_test.throws_constraint(
    format($$UPDATE nova.orders SET status = 'CANCELLED', cancel_reason_code = 'CUSTOMER_REQUEST' WHERE id = %s$$, :o1),
    'orders_cancel_in_transit', 'TC-ORD-027: an order in transit cannot be cancelled unless delivery failed');

-- Bank-transfer order delivered but never paid → cannot be COMPLETED.
SELECT nova_test.order1('cust.b@test.example.com', 'TST-MANY-01', 1, NULL, 'BANK_TRANSFER') AS o3 \gset
SELECT nova_test.deliver(:o3);
SELECT nova_test.throws_constraint(format($$UPDATE nova.orders SET status = 'COMPLETED' WHERE id = %s$$, :o3),
    'orders_completed_requires_payment', 'TC-ORD-028: an unpaid order cannot be COMPLETED');

SELECT * FROM finish();
ROLLBACK;
