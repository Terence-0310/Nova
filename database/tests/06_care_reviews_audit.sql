-- Nova Care (warranty, returns, tickets), Nova Picks, reviews and audit log.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(22);

SELECT nova_sim.set_actor(nova_test.uid('staff@test.example.com'));
SELECT nova_test.order1('cust.a@test.example.com', 'TST-KB-01', 2) AS o \gset
SELECT id AS item FROM nova.order_items WHERE order_id = :o \gset

-- ---------------------------------------------------------------- returns before delivery
INSERT INTO nova.support_tickets (customer_id, order_id, order_item_id, category, subject)
VALUES (nova_test.uid('cust.a@test.example.com'), :o, :item, 'RETURN', 'Trả hàng') RETURNING id AS t1 \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_requests (order_id, ticket_id, reason_code) VALUES (%s, %s, 'CHANGED_MIND')$$, :o, :t1),
    'return_requests_order_delivered', 'TC-CARE-001: goods can only be returned after delivery');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.support_tickets (customer_id, order_id, category, subject)
             VALUES (nova_test.uid('cust.b@test.example.com'), %s, 'ORDER', 'Đơn của người khác')$$, :o),
    'support_tickets_order_owner', 'TC-CARE-002: a customer cannot open a ticket on someone else''s order');

-- Policy text changes BEFORE delivery must not affect the snapshot taken at checkout.
UPDATE nova.warranty_policies SET duration_months = 1, terms = 'Điều khoản mới' WHERE code = 'TEST-12M';
SELECT nova_test.deliver(:o);

SELECT is((SELECT ARRAY[(w.ends_on - w.starts_on + 1) > 360, w.starts_on = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date]
           FROM nova.warranty_records w WHERE w.order_item_id = :item),
          ARRAY[true, true], 'TC-CARE-003: delivery creates a 12-month warranty record from the checkout snapshot (policy later changed to 1 month)');
SELECT is((SELECT warranty_terms FROM nova.order_items WHERE id = :item), 'Điều khoản test phiên bản 1',
          'TC-CARE-004: warranty terms on the order line keep the version shown at purchase');

-- ---------------------------------------------------------------- returns after delivery
INSERT INTO nova.return_requests (order_id, ticket_id, reason_code) VALUES (:o, :t1, 'NOT_COMPATIBLE') RETURNING id AS rr1 \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity) VALUES (%s, %s, %s, 3)$$, :rr1, :o, :item),
    'order_items_return_claimed_ck', 'TC-CARE-005: cannot return more units than were bought');
INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity) VALUES (:rr1, :o, :item, 1);
INSERT INTO nova.support_tickets (customer_id, order_id, order_item_id, category, subject)
VALUES (nova_test.uid('cust.a@test.example.com'), :o, :item, 'RETURN', 'Trả thêm') RETURNING id AS t2 \gset
INSERT INTO nova.return_requests (order_id, ticket_id, reason_code) VALUES (:o, :t2, 'DEFECTIVE') RETURNING id AS rr2 \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity) VALUES (%s, %s, %s, 2)$$, :rr2, :o, :item),
    'order_items_return_claimed_ck', 'TC-CARE-006: several return requests together cannot exceed the bought quantity');
UPDATE nova.return_requests SET status = 'REJECTED', staff_note = 'Không đủ điều kiện' WHERE id = :rr1;
SELECT is((SELECT return_claimed_quantity FROM nova.order_items WHERE id = :item), 0,
          'TC-CARE-007: a rejected return gives its quantity back');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity, item_condition, restock_decision)
             VALUES (%s, %s, %s, 1, 'DEFECTIVE', 'RESTOCK')$$, :rr2, :o, :item),
    'return_request_items_no_restock_defective_ck', 'TC-CARE-008: defective goods can never be restocked');
SELECT ok((SELECT count(*) FROM nova.support_ticket_messages WHERE ticket_id = :t1 AND message_type = 'STATUS_CHANGE') >= 2,
          'TC-CARE-009: return status changes are logged into the ticket thread');
SELECT nova_test.throws_constraint(format($$UPDATE nova.return_requests SET status = 'APPROVED' WHERE id = %s$$, :rr1),
    'return_requests_status_transition', 'TC-CARE-010: REJECTED return is terminal');

INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body)
VALUES (:t2, nova_test.uid('staff@test.example.com'), 'STAFF_REPLY', 'Nova đã nhận yêu cầu');
SELECT isnt((SELECT first_response_at FROM nova.support_tickets WHERE id = :t2), NULL,
            'TC-CARE-011: first staff reply sets first_response_at (support KPI)');

-- ---------------------------------------------------------------- warranty claims
INSERT INTO nova.support_tickets (customer_id, order_id, order_item_id, category, subject)
VALUES (nova_test.uid('cust.a@test.example.com'), :o, :item, 'WARRANTY', 'Bảo hành') RETURNING id AS t3 \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.warranty_claims (warranty_record_id, ticket_id, issue_description, submitted_at)
             SELECT id, %s, 'Lỗi', now() + interval '2 years' FROM nova.warranty_records WHERE order_item_id = %s$$, :t3, :item),
    'warranty_claims_within_period', 'TC-CARE-012: a warranty claim after the warranty end date is rejected');
SELECT lives_ok(
    format($$INSERT INTO nova.warranty_claims (warranty_record_id, ticket_id, issue_description)
             SELECT id, %s, 'Phím bị liệt' FROM nova.warranty_records WHERE order_item_id = %s$$, :t3, :item),
    'TC-CARE-013: a claim inside the warranty period is accepted');
SELECT nova_test.throws_constraint(
    format($$UPDATE nova.warranty_claims SET status = 'COMPLETED' WHERE ticket_id = %s$$, :t3),
    'warranty_claims_status_transition', 'TC-CARE-014: warranty claim cannot skip review/approval');

-- ---------------------------------------------------------------- reviews
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 6 FROM nova.order_items WHERE id = %s$$, :item),
    'product_reviews_rating_ck', 'TC-REV-001: rating must be within 1–5');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.b@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE id = %s$$, :item),
    'product_reviews_verified_purchase', 'TC-REV-002: only the buyer can review (verified purchase)');
SELECT nova_test.order1('cust.b@test.example.com', 'TST-KB-02', 1) AS ob \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.b@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE order_id = %s$$, :ob),
    'product_reviews_verified_purchase', 'TC-REV-003: an undelivered order cannot be reviewed');
SELECT nova_test.throws_constraint(ARRAY[
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE id = %s$$, :item),
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 4 FROM nova.order_items WHERE id = %s$$, :item)],
    'product_reviews_order_item_uk', 'TC-REV-004: one review per purchased line (no duplicates)');

-- ---------------------------------------------------------------- audit log
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.audit_logs (action, entity_type, changes) VALUES ('user.change_password', 'user', '{"password_hash":"$2a$10$x"}')$$,
    'audit_logs_no_secrets_ck', 'TC-AUD-001: secrets are refused in the audit log');
INSERT INTO nova.audit_logs (action, entity_type, entity_id, changes) VALUES ('product_variant.update_price', 'product_variant', 1, '{"price":{"old":1,"new":2}}');
SELECT nova_test.throws_constraint($$UPDATE nova.audit_logs SET action = 'x.y'$$,
    'audit_logs_append_only', 'TC-AUD-002: audit entries cannot be edited or deleted');

-- ---------------------------------------------------------------- Nova Picks
INSERT INTO nova.bundles (code, slug, name, usage_scenario_id, budget_max_amount, status)
SELECT 'TB-1', 'tb-1', 'Combo test', id, 800000, 'ACTIVE' FROM nova.usage_scenarios WHERE code = 'STUDY_DESK';
INSERT INTO nova.bundle_items (bundle_id, variant_id, quantity, is_optional)
SELECT b.id, nova_test.vid(x.sku), x.q, x.opt FROM nova.bundles b, (VALUES ('TST-KB-01', 1, false), ('TST-KB-02', 2, true)) AS x(sku, q, opt)
WHERE b.code = 'TB-1';
UPDATE nova.product_variants SET price = 450000 WHERE sku = 'TST-KB-01';
SELECT is((SELECT ARRAY[full_price, required_price] FROM nova.v_bundle_pricing WHERE code = 'TB-1'),
          ARRAY[850000, 450000]::numeric[],
          'TC-PCK-001: combo price is always Σ current SKU prices (optional items excluded from required price)');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.bundle_items SET quantity = 11 WHERE variant_id = nova_test.vid('TST-KB-02')$$,
    'bundle_items_quantity_ck', 'TC-PCK-002: combo item quantity is limited to 1–10');

SELECT * FROM finish();
ROLLBACK;
