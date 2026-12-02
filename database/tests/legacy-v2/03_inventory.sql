-- Inventory ledger, balances and reservations (single-session behaviour).
-- Concurrency is tested separately with real parallel sessions (99_concurrency.sql).
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(15);

SELECT is(nova_test.on_hand('TST-KB-01'), 10, 'TC-INV-001: posting a purchase receipt puts the received quantity on hand');
SELECT is((SELECT count(*)::int FROM nova.inventory_movements m JOIN nova.purchase_receipts r ON r.id = m.purchase_receipt_id
           WHERE m.movement_type = 'RECEIPT'), (SELECT count(*)::int FROM nova.purchase_receipt_items),
          'TC-INV-002: one RECEIPT ledger row per posted receipt line');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.purchase_receipt_items SET quantity = 99 WHERE variant_id = nova_test.vid('TST-KB-01')$$,
    'purchase_receipt_items_frozen', 'TC-INV-003: lines of a posted receipt are frozen');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, reason)
      SELECT id, nova_test.vid('TST-KB-01'), 'ADJUSTMENT_OUT', -11, 0, 'Kiểm kê' FROM nova.warehouses$$,
    'inventory_balances_on_hand_ck', 'TC-INV-004: stock can never go negative');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after)
      SELECT id, nova_test.vid('TST-KB-01'), 'ADJUSTMENT_IN', 1, 0 FROM nova.warehouses$$,
    'inventory_movements_reference_ck', 'TC-INV-005: a manual adjustment needs a reason');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.inventory_movements SET quantity_delta = 50 WHERE variant_id = nova_test.vid('TST-KB-01')$$,
    'inventory_movements_append_only', 'TC-INV-006: ledger rows cannot be edited');
SELECT nova_test.throws_constraint(
    $$DELETE FROM nova.inventory_movements WHERE variant_id = nova_test.vid('TST-KB-01')$$,
    'inventory_movements_append_only', 'TC-INV-007: ledger rows cannot be deleted');

INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, reason)
SELECT id, nova_test.vid('TST-KB-01'), 'ADJUSTMENT_OUT', -2, 0, 'Kiểm kê thiếu' FROM nova.warehouses;
SELECT is((SELECT on_hand_after FROM nova.inventory_movements WHERE variant_id = nova_test.vid('TST-KB-01') ORDER BY id DESC LIMIT 1),
          8, 'TC-INV-008: on_hand_after records the balance after the movement');

SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, reservation_id)
      SELECT id, nova_test.vid('TST-KB-01'), 'SALE_SHIPMENT', -1, 0, NULL FROM nova.warehouses$$,
    'inventory_movements_sale_from_reservation', 'TC-INV-009: stock can only leave as a sale through a consumed reservation');

-- Reservations through a real checkout.
SELECT nova_test.order1('cust.a@test.example.com', 'TST-KB-02', 3) AS o1 \gset
SELECT is(ARRAY[nova_test.on_hand('TST-KB-02'), nova_test.reserved('TST-KB-02'), nova_test.available('TST-KB-02')],
          ARRAY[10, 3, 7], 'TC-INV-010: checkout reserves stock: on_hand unchanged, available = on_hand - reserved');
SELECT nova_test.throws_constraint(
    $$SELECT nova_test.order1('cust.b@test.example.com', 'TST-KB-02', 8)$$,
    'inventory_balances_reserved_le_on_hand_ck', 'TC-INV-011: reserving more than available is rejected (no overselling)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.inventory_reservations (order_item_id, variant_id, warehouse_id, quantity)
             SELECT i.id, i.variant_id, w.id, i.quantity FROM nova.order_items i, nova.warehouses w WHERE i.order_id = %s$$, :o1),
    'inventory_reservations_order_item_uk', 'TC-INV-012: an order line can only be reserved once');

-- Release twice: the second attempt finds no ACTIVE row and cannot double-release.
UPDATE nova.inventory_reservations SET status = 'RELEASED', release_reason = 'TEST'
 WHERE order_item_id IN (SELECT id FROM nova.order_items WHERE order_id = :o1) AND status = 'ACTIVE';
SELECT is(nova_test.reserved('TST-KB-02'), 0, 'TC-INV-013: releasing a reservation returns the held quantity');
SELECT nova_test.throws_constraint(
    format($$UPDATE nova.inventory_reservations SET status = 'RELEASED'
             WHERE order_item_id IN (SELECT id FROM nova.order_items WHERE order_id = %s)$$, :o1),
    'inventory_reservations_transition', 'TC-INV-014: a reservation cannot be released twice');
SELECT is(nova_test.reserved('TST-KB-02'), 0, 'TC-INV-015: reserved never goes below zero after a repeated release attempt');

SELECT * FROM finish();
ROLLBACK;
