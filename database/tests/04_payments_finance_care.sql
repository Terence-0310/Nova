-- BR-08 payment allocation & refund, BR-09 commission/ledger/settlement/payout (+ financial reconciliation), BR-10 Nova Care.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(44);

-- ---------------------------------------------------------------- BR-08 COD per store
SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'SKU-1', '1', 'shop-b', 'SKU-1', '1') AS c \gset
SELECT is(ARRAY[(SELECT status FROM nova.payments WHERE order_id = :c), (SELECT payment_status FROM nova.orders WHERE id = :c)]::text[],
          ARRAY['PENDING', 'PENDING'], 'TC-PAY-001: choosing COD never marks the order PAID');
SELECT nova_test.act('owner.a@test.example.com'); SELECT nova_sim.fulfil(nova_test.so(:c, 'shop-a'), now(), 'SHIPPING');
SELECT nova_test.act(NULL);                         SELECT nova_sim.deliver(nova_test.so(:c, 'shop-a'), now() + interval '2 days');
SELECT is(ARRAY[(SELECT status FROM nova.payment_allocations WHERE seller_order_id = nova_test.so(:c, 'shop-a')),
                (SELECT status FROM nova.payment_allocations WHERE seller_order_id = nova_test.so(:c, 'shop-b')),
                (SELECT status FROM nova.payments WHERE order_id = :c)]::text[],
          ARRAY['COLLECTED', 'PENDING', 'PENDING'], 'TC-PAY-002: COD is collected per store at ITS delivery only');
SELECT nova_test.act('owner.b@test.example.com'); SELECT nova_sim.fulfil(nova_test.so(:c, 'shop-b'), now(), 'SHIPPING');
SELECT nova_test.act(NULL);                         SELECT nova_sim.deliver(nova_test.so(:c, 'shop-b'), now() + interval '2 days');
SELECT is(ARRAY[(SELECT status FROM nova.payments WHERE order_id = :c), (SELECT payment_status FROM nova.orders WHERE id = :c)]::text[],
          ARRAY['SUCCEEDED', 'PAID'], 'TC-PAY-003: the payment is PAID only when every store share is collected');
SELECT is((SELECT count(*)::int FROM nova.seller_ledger_entries WHERE seller_order_id IN (nova_test.so(:c, 'shop-a'), nova_test.so(:c, 'shop-b'))
           AND entry_type = 'SALE_CREDIT'), 2, 'TC-PAY-004: each delivered + collected seller order is credited to its store');
SELECT nova_test.buy('cust.b@test.example.com', 'SANDBOX_GATEWAY', 'shop-a', 'SKU-2', '1') AS w \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.payment_allocations (payment_id, order_id, seller_order_id, amount)
             SELECT p.id, p.order_id, %s, 1 FROM nova.payments p WHERE p.order_id = %s$$, nova_test.so(:w, 'shop-a'), :w),
    'payment_allocations_amount_matches', 'TC-PAY-005: an allocation must equal its seller order total');
SELECT nova_test.throws_constraint(ARRAY[
    format($$UPDATE nova.payments SET status = 'FAILED' WHERE order_id = %s$$, :w),
    format($$INSERT INTO nova.payments (order_id, method, amount, idempotency_key) SELECT id, payment_method, total_amount, gen_random_uuid() FROM nova.orders WHERE id = %s$$, :w),
    'SET CONSTRAINTS ALL IMMEDIATE'],
    'payment_allocations_sum_matches', 'TC-PAY-006: a payment attempt must be fully allocated to seller orders (checked at commit)');
SELECT is(nova_sim.process_payment_webhook('EVT-T1', :w, 'SBX-T1') || '/' || nova_sim.process_payment_webhook('EVT-T1', :w, 'SBX-T1'),
          'PROCESSED/DUPLICATE', 'TC-PAY-007: a re-delivered webhook is ignored (inbox key)');
SELECT nova_test.buy('cust.c@test.example.com', 'SANDBOX_GATEWAY', 'shop-a', 'SKU-2', '1') AS w2 \gset
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.pay_online(%s, now(), 'SBX-T1')$$, :w2),
    'payments_provider_reference_uk', 'TC-PAY-008: one external transaction is recorded only once');
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.refund(%s, 120001, 100000, now())$$, nova_test.so(:c, 'shop-a')),
    'payment_allocations_refunded_ck', 'TC-PAY-009: a refund cannot exceed what the store share collected (120.001 > 120.000)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.refunds (payment_id, order_id, payment_allocation_id, seller_order_id, amount, reason, idempotency_key)
             SELECT payment_id, order_id, id, seller_order_id, 1000, 'x', gen_random_uuid() FROM nova.payment_allocations WHERE order_id = %s$$, :w2),
    'payment_allocations_refund_only_collected_ck', 'TC-PAY-010: money not yet collected cannot be refunded');

