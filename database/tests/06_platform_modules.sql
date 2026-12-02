-- Platform modules kept from v2 and re-verified on the v3 marketplace schema:
-- identity, Nova Fit (verdicts on the MASTER variant, shared by every store offer), Nova Picks, reviews, audit.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(22);

-- ---------------------------------------------------------------- identity
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.users (email, password_hash, full_name) VALUES ('Upper@Test.example.com', '$2a$10$abcdefghijklmnopqrstuv', 'X')$$,
    'users_email_lowercase_ck', 'TC-IAM-001: email must be stored lower-case');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.users (email, password_hash, full_name) VALUES ('cust.a@test.example.com', '$2a$10$abcdefghijklmnopqrstuv', 'X')$$,
    'users_email_uk', 'TC-IAM-002: duplicate email rejected');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.users (email, password_hash, full_name) VALUES ('plain@test.example.com', 'MatKhau123', 'X')$$,
    'users_password_hash_ck', 'TC-IAM-003: plaintext password rejected (only bcrypt/argon2id hashes)');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.refresh_tokens (user_id, token_hash, family_id, expires_at)
      VALUES (nova_test.uid('cust.a@test.example.com'), '\x0102'::bytea, gen_random_uuid(), now() + interval '7 days')$$,
    'refresh_tokens_hash_len_ck', 'TC-IAM-004: refresh token stored only as a 32-byte SHA-256 hash');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.refresh_tokens (user_id, token_hash, family_id, expires_at)
      VALUES (nova_test.uid('cust.a@test.example.com'), sha256('tok'::bytea), gen_random_uuid(), now() + interval '7 days')$$,
    $$INSERT INTO nova.refresh_tokens (user_id, token_hash, family_id, expires_at)
      VALUES (nova_test.uid('cust.b@test.example.com'), sha256('tok'::bytea), gen_random_uuid(), now() + interval '7 days')$$],
    'refresh_tokens_hash_uk', 'TC-IAM-005: the same refresh token hash cannot be stored twice');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
      VALUES (nova_test.uid('cust.a@test.example.com'), 'A', '0911111111', 'HCM', 'P1', 'x', true)$$,
    'addresses_one_default_per_user_uk', 'TC-IAM-006: a customer has at most one default address');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.users SET status = 'DELETED' WHERE email = 'cust.c@test.example.com'$$,
    'users_deleted_consistency_ck', 'TC-IAM-007: DELETED status requires deleted_at (soft delete)');
SELECT is((SELECT uuid_extract_version(public_id) FROM nova.users WHERE email = 'cust.a@test.example.com'), 7::smallint,
          'TC-IAM-008: users get a UUIDv7 public identifier');

-- ---------------------------------------------------------------- Nova Fit (verdicts belong to the master variant)
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, source_note, verified_by, verified_at)
      SELECT pv.id, d.id, 'CONDITIONAL_COMPATIBLE', 'STAFF_TEST', 'test', nova_test.uid('admin@test.example.com'), now()
      FROM nova.product_variants pv, nova.device_models d WHERE pv.sku = 'P2-V1' AND d.name = 'Laptop Test 14'$$,
    'variant_compatibilities_conditions_ck', 'TC-FIT-001: CONDITIONAL verdict requires written conditions');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, verified_by, verified_at)
      SELECT pv.id, d.id, 'VERIFIED_COMPATIBLE', 'STAFF_TEST', nova_test.uid('admin@test.example.com'), now()
      FROM nova.product_variants pv, nova.device_models d WHERE pv.sku = 'P2-V1' AND d.name = 'Laptop Test 14'$$,
    'variant_compatibilities_source_ck', 'TC-FIT-002: a verdict without source (url or note) is rejected');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, source_note, verified_by, verified_at)
      SELECT pv.id, d.id, 'VERIFIED_COMPATIBLE', 'STAFF_TEST', 'again', nova_test.uid('admin@test.example.com'), now()
      FROM nova.product_variants pv, nova.device_models d WHERE pv.sku = 'P1-V1' AND d.name = 'Laptop Test 14'$$,
    'variant_compatibilities_pair_uk', 'TC-FIT-003: one verdict per (master variant, device model), shared by all store offers');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note, verified_by, verified_at)
      SELECT pv.id, d.id, 'UNKNOWN', 'chưa rõ', 'STAFF_TEST', 'x', nova_test.uid('admin@test.example.com'), now()
      FROM nova.product_variants pv, nova.device_models d WHERE pv.sku = 'P2-V1' AND d.name = 'Laptop Test 14'$$,
    'variant_compatibilities_status_ck', 'TC-FIT-004: UNKNOWN is never stored (absence of row = unknown)');
SELECT results_eq(
    $$SELECT v.sku::text, coalesce(vc.status, 'UNKNOWN')::text
      FROM nova.product_variants v CROSS JOIN nova.device_models d
      LEFT JOIN nova.variant_compatibilities vc ON vc.variant_id = v.id AND vc.device_model_id = d.id
      WHERE d.name = 'Laptop Test 14' AND v.sku IN ('P1-V1', 'P1-V2', 'P2-V1') ORDER BY v.sku$$,
    $$VALUES ('P1-V1', 'VERIFIED_COMPATIBLE'), ('P1-V2', 'CONDITIONAL_COMPATIBLE'), ('P2-V1', 'UNKNOWN')$$,
    'TC-FIT-005: compatibility lookup returns stored verdicts and UNKNOWN for missing data');
