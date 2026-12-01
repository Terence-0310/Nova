-- Payments, refunds, shipping and vouchers (single-session behaviour).
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(29);

-- ---------------------------------------------------------------- payments
SELECT nova_test.order1('cust.a@test.example.com', 'TST-MANY-01', 1, NULL, 'BANK_TRANSFER') AS o \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.payments (order_id, method, amount, idempotency_key) VALUES (%s, 'BANK_TRANSFER', 1, gen_random_uuid())$$, :o),
    'payments_amount_equals_order_total', 'TC-PAY-001: payment amount must equal the order total (client amount not trusted)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.payments (order_id, method, amount, idempotency_key)
             SELECT id, payment_method, total_amount, gen_random_uuid() FROM nova.orders WHERE id = %s$$, :o),
    'payments_one_open_attempt_per_order_uk', 'TC-PAY-002: only one in-flight payment attempt per order');
SELECT nova_sim.pay_online(:o, now(), 'REF-0001');
SELECT is((SELECT payment_status FROM nova.orders WHERE id = :o), 'PAID', 'TC-PAY-003: successful payment derives order payment_status = PAID');
SELECT nova_test.throws_constraint(ARRAY[
    format($$INSERT INTO nova.payments (order_id, method, amount, idempotency_key)
             SELECT id, payment_method, total_amount, gen_random_uuid() FROM nova.orders WHERE id = %s$$, :o),
    format($$UPDATE nova.payments SET status = 'SUCCEEDED', provider_reference = 'REF-0002' WHERE order_id = %s AND status = 'INITIATED'$$, :o)],
    'payments_one_succeeded_per_order_uk', 'TC-PAY-004: an order can never have two successful payments');
SELECT nova_test.order1('cust.b@test.example.com', 'TST-MANY-01', 1, NULL, 'BANK_TRANSFER') AS o3 \gset
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.pay_online(%s, now(), 'REF-0001')$$, :o3),
    'payments_provider_reference_uk', 'TC-PAY-005: one external transaction id is recorded only once');
SELECT nova_test.throws_constraint(format($$UPDATE nova.payments SET status = 'FAILED' WHERE order_id = %s AND status = 'SUCCEEDED'$$, :o),
    'payments_status_transition', 'TC-PAY-006: SUCCEEDED is terminal (cannot become FAILED)');

INSERT INTO nova.payment_events (method, provider_event_id, event_type, payload, signature_valid)
VALUES ('BANK_TRANSFER', 'EVT-1', 'payment.succeeded', '{"ref":"REF-0001"}', true)
ON CONFLICT (method, provider_event_id) DO NOTHING;
INSERT INTO nova.payment_events (method, provider_event_id, event_type, payload, signature_valid)
VALUES ('BANK_TRANSFER', 'EVT-1', 'payment.succeeded', '{"ref":"REF-0001"}', true)
ON CONFLICT (method, provider_event_id) DO NOTHING;
SELECT is((SELECT count(*)::int FROM nova.payment_events WHERE provider_event_id = 'EVT-1'), 1,
          'TC-PAY-007: a re-delivered webhook is stored once (idempotent inbox)');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.payment_events (method, provider_event_id, event_type, payload, signature_valid)
      VALUES ('BANK_TRANSFER', 'EVT-2', 'x', '{"card_number":"4111111111111111"}', true)$$,
    'payment_events_no_card_data_ck', 'TC-PAY-008: card data is refused in stored webhook payloads');

-- Refunds against the 280.000đ payment (250k + 30k shipping).
SELECT id AS p FROM nova.payments WHERE order_id = :o AND status = 'SUCCEEDED' \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key) VALUES (%s, %s, 280001, 'x', gen_random_uuid())$$, :p, :o),
    'payments_refunded_ck', 'TC-PAY-009: a refund larger than the paid amount is rejected');
INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key) VALUES (:p, :o, 100000, 'Trả 1 phần', gen_random_uuid());
UPDATE nova.refunds SET status = 'SUCCEEDED' WHERE payment_id = :p AND status = 'PENDING';
SELECT is((SELECT payment_status FROM nova.orders WHERE id = :o), 'PARTIALLY_REFUNDED', 'TC-PAY-010: partial refund → PARTIALLY_REFUNDED');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key) VALUES (%s, %s, 200000, 'x', gen_random_uuid())$$, :p, :o),
    'payments_refunded_ck', 'TC-PAY-011: cumulative refunds cannot exceed the paid amount');
INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key) VALUES (:p, :o, 180000, 'Thử lỗi', gen_random_uuid());
UPDATE nova.refunds SET status = 'FAILED', failure_message = 'Ngân hàng từ chối' WHERE payment_id = :p AND status = 'PENDING';
SELECT is((SELECT refunded_amount FROM nova.payments WHERE id = :p), 100000::bigint,
          'TC-PAY-012: a failed refund gives its amount back to the refundable budget');
INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key) VALUES (:p, :o, 180000, 'Phần còn lại', gen_random_uuid());
UPDATE nova.refunds SET status = 'SUCCEEDED' WHERE payment_id = :p AND status = 'PENDING';
SELECT is((SELECT payment_status FROM nova.orders WHERE id = :o), 'REFUNDED', 'TC-PAY-013: fully refunded payment → REFUNDED');
SELECT nova_test.order1('cust.c@test.example.com', 'TST-MANY-01', 1) AS o4 \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.refunds (payment_id, order_id, amount, reason, idempotency_key)
             SELECT id, order_id, 1000, 'x', gen_random_uuid() FROM nova.payments WHERE order_id = %s$$, :o4),
    'payments_refund_only_succeeded_ck', 'TC-PAY-014: money can only be refunded from a successful payment');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.payments (order_id, method, amount, idempotency_key)
             SELECT id, 'COD', total_amount, gen_random_uuid() FROM nova.orders WHERE id = %s$$, :o),
    'payments_order_method_fk', 'TC-PAY-015: payment method must match the method chosen on the order');

