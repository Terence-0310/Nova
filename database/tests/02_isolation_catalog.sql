-- BR-01 store isolation, BR-02 catalog integrity, listing moderation, onboarding.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(31);

-- ---------------------------------------------------------------- BR-01 authorization function truth table
SELECT is(ARRAY[
    nova.store_member_can(nova_test.uid('owner.a@test.example.com'), nova_test.store('shop-a'), 'FINANCE'),
    nova.store_member_can(nova_test.uid('owner.a@test.example.com'), nova_test.store('shop-b'), 'VIEW'),
    nova.store_member_can(nova_test.uid('staff.a.orders@test.example.com'), nova_test.store('shop-a'), 'ORDERS'),
    nova.store_member_can(nova_test.uid('staff.a.orders@test.example.com'), nova_test.store('shop-a'), 'FINANCE'),
    nova.store_member_can(nova_test.uid('staff.a.orders@test.example.com'), nova_test.store('shop-a'), 'LISTINGS'),
    nova.store_member_can(nova_test.uid('admin@test.example.com'), nova_test.store('shop-b'), 'FINANCE'),
    nova.store_member_can(nova_test.uid('cust.a@test.example.com'), nova_test.store('shop-a'), 'VIEW')],
    ARRAY[true, false, true, false, false, true, false],
    'TC-ISO-001: store permissions: owner A full on A, nothing on B; staff only granted flags; platform all; customer none');
SELECT nova_test.throws_as('owner.a@test.example.com',
    format($$UPDATE nova.listing_variants SET price_vnd = 1 WHERE id = %s$$, nova_test.lv('shop-b', 'SKU-1')),
    'store_access_denied', 'TC-ISO-002: owner of shop A cannot change a price of shop B');
SELECT nova_test.throws_as('owner.a@test.example.com',
    format($$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
             SELECT 0, 0, id, 'ADJUSTMENT_IN', 5, 0, 'x', 'ADJ-ISO' FROM nova.inventories WHERE listing_variant_id = %s$$, nova_test.lv('shop-b', 'SKU-1')),
    'store_access_denied', 'TC-ISO-003: owner of shop A cannot adjust the stock of shop B');
SELECT nova_test.throws_as('staff.a.orders@test.example.com',
    format($$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
             SELECT 0, 0, id, 'ADJUSTMENT_IN', 5, 0, 'x', 'ADJ-ISO2' FROM nova.inventories WHERE listing_variant_id = %s$$, nova_test.lv('shop-a', 'SKU-1')),
    'store_access_denied', 'TC-ISO-004: an order-only staff member cannot adjust inventory of their own store');
SELECT nova_test.lives_as('staff.a.inventory@test.example.com',
    format($$INSERT INTO nova.inventory_movements (warehouse_id, variant_id, inventory_id, movement_type, quantity_delta, on_hand_after, reason, operation_key)
             SELECT 0, 0, id, 'ADJUSTMENT_IN', 1, 0, 'Kiểm kê', 'ADJ-OK' FROM nova.inventories WHERE listing_variant_id = %s$$, nova_test.lv('shop-a', 'SKU-1')),
    'TC-ISO-005: inventory staff of shop A can adjust shop A stock');
SELECT nova_test.throws_as('staff.a.orders@test.example.com',
    format($$SELECT * FROM nova.store_finance_summary(%s)$$, nova_test.store('shop-a')),
    'store_access_denied', 'TC-ISO-006: staff without finance right cannot read store finance (DB-enforced function)');
SELECT nova_test.throws_as('owner.a@test.example.com',
    format($$SELECT * FROM nova.store_finance_summary(%s)$$, nova_test.store('shop-b')),
    'store_access_denied', 'TC-ISO-007: owner of shop A cannot read finance of shop B');
SELECT nova_test.lives_as('owner.a@test.example.com',
    format($$SELECT * FROM nova.store_finance_summary(%s)$$, nova_test.store('shop-a')), 'TC-ISO-008: owner reads own store finance');