SELECT is((SELECT array_agg(pub.store_slug ORDER BY pub.store_slug)::text[]
           FROM nova.variant_compatibilities vc
           JOIN nova.device_models d ON d.id = vc.device_model_id AND d.name = 'Laptop Test 14'
           JOIN nova.v_public_listing_variants pub ON pub.product_variant_id = vc.variant_id
           WHERE vc.status = 'VERIFIED_COMPATIBLE'),
          ARRAY['shop-a', 'shop-b'],
          'TC-FIT-006: one verified verdict on the master variant applies to every public store offer of it');

-- ---------------------------------------------------------------- Nova Picks (price from = cheapest current public offers)
INSERT INTO nova.bundles (code, slug, name, usage_scenario_id, budget_max_amount, status)
SELECT 'TB-1', 'tb-1', 'Combo test', id, 800000, 'ACTIVE' FROM nova.usage_scenarios WHERE code = 'STUDY_DESK';
INSERT INTO nova.bundle_items (bundle_id, variant_id, quantity, is_optional)
SELECT b.id, pv.id, x.q, x.opt FROM nova.bundles b, (VALUES ('P1-V1', 1, false), ('P2-V1', 2, true)) AS x(sku, q, opt)
JOIN nova.product_variants pv ON pv.sku = x.sku WHERE b.code = 'TB-1';
SELECT is((SELECT ARRAY[full_price, required_price]::bigint[] FROM nova.v_bundle_pricing WHERE code = 'TB-1'),
          ARRAY[695000, 95000]::bigint[],
          'TC-PCK-001: combo price = Σ cheapest public offer (shop-b 95.000 + 2 × shop-a 300.000); optional items excluded from required price');
SELECT nova_test.act('owner.b@test.example.com');
UPDATE nova.listing_variants SET price_vnd = 90000 WHERE id = nova_test.lv('shop-b', 'SKU-1');
SELECT nova_test.act(NULL);
SELECT is((SELECT required_price::bigint FROM nova.v_bundle_pricing WHERE code = 'TB-1'), 90000::bigint,
          'TC-PCK-002: combo price follows the current store price (never stored)');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.bundle_items SET quantity = 11 WHERE bundle_id = (SELECT id FROM nova.bundles WHERE code = 'TB-1')$$,
    'bundle_items_quantity_ck', 'TC-PCK-003: combo item quantity is limited to 1–10');

-- ---------------------------------------------------------------- reviews (verified purchase per seller order)
SELECT nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'SKU-2', '1', 'shop-b', 'SKU-P2', '1') AS o \gset
SELECT nova_test.act('owner.a@test.example.com'); SELECT nova_sim.fulfil(nova_test.so(:o, 'shop-a'), now(), 'SHIPPING');
SELECT nova_test.act(NULL);                         SELECT nova_sim.deliver(nova_test.so(:o, 'shop-a'), now() + interval '2 days');
SELECT id AS item_a FROM nova.order_items WHERE seller_order_id = nova_test.so(:o, 'shop-a') \gset
SELECT id AS item_b FROM nova.order_items WHERE seller_order_id = nova_test.so(:o, 'shop-b') \gset
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.b@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE id = %s$$, :item_a),
    'product_reviews_verified_purchase', 'TC-REV-001: only the buyer can review (verified purchase)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE id = %s$$, :item_b),
    'product_reviews_verified_purchase', 'TC-REV-002: a line of a seller order not yet delivered cannot be reviewed (shop-b still pending)');
SELECT nova_test.throws_constraint(ARRAY[
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 5 FROM nova.order_items WHERE id = %s$$, :item_a),
    format($$INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating)
             SELECT id, nova_test.uid('cust.a@test.example.com'), product_id, variant_id, 4 FROM nova.order_items WHERE id = %s$$, :item_a)],
    'product_reviews_order_item_uk', 'TC-REV-003: one review per purchased line (no duplicates)');

-- ---------------------------------------------------------------- audit log
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.audit_logs (action, entity_type, changes) VALUES ('user.change_password', 'user', '{"password_hash":"$2a$10$x"}')$$,
    'audit_logs_no_secrets_ck', 'TC-AUD-001: secrets are refused in the audit log');
INSERT INTO nova.audit_logs (action, entity_type, entity_id, store_id, changes)
VALUES ('listing_variant.update_price', 'listing_variant', 1, nova_test.store('shop-b'), '{"price_vnd":{"old":95000,"new":90000}}');
SELECT nova_test.throws_constraint($$UPDATE nova.audit_logs SET action = 'x.y'$$,
    'audit_logs_append_only', 'TC-AUD-002: audit entries (incl. store-scoped ones) cannot be edited or deleted');

SELECT * FROM finish();
ROLLBACK;