-- ---------------------------------------------------------------- shipping
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.shipments (order_id, provider_id) SELECT %s, id FROM nova.shipping_providers WHERE code = 'GHN'$$, :o4),
    'shipments_status_transition', 'TC-SHP-001: a shipment cannot be created before the order is confirmed');
SELECT nova_sim.confirm(:o4, now());
SELECT nova_sim.start_packing(:o4, now(), 'GHN');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.shipments (order_id, provider_id) SELECT %s, id FROM nova.shipping_providers WHERE code = 'GHN'$$, :o4),
    'shipments_one_active_per_order_uk', 'TC-SHP-002: one active shipment per order (MVP)');
SELECT nova_test.throws_constraint(format($$UPDATE nova.shipments SET status = 'DELIVERED' WHERE order_id = %s$$, :o4),
    'shipments_status_transition', 'TC-SHP-003: shipment cannot jump from PENDING to DELIVERED');
SELECT nova_test.throws_constraint(format($$UPDATE nova.shipments SET status = 'PICKED_UP' WHERE order_id = %s$$, :o4),
    'shipments_tracking_required', 'TC-SHP-004: carrier pick-up requires a tracking number');
SELECT nova_sim.ship(:o4, now());
SELECT is((SELECT array_agg(e.status ORDER BY e.id)::text[] FROM nova.shipment_events e JOIN nova.shipments s ON s.id = e.shipment_id
           WHERE s.order_id = :o4), ARRAY['PENDING', 'PICKED_UP'], 'TC-SHP-005: every shipment status change is logged');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, shipment_id)
             SELECT w.id, nova_test.vid('TST-MANY-01'), 'DELIVERY_RETURN', 1, 0, s.id
             FROM nova.warehouses w, nova.shipments s WHERE s.order_id = %s$$, :o4),
    'inventory_movements_delivery_return_matches', 'TC-SHP-006: stock comes back only from a RETURNED shipment');

-- ---------------------------------------------------------------- vouchers
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.vouchers (code, name, discount_type, discount_value, starts_at, ends_at)
      VALUES ('NOCAP10', 'x', 'PERCENTAGE', 10, now(), now() + interval '1 day')$$,
    'vouchers_percentage_cap_ck', 'TC-PRM-001: a percentage voucher must have a maximum discount');
SELECT nova_test.order1('cust.c@test.example.com', 'TST-MANY-01', 1) AS ov \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount)
             SELECT %s, id, 'MERCHANDISE', code, 50000 FROM nova.vouchers WHERE code = 'TFIX20'$$, :ov),
    'order_discounts_amount_le_allowed', 'TC-PRM-002: discount larger than the voucher allows is rejected');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.vouchers (code, name, discount_type, discount_value, min_order_amount, starts_at, ends_at, status)
      VALUES ('TMIN1M', 'x', 'FIXED_AMOUNT', 10000, 1000000, now() - interval '1 day', now() + interval '1 day', 'ACTIVE')$$,
    format($$INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount)
             SELECT %s, id, 'MERCHANDISE', code, 10000 FROM nova.vouchers WHERE code = 'TMIN1M'$$, :ov)],
    'order_discounts_min_order', 'TC-PRM-003: voucher minimum order amount is enforced');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount)
             SELECT %s, id, 'MERCHANDISE', code, 10000 FROM nova.vouchers WHERE code = 'TPAUSE'$$, :ov),
    'order_discounts_voucher_active', 'TC-PRM-004: a paused/expired voucher cannot be applied');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount)
             SELECT %s, id, 'MERCHANDISE', code, 10000 FROM nova.vouchers WHERE code = 'TSHIP'$$, :ov),
    'order_discounts_voucher_target', 'TC-PRM-005: a shipping voucher cannot discount merchandise');
SELECT nova_test.order1('cust.a@test.example.com', 'TST-MANY-01', 1, 'TFIX20');
SELECT nova_test.throws_constraint($$SELECT nova_test.order1('cust.a@test.example.com', 'TST-MANY-01', 1, 'TFIX20')$$,
    'order_discounts_per_user_limit', 'TC-PRM-006: per-customer usage limit is enforced');
SELECT nova_test.order1('cust.a@test.example.com', 'TST-MANY-01', 1, 'TONE1');
SELECT nova_test.throws_constraint($$SELECT nova_test.order1('cust.b@test.example.com', 'TST-MANY-01', 1, 'TONE1')$$,
    'vouchers_used_count_ck', 'TC-PRM-007: total usage limit is enforced');
SELECT is(ARRAY[nova.voucher_max_discount('PERCENTAGE', 10, 30000, 1200000),
                nova.voucher_max_discount('PERCENTAGE', 10, 30000, 99999),
                nova.voucher_max_discount('FIXED_AMOUNT', 50000, NULL, 30000)],
          ARRAY[30000, 9999, 30000]::bigint[],
          'TC-PRM-008: discount = min(base, fixed value | floor(percent) capped) — never above the base');

SELECT * FROM finish();
ROLLBACK;