SELECT nova_test.throws_as('owner.a@test.example.com',
    format($$INSERT INTO nova.store_members (store_id, user_id, role, status) VALUES (%s, %s, 'STAFF', 'ACTIVE')$$,
           nova_test.store('shop-b'), nova_test.uid('cust.c@test.example.com')),
    'store_access_denied', 'TC-ISO-009: owner of A cannot add members to store B');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.store_members (store_id, user_id, role, status) VALUES (%s, %s, 'STAFF', 'ACTIVE')$$,
           nova_test.store('shop-a'), nova_test.uid('staff.a.orders@test.example.com')),
    'store_members_store_user_uk', 'TC-ISO-010: one membership row per (store, user)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.store_members (store_id, user_id, role, status, can_view_finance) VALUES (%s, %s, 'OWNER', 'ACTIVE', false)$$,
           nova_test.store('shop-a'), nova_test.uid('cust.c@test.example.com')),
    'store_members_owner_all_rights_ck', 'TC-ISO-011: an OWNER row must carry all rights');

-- ---------------------------------------------------------------- onboarding
SELECT nova_test.throws_as('owner.c@test.example.com',
    $$UPDATE nova.sellers SET status = 'APPROVED' WHERE legal_name = 'Seller C'$$,
    'platform_role_required', 'TC-ONB-001: a seller cannot approve itself');
SELECT nova_test.throws_as('admin@test.example.com',
    $$UPDATE nova.sellers SET status = 'APPROVED' WHERE legal_name = 'Seller C'$$,
    'sellers_verification_required', 'TC-ONB-002: a seller cannot be approved without an approved verification');
SELECT nova_test.throws_as('admin@test.example.com',
    $$UPDATE nova.stores SET status = 'ACTIVE' WHERE slug = 'shop-c'$$,
    'stores_seller_approved', 'TC-ONB-003: a store cannot be activated while its seller is not approved');
SELECT nova_test.throws_constraint(
    $$UPDATE nova.seller_verifications SET document_reference = 'vault://other' WHERE status = 'APPROVED'$$,
    'seller_verifications_immutable', 'TC-ONB-004: a decided verification is immutable');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.seller_verifications (seller_id, document_type, document_reference)
      SELECT id, 'NATIONAL_ID', 'C:\scan\cccd.jpg' FROM nova.sellers WHERE legal_name = 'Seller C'$$,
    'seller_verifications_reference_ck', 'TC-ONB-005: only opaque vault references are stored, never document files/paths');

-- ---------------------------------------------------------------- BR-02 catalog integrity
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd)
      SELECT l.store_id, l.id, l.product_id, (SELECT id FROM nova.product_variants WHERE sku = 'P2-V1'), 'WRONG', 1000
      FROM nova.product_listings l JOIN nova.products p ON p.id = l.product_id WHERE p.slug = 'p1' AND l.store_id = nova_test.store('shop-a')$$,
    'listing_variants_product_variant_fk', 'TC-CAT-001: a listing variant cannot point at a master variant of another product');
INSERT INTO nova.product_variants (product_id, sku, variant_name) SELECT id, 'P1-V3', 'P1 xanh' FROM nova.products WHERE slug = 'p1';
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd)
      SELECT nova_test.store('shop-b'), l.id, l.product_id, pv.id, 'CROSS', 1000
      FROM nova.product_listings l JOIN nova.product_variants pv ON pv.product_id = l.product_id
      WHERE l.store_id = nova_test.store('shop-a') AND pv.sku = 'P1-V3'$$,
    'listing_variants_listing_fk', 'TC-CAT-002: a listing variant cannot attach to another store''s listing');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd)
      SELECT l.store_id, l.id, l.product_id, pv.id, 'SKU-1', 1000
      FROM nova.product_listings l JOIN nova.product_variants pv ON pv.product_id = l.product_id
      WHERE l.store_id = nova_test.store('shop-b') AND pv.sku = 'P1-V2'$$,
    'listing_variants_store_sku_uk', 'TC-CAT-003: the same seller SKU cannot be used twice in one store');