-- ---------------------------------------------------------------- BR-09 reconciliation scenario (blueprint §07)
SELECT nova_test.act('admin@test.example.com');
UPDATE nova.commission_rules SET status = 'RETIRED' WHERE rule_code = 'T-SHOP-B';      -- both shops at the 6% default
SELECT nova_test.buy('cust.c@test.example.com', 'SANDBOX_GATEWAY', 'shop-a', 'SKU-P2', '1', 'shop-b', 'SKU-P2', '1') AS r \gset
SELECT nova_test.act(NULL); SELECT nova_sim.pay_online(:r, now(), 'SBX-RECON');
SELECT nova_test.act('owner.a@test.example.com'); SELECT nova_sim.fulfil(nova_test.so(:r, 'shop-a'), now(), 'SHIPPING');
SELECT nova_test.act('owner.b@test.example.com'); SELECT nova_sim.fulfil(nova_test.so(:r, 'shop-b'), now(), 'SHIPPING');
SELECT nova_test.act(NULL);
SELECT nova_sim.deliver(nova_test.so(:r, 'shop-a'), now() + interval '2 days'), nova_sim.deliver(nova_test.so(:r, 'shop-b'), now() + interval '2 days');
CREATE TEMP VIEW recon AS
SELECT so.store_id, a.amount AS allocation, c.fee_amount AS commission,
       (SELECT sum(signed_amount) FROM nova.seller_ledger_entries e WHERE e.seller_order_id = so.id) AS payable
FROM nova.seller_orders so JOIN nova.payment_allocations a ON a.seller_order_id = so.id
JOIN nova.commission_records c ON c.seller_order_id = so.id
WHERE so.order_id = :r;
SELECT is((SELECT total_amount FROM nova.orders WHERE id = :r), 840000::bigint, 'TC-FIN-001: order total = 840.000 (300.000 + 500.000 + 2 × 20.000)');
SELECT is((SELECT array_agg(allocation ORDER BY store_id) FROM recon), ARRAY[320000, 520000]::bigint[], 'TC-FIN-002: payment allocation A = 320.000, B = 520.000');
SELECT is((SELECT array_agg(commission ORDER BY store_id) FROM recon), ARRAY[18000, 30000]::bigint[], 'TC-FIN-003: commission 6% on merchandise only: A = 18.000, B = 30.000');
SELECT is((SELECT array_agg(payable ORDER BY store_id) FROM recon)::bigint[], ARRAY[302000, 490000]::bigint[], 'TC-FIN-004: seller payable A = 302.000, B = 490.000');
SELECT is((SELECT ARRAY[sum(commission), sum(payable), sum(allocation)] FROM recon)::bigint[], ARRAY[48000, 792000, 840000]::bigint[],
          'TC-FIN-005: reconciliation 840.000 = 48.000 commission + 792.000 seller payable');
SELECT nova.post_seller_order_revenue(nova_test.so(:r, 'shop-a'));
SELECT is((SELECT count(*)::int FROM nova.seller_ledger_entries WHERE seller_order_id = nova_test.so(:r, 'shop-a')), 2,
          'TC-FIN-006: posting revenue again creates no duplicate ledger entry (event_key)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key, description, available_at)
             VALUES (%s, %s, 'SALE_CREDIT', 320000, 'SO:%s:SALE', 'dup', now())$$, nova_test.store('shop-a'), nova_test.so(:r, 'shop-a'), nova_test.so(:r, 'shop-a')),
    'seller_ledger_entries_event_key_uk', 'TC-FIN-007: the same business event can never be posted twice');
SELECT nova_test.throws_constraint($$UPDATE nova.seller_ledger_entries SET signed_amount = 1$$,
    'seller_ledger_entries_append_only', 'TC-FIN-008: the ledger is append-only (corrections are new entries)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key, description, available_at)
             VALUES (%s, %s, 'SALE_CREDIT', -5, 'X1', 'x', now())$$, nova_test.store('shop-a'), nova_test.so(:r, 'shop-a')),
    'seller_ledger_entries_sign_ck', 'TC-FIN-009: the sign convention per entry type is enforced');

-- partial and full refund of shop B → proportional commission reversal, never above the commission
SELECT nova_test.act('admin@test.example.com');
SELECT nova_sim.refund(nova_test.so(:r, 'shop-b'), 100000, 100000, now());
SELECT is((SELECT array_agg(entry_type || ' ' || signed_amount ORDER BY id) FROM nova.seller_ledger_entries
           WHERE seller_order_id = nova_test.so(:r, 'shop-b') AND refund_id IS NOT NULL),
          ARRAY['REFUND_DEBIT -100000', 'COMMISSION_REVERSAL 6000'], 'TC-FIN-010: partial refund 100.000 → debit 100.000, commission reversal 6.000');
