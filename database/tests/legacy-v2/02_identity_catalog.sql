-- Identity, catalog and Nova Fit constraints.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(26);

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
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.account_tokens (user_id, purpose, token_hash, expires_at)
      VALUES (nova_test.uid('cust.a@test.example.com'), 'PASSWORD_RESET', sha256('otp'::bytea), now() + interval '30 days')$$,
    'account_tokens_expiry_ck', 'TC-IAM-009: one-time tokens expire within 7 days');

-- ---------------------------------------------------------------- catalog
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.product_variants (product_id, sku, variant_name, price, cost_price)
      SELECT id, 'TST-KB-01', 'dup', 1000, 1 FROM nova.products WHERE slug = 'san-pham-test'$$,
    'product_variants_sku_uk', 'TC-CAT-001: SKU is unique');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.product_variants (product_id, sku, variant_name, price, cost_price)
      SELECT id, 'tst-lower', 'x', 1000, 1 FROM nova.products WHERE slug = 'san-pham-test'$$,
    'product_variants_sku_format_ck', 'TC-CAT-002: SKU format upper-case with dashes');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.product_variants SET price = 0 WHERE sku = 'TST-KB-01'$$,
    'product_variants_price_ck', 'TC-CAT-003: selling price must be > 0');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.product_variants SET compare_at_price = 400000 WHERE sku = 'TST-KB-01'$$,
    'product_variants_compare_at_ck', 'TC-CAT-004: compare-at price must be higher than price');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.products SET specifications = '["USB-C"]' WHERE slug = 'san-pham-test'$$,
    'products_specifications_object_ck', 'TC-CAT-005: specifications must be a JSON object');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.categories (parent_id, name, slug) SELECT id, 'Con', 'con-test' FROM nova.categories WHERE slug = 'danh-muc-test'$$,
    $$UPDATE nova.categories SET parent_id = (SELECT id FROM nova.categories WHERE slug = 'con-test') WHERE slug = 'danh-muc-test'$$],
    'categories_no_cycle', 'TC-CAT-006: category hierarchy cannot contain a cycle');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.products (category_id, brand_id, name, slug) SELECT category_id, brand_id, 'P2', 'p2-test' FROM nova.products WHERE slug = 'san-pham-test'$$,
    $$INSERT INTO nova.product_images (product_id, variant_id, url, alt_text)
      SELECT p.id, nova_test.vid('TST-KB-01'), '/x.webp', 'x' FROM nova.products p WHERE p.slug = 'p2-test'$$],
    'product_images_variant_fk', 'TC-CAT-007: a variant image must belong to the same product (composite FK)');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.products (category_id, brand_id, name, slug, status) SELECT category_id, brand_id, 'P3', 'p3-test', 'ACTIVE' FROM nova.products WHERE slug = 'san-pham-test'$$,
    'products_published_ck', 'TC-CAT-008: an ACTIVE product must have published_at');

-- ---------------------------------------------------------------- Nova Fit
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, source_note, verified_by, verified_at)
      SELECT nova_test.vid('TST-LAST-01'), id, 'CONDITIONAL_COMPATIBLE', 'STAFF_TEST', 'test', nova_test.uid('staff@test.example.com'), now()
      FROM nova.device_models WHERE name = 'Laptop Test 14'$$,
    'variant_compatibilities_conditions_ck', 'TC-FIT-001: CONDITIONAL verdict requires written conditions');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, verified_by, verified_at)
      SELECT nova_test.vid('TST-LAST-01'), id, 'VERIFIED_COMPATIBLE', 'STAFF_TEST', nova_test.uid('staff@test.example.com'), now()
      FROM nova.device_models WHERE name = 'Laptop Test 14'$$,
    'variant_compatibilities_source_ck', 'TC-FIT-002: a verdict without source (url or note) is rejected');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, source_note, verified_by, verified_at)
      SELECT nova_test.vid('TST-KB-01'), id, 'VERIFIED_COMPATIBLE', 'STAFF_TEST', 'again', nova_test.uid('staff@test.example.com'), now()
      FROM nova.device_models WHERE name = 'Laptop Test 14'$$,
    'variant_compatibilities_pair_uk', 'TC-FIT-003: one verdict per (SKU, device model)');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, source_type, source_note, verified_by, verified_at, conditions)
      SELECT nova_test.vid('TST-LAST-01'), id, 'UNKNOWN', 'STAFF_TEST', 'x', nova_test.uid('staff@test.example.com'), now(), 'chưa rõ'
      FROM nova.device_models WHERE name = 'Laptop Test 14'$$,
    'variant_compatibilities_status_ck', 'TC-FIT-004: UNKNOWN is never stored (absence of row = unknown)');
SELECT results_eq(
    $$SELECT v.sku::text, coalesce(vc.status, 'UNKNOWN')::text
      FROM nova.product_variants v
      CROSS JOIN nova.device_models d
      LEFT JOIN nova.variant_compatibilities vc ON vc.variant_id = v.id AND vc.device_model_id = d.id
      WHERE d.name = 'Laptop Test 14' AND v.sku LIKE 'TST-%' ORDER BY v.sku$$,
    $$VALUES ('TST-KB-01', 'VERIFIED_COMPATIBLE'), ('TST-KB-02', 'CONDITIONAL_COMPATIBLE'),
             ('TST-LAST-01', 'UNKNOWN'), ('TST-MANY-01', 'NOT_COMPATIBLE')$$,
    'TC-FIT-005: compatibility lookup returns stored verdicts and UNKNOWN for missing data');
SELECT is((SELECT count(*)::int FROM nova.variant_compatibilities vc JOIN nova.device_models d ON d.id = vc.device_model_id
           WHERE d.name = 'Laptop Test 16'), 0,
          'TC-FIT-006: a device without verified data has no compatible product (never assumed)');

-- ---------------------------------------------------------------- cart
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.carts (user_id) VALUES (nova_test.uid('cust.a@test.example.com'))$$,
    $$INSERT INTO nova.cart_items (cart_id, variant_id, quantity) SELECT id, nova_test.vid('TST-KB-01'), 1 FROM nova.carts WHERE user_id = nova_test.uid('cust.a@test.example.com')$$,
    $$INSERT INTO nova.cart_items (cart_id, variant_id, quantity) SELECT id, nova_test.vid('TST-KB-01'), 2 FROM nova.carts WHERE user_id = nova_test.uid('cust.a@test.example.com')$$],
    'cart_items_cart_variant_uk', 'TC-CRT-001: one cart line per SKU (no duplicate rows)');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.carts (user_id) VALUES (nova_test.uid('cust.b@test.example.com'))$$,
    $$INSERT INTO nova.cart_items (cart_id, variant_id, quantity) SELECT id, nova_test.vid('TST-KB-01'), 0 FROM nova.carts WHERE user_id = nova_test.uid('cust.b@test.example.com')$$],
    'cart_items_quantity_ck', 'TC-CRT-002: cart quantity must be between 1 and 99');
SELECT nova_test.throws_constraint(ARRAY[
    $$INSERT INTO nova.carts (user_id) VALUES (nova_test.uid('cust.c@test.example.com'))$$,
    $$INSERT INTO nova.carts (user_id) VALUES (nova_test.uid('cust.c@test.example.com'))$$],
    'carts_user_uk', 'TC-CRT-003: one server-side cart per customer');

SELECT * FROM finish();
ROLLBACK;