SELECT is((SELECT count(DISTINCT store_id)::int FROM nova.listing_variants WHERE seller_sku = 'SKU-1'), 2,
          'TC-CAT-004: two stores may use the same seller SKU (shop-a and shop-b both have SKU-1)');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd)
      SELECT l.store_id, l.id, l.product_id, pv.id, 'SKU-1-BIS', 1000
      FROM nova.product_listings l JOIN nova.product_variants pv ON pv.product_id = l.product_id
      WHERE l.store_id = nova_test.store('shop-a') AND pv.sku = 'P1-V1'$$,
    'listing_variants_listing_variant_uk', 'TC-CAT-005: one listing variant per (listing, master variant)');
SELECT nova_test.throws_constraint(
    format($$INSERT INTO nova.inventories (store_id, warehouse_id, listing_variant_id)
             SELECT %s, id, %s FROM nova.warehouses WHERE store_id = %s$$,
           nova_test.store('shop-a'), nova_test.lv('shop-b', 'SKU-1'), nova_test.store('shop-a')),
    'inventories_listing_variant_fk', 'TC-CAT-006: a store inventory cannot hold another store''s SKU');
SELECT nova_test.throws_constraint(
    $$INSERT INTO nova.product_listings (store_id, product_id) SELECT nova_test.store('shop-a'), id FROM nova.products WHERE slug = 'p1'$$,
    'product_listings_store_product_uk', 'TC-CAT-007: one listing per (store, product) in the MVP');
SELECT is((SELECT array_agg(DISTINCT store_id ORDER BY store_id) FROM nova.v_public_listing_variants WHERE product_variant_id =
           (SELECT id FROM nova.product_variants WHERE sku = 'P1-V1')),
          ARRAY[nova_test.store('shop-a'), nova_test.store('shop-b')], 'TC-CAT-008: one master variant offered by several stores at different prices');
SELECT is((SELECT count(*)::int FROM nova.v_public_listing_variants WHERE seller_sku = 'SKU-DRAFT'), 0,
          'TC-MOD-001: a listing pending review is not in the public catalog');
SELECT nova_test.throws_as('owner.a@test.example.com',
    $$UPDATE nova.product_listings SET moderation_status = 'APPROVED' WHERE moderation_status = 'PENDING_REVIEW'$$,
    'platform_role_required', 'TC-MOD-002: a store cannot approve its own listing');
SELECT nova_test.throws_as('admin@test.example.com',
    $$UPDATE nova.product_listings SET moderation_status = 'REJECTED' WHERE moderation_status = 'PENDING_REVIEW'$$,
    'product_listings_reason_required', 'TC-MOD-003: rejecting a listing requires a reason');
SELECT nova_test.act('admin@test.example.com');
UPDATE nova.product_listings SET listing_status = 'SUSPENDED', moderation_note = 'Vi phạm mô tả'
 WHERE store_id = nova_test.store('shop-b') AND product_id = (SELECT id FROM nova.products WHERE slug = 'p1');
SELECT is((SELECT count(*)::int FROM nova.v_public_listing_variants WHERE listing_variant_id = nova_test.lv('shop-b', 'SKU-1')), 0,
          'TC-MOD-004: a suspended listing disappears from the public catalog');
SELECT is((SELECT action || ':' || reason || ':' || (actor_id = nova_test.uid('admin@test.example.com'))::text
           FROM nova.product_moderations WHERE store_id = nova_test.store('shop-b') ORDER BY id DESC LIMIT 1),
          'SUSPEND:Vi phạm mô tả:true', 'TC-MOD-005: moderation history records action, reason and reviewer');
SELECT nova_test.throws_constraint($$UPDATE nova.product_moderations SET reason = 'x'$$,
    'product_moderations_append_only', 'TC-MOD-006: moderation history cannot be edited');
SELECT is((SELECT count(*)::int FROM nova.listing_variants WHERE status = 'ACTIVE' AND price_vnd > 0), 9,
          'TC-CAT-009: fixture listing variants are active with a positive price');

SELECT * FROM finish();
ROLLBACK;