SELECT nova_sim.refund(nova_test.so(:r, 'shop-b'), 400000, 400000, now());
SELECT nova_sim.refund(nova_test.so(:r, 'shop-b'), 20000, 0, now());
SELECT is((SELECT ARRAY[reversed_amount, fee_amount] FROM nova.commission_records WHERE seller_order_id = nova_test.so(:r, 'shop-b')),
          ARRAY[30000, 30000]::bigint[], 'TC-FIN-011: full refund of a seller order reverses exactly the whole commission (shipping refund reverses nothing)');
SELECT is((SELECT sum(signed_amount) FROM nova.seller_ledger_entries WHERE seller_order_id = nova_test.so(:r, 'shop-b'))::bigint, 0::bigint,
          'TC-FIN-012: after a full refund (goods + shipping) the store is owed nothing for that seller order');
SELECT is((SELECT payment_status FROM nova.orders WHERE id = :r), 'PARTIALLY_REFUNDED', 'TC-FIN-013: parent payment status reflects the refunds');

-- settlement, refund after settlement, negative balance, payouts
SELECT nova_sim.settle(nova_test.store('shop-a'), current_date, current_date + 15) AS st \gset
SELECT is((SELECT status FROM nova.settlements WHERE id = :st), 'APPROVED', 'TC-FIN-014: shop A settlement approved for a positive amount');
SELECT is((SELECT total_amount FROM nova.settlements WHERE id = :st),
          (SELECT sum(signed_amount) FROM nova.seller_ledger_entries WHERE store_id = nova_test.store('shop-a'))::bigint,
          'TC-FIN-015: settlement total = Σ of the store''s eligible ledger entries');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.settlements (store_id, period_start, period_end) VALUES (%s, current_date + 16, current_date + 30);
             INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
             SELECT currval(pg_get_serial_sequence('nova.settlements', 'id')), store_id, ledger_entry_id, amount FROM nova.settlement_items WHERE settlement_id = %s LIMIT 1$$,
           nova_test.store('shop-a'), :st),
    'settlement_items_ledger_entry_uk', 'TC-FIN-016: a ledger entry can never be settled twice');
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.payout(%s, approved_amount + 1) FROM nova.settlements WHERE id = %s$$, :st, :st),
    'settlements_paid_ck', 'TC-FIN-017: a payout cannot exceed the approved settlement');
SELECT nova_sim.payout(:st, 1000, false) AS p1 \gset
UPDATE nova.payouts SET status = 'FAILED', processed_at = now(), failure_message = 'Sai tài khoản (mô phỏng)' WHERE id = :p1;
SELECT nova_sim.payout(:st);
SELECT is((SELECT status || ':' || (paid_amount = approved_amount)::text FROM nova.settlements WHERE id = :st), 'PAID:true',
          'TC-FIN-018: a failed payout frees its amount; the settlement is PAID when fully paid');
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.payout(%s, 1)$$, :st),
    'settlements_paid_ck', 'TC-FIN-019: nothing more can be paid on a fully paid settlement (no duplicate payout)');
SELECT nova_sim.refund(nova_test.so(:r, 'shop-a'), 300000, 300000, now());
SELECT is((SELECT sum(e.signed_amount) FROM nova.seller_ledger_entries e WHERE e.store_id = nova_test.store('shop-a')
           AND NOT EXISTS (SELECT 1 FROM nova.settlement_items si WHERE si.ledger_entry_id = e.id))::bigint, -282000::bigint,
          'TC-FIN-020: refund after settlement → −300.000 + 18.000 reversal = −282.000 carried for the store');
SELECT nova_test.throws_constraint(ARRAY[
    format($$SELECT nova_sim.settle(%s, current_date + 16, current_date + 30, false)$$, nova_test.store('shop-a')),
    format($$UPDATE nova.settlements SET status = 'APPROVED' WHERE store_id = %s AND status = 'DRAFT'$$, nova_test.store('shop-a'))],
    'settlements_approved_ck', 'TC-FIN-021: a negative balance is never approved for payout (not collected from the seller)');
SELECT nova_test.throws_constraint(format($$SELECT nova_sim.settle(%s, current_date, current_date + 3)$$, nova_test.store('shop-a')),
    'settlements_no_overlap_ck', 'TC-FIN-022: settlement periods of a store cannot overlap');

-- commission policy
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.commission_rules (rule_code, scope, rate_bps, effective_from, status) VALUES ('T-OVERLAP', 'PLATFORM_DEFAULT', 700, '2026-06-01', 'ACTIVE')$$,
    'commission_rules_no_overlap_ck', 'TC-FIN-023: two active rules of the same scope cannot overlap in time');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.commission_rules (rule_code, scope, rate_bps, effective_from) VALUES ('T-BAD', 'PLATFORM_DEFAULT', 10001, now())$$,
    'commission_rules_rate_ck', 'TC-FIN-024: rate is limited to 0–10000 basis points');
UPDATE nova.commission_rules SET rate_bps = 900 WHERE rule_code = 'T-DEFAULT';
SELECT is((SELECT rate_bps_snapshot || ':' || fee_amount FROM nova.commission_records WHERE seller_order_id = nova_test.so(:r, 'shop-a')), '600:18000',
          'TC-FIN-025: changing the rule never changes the commission snapshot of past orders');
SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'SKU-2', '1') AS u \gset
SELECT is((SELECT count(*)::int FROM nova.seller_ledger_entries WHERE seller_order_id = nova_test.so(:u, 'shop-a')), 0,
          'TC-FIN-026: nothing is credited to a store before delivery and collection');
SELECT nova_test.throws_as('owner.a@test.example.com',
    format($$SELECT nova.post_ledger_adjustment(%s, 1000000, 'tự cộng', 'ADJ-SELF')$$, nova_test.store('shop-a')),
    'platform_role_required', 'TC-FIN-027: a store cannot post ledger adjustments for itself');

-- ---------------------------------------------------------------- BR-10 Nova Care
SELECT nova_test.act('cust.a@test.example.com');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.support_tickets (customer_id, seller_order_id, category, subject) VALUES (%s, %s, 'RETURN', 'x');
             INSERT INTO nova.return_requests (order_id, seller_order_id, ticket_id, reason_code)
             VALUES (0, %s, currval(pg_get_serial_sequence('nova.support_tickets', 'id')), 'CHANGED_MIND')$$,
           nova_test.uid('cust.a@test.example.com'), nova_test.so(:u, 'shop-a'), nova_test.so(:u, 'shop-a')),
    'return_requests_order_delivered', 'TC-CARE-001: goods can only be returned after THEIR seller order was delivered');
INSERT INTO nova.support_tickets (customer_id, seller_order_id, category, subject)
VALUES (nova_test.uid('cust.a@test.example.com'), nova_test.so(:c, 'shop-a'), 'RETURN', 'Trả hàng') RETURNING id AS t \gset
INSERT INTO nova.return_requests (order_id, seller_order_id, ticket_id, reason_code)
VALUES (0, nova_test.so(:c, 'shop-a'), :t, 'NOT_COMPATIBLE') RETURNING id AS rr \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
             SELECT %s, order_id, id, 2 FROM nova.order_items WHERE seller_order_id = %s$$, :rr, nova_test.so(:c, 'shop-a')),
    'order_items_return_claimed_ck', 'TC-CARE-002: cannot return more units than were bought');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
             SELECT %s, order_id, id, 1 FROM nova.order_items WHERE seller_order_id = %s$$, :rr, nova_test.so(:c, 'shop-b')),
    'return_request_items_item_seller_order_fk', 'TC-CARE-003: a return can only contain lines of its own seller order (store)');
SELECT nova_test.throws_as('cust.b@test.example.com',
    format($$INSERT INTO nova.support_tickets (customer_id, seller_order_id, category, subject) VALUES (%s, %s, 'ORDER', 'x')$$,
           nova_test.uid('cust.b@test.example.com'), nova_test.so(:c, 'shop-a')),
    'support_tickets_order_owner', 'TC-CARE-004: a customer cannot open a ticket on someone else''s order');
SELECT nova_test.throws_as('owner.b@test.example.com',
    format($$INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body) VALUES (%s, %s, 'STAFF_REPLY', 'xin chào')$$,
           :t, nova_test.uid('owner.b@test.example.com')),
    'support_ticket_messages_author_allowed', 'TC-CARE-005: store B cannot write in a ticket of store A');
SELECT nova_test.throws_as('owner.b@test.example.com', format($$UPDATE nova.return_requests SET status = 'APPROVED', resolution = 'REFUND' WHERE id = %s$$, :rr),
    'store_access_denied', 'TC-CARE-006: store B cannot decide a return of store A');
SELECT is((SELECT count(*)::int FROM nova.warranty_records w JOIN nova.order_items i ON i.id = w.order_item_id
           WHERE i.seller_order_id = nova_test.so(:c, 'shop-a')), 1, 'TC-CARE-007: delivery of a seller order creates warranty records from the snapshot');

SELECT * FROM finish();
ROLLBACK;
