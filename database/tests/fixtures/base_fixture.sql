-- =============================================================================
-- v3 marketplace test fixture (nova_test only), built through the real onboarding,
-- moderation and receiving flows. Test files run in BEGIN … ROLLBACK on top of it;
-- only 99_concurrency.sql commits (through dblink) on its own CON-* SKUs.
--   shop-a (store A, seller A, 6%)        shop-b (store B, seller B, STORE rule 4%)
--   shop-c (seller C PENDING, store PENDING_REVIEW)
--   master P1 {P1-V1, P1-V2}, P2 {P2-V1}, PCON {CON-1, CON-2, CON-3}
--   shop-a: SKU-1 (P1-V1) 100k ×10, SKU-2 (P1-V2) 120k ×10, SKU-P2 (P2-V1) 300k ×100,
--           CON-LAST 1 unit, CON-A ×50, SKU-DRAFT (pending listing)
--   shop-b: SKU-1 (P1-V1) 95k ×10  ← same seller SKU, other store, other price
--           SKU-P2 (P2-V1) 500k ×100, CON-B ×50
-- =============================================================================
\set ON_ERROR_STOP on
\set hash '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e'

DO $$ BEGIN
    IF current_database() <> 'nova_test' THEN RAISE EXCEPTION 'fixture is for nova_test only'; END IF;
END $$;

INSERT INTO nova.users (email, phone, password_hash, full_name, status) VALUES
    ('cust.a@test.example.com',  '0911111111', :'hash', 'Khách A', 'ACTIVE'),
    ('cust.b@test.example.com',  '0922222222', :'hash', 'Khách B', 'ACTIVE'),
    ('cust.c@test.example.com',  '0933333333', :'hash', 'Khách C', 'ACTIVE'),
    ('admin@test.example.com',   '0944444444', :'hash', 'Admin',   'ACTIVE'),
    ('owner.a@test.example.com', '0955555551', :'hash', 'Chủ A',   'ACTIVE'),
    ('owner.b@test.example.com', '0955555552', :'hash', 'Chủ B',   'ACTIVE'),
    ('owner.c@test.example.com', '0955555553', :'hash', 'Chủ C',   'ACTIVE'),
    ('staff.a.orders@test.example.com', '0966666661', :'hash', 'NV đơn A', 'ACTIVE'),
    ('staff.a.inventory@test.example.com', '0966666662', :'hash', 'NV kho A', 'ACTIVE');
INSERT INTO nova.user_roles (user_id, role_id)
SELECT u.id, r.id FROM nova.users u JOIN nova.roles r
  ON r.code = CASE WHEN u.email LIKE 'admin%' THEN 'PLATFORM_ADMIN' ELSE 'CUSTOMER' END;
INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
SELECT id, full_name, phone, 'Thành phố Hồ Chí Minh', 'Phường Sài Gòn', '1 Đường Test', true FROM nova.users;

INSERT INTO nova.categories (name, slug) VALUES ('Danh mục test', 'danh-muc-test');
INSERT INTO nova.brands (name, slug) VALUES ('Brand Test', 'brand-test'), ('Device Brand', 'device-brand');
INSERT INTO nova.warranty_policies (code, name, provider, duration_months, terms)
VALUES ('TEST-12M', 'Bảo hành test 12 tháng', 'NOVA', 12, 'Điều khoản test phiên bản 1');
INSERT INTO nova.products (category_id, brand_id, warranty_policy_id, name, slug, status, published_at)
SELECT c.id, b.id, w.id, x.name, x.slug, 'ACTIVE', now()
FROM nova.categories c, nova.brands b, nova.warranty_policies w,
     (VALUES ('Sản phẩm P1', 'p1'), ('Sản phẩm P2', 'p2'), ('Sản phẩm concurrency', 'pcon')) AS x(name, slug)
WHERE c.slug = 'danh-muc-test' AND b.slug = 'brand-test' AND w.code = 'TEST-12M';
INSERT INTO nova.product_variants (product_id, sku, variant_name)
SELECT p.id, x.sku, x.name FROM nova.products p JOIN (VALUES
    ('p1', 'P1-V1', 'P1 đen'), ('p1', 'P1-V2', 'P1 trắng'), ('p2', 'P2-V1', 'P2 chuẩn'),
    ('pcon', 'CON-1', 'Con 1'), ('pcon', 'CON-2', 'Con 2'), ('pcon', 'CON-3', 'Con 3')) AS x(slug, sku, name) ON x.slug = p.slug;

INSERT INTO nova.shipping_providers (code, name) VALUES ('GHN', 'GHN test'), ('NOVA_SELF', 'Tự giao');
INSERT INTO nova.device_types (code, name) SELECT 'TESTDEV', 'Thiết bị test' WHERE NOT EXISTS (SELECT 1 FROM nova.device_types WHERE code = 'TESTDEV');
INSERT INTO nova.device_models (brand_id, device_type_id, name)
SELECT b.id, t.id, 'Laptop Test 14' FROM nova.brands b, nova.device_types t WHERE b.slug = 'device-brand' AND t.code = 'LAPTOP';

-- ---------------------------------------------------------------- onboarding
SELECT nova_test.act('owner.a@test.example.com');
INSERT INTO nova.sellers (owner_user_id, legal_name, business_type, contact_email) VALUES (nova_test.uid('owner.a@test.example.com'), 'Seller A', 'COMPANY', 'a@test.example.com');
SELECT nova_test.act('owner.b@test.example.com');
INSERT INTO nova.sellers (owner_user_id, legal_name, business_type, contact_email) VALUES (nova_test.uid('owner.b@test.example.com'), 'Seller B', 'INDIVIDUAL', 'b@test.example.com');
SELECT nova_test.act('owner.c@test.example.com');
INSERT INTO nova.sellers (owner_user_id, legal_name, business_type, contact_email) VALUES (nova_test.uid('owner.c@test.example.com'), 'Seller C', 'INDIVIDUAL', 'c@test.example.com');
INSERT INTO nova.seller_verifications (seller_id, document_type, document_reference)
SELECT id, 'NATIONAL_ID', 'demo://test/' || id FROM nova.sellers;

SELECT nova_test.act('admin@test.example.com');
UPDATE nova.seller_verifications v SET status = 'APPROVED' FROM nova.sellers s WHERE s.id = v.seller_id AND s.legal_name IN ('Seller A', 'Seller B');
UPDATE nova.sellers SET status = 'APPROVED' WHERE legal_name IN ('Seller A', 'Seller B');
INSERT INTO nova.stores (seller_id, name, slug)
SELECT id, replace(legal_name, 'Seller', 'Shop'), lower(replace(legal_name, 'Seller ', 'shop-')) FROM nova.sellers;
UPDATE nova.stores SET status = 'ACTIVE' WHERE slug IN ('shop-a', 'shop-b');
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_listings, can_manage_inventory, can_manage_orders,
                                can_view_finance, can_manage_members)
SELECT st.id, se.owner_user_id, 'OWNER', 'ACTIVE', true, true, true, true, true
FROM nova.stores st JOIN nova.sellers se ON se.id = st.seller_id;
SELECT nova_test.act('owner.a@test.example.com');
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_orders)
VALUES (nova_test.store('shop-a'), nova_test.uid('staff.a.orders@test.example.com'), 'STAFF', 'ACTIVE', true);
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_inventory)
VALUES (nova_test.store('shop-a'), nova_test.uid('staff.a.inventory@test.example.com'), 'STAFF', 'ACTIVE', true);

SELECT nova_test.act('admin@test.example.com');
INSERT INTO nova.commission_rules (rule_code, scope, store_id, rate_bps, effective_from, status) VALUES
    ('T-DEFAULT', 'PLATFORM_DEFAULT', NULL, 600, '2026-01-01', 'ACTIVE'),
    ('T-SHOP-B',  'STORE', (SELECT id FROM nova.stores WHERE slug = 'shop-b'), 400, '2026-01-01', 'ACTIVE');

-- ---------------------------------------------------------------- listings (store submits, Nova approves)
CREATE TEMP TABLE fx_offers (store text, product text, master text, sku text, price bigint, qty integer, approve boolean DEFAULT true) ON COMMIT DROP;
INSERT INTO fx_offers VALUES
    ('shop-a', 'p1', 'P1-V1', 'SKU-1', 100000, 10, true), ('shop-a', 'p1', 'P1-V2', 'SKU-2', 120000, 10, true),
    ('shop-a', 'p2', 'P2-V1', 'SKU-P2', 300000, 100, true),
    ('shop-a', 'pcon', 'CON-1', 'CON-LAST', 100000, 1, true), ('shop-a', 'pcon', 'CON-2', 'CON-A', 150000, 50, true),
    ('shop-b', 'p1', 'P1-V1', 'SKU-1', 95000, 10, true), ('shop-b', 'p2', 'P2-V1', 'SKU-P2', 500000, 100, true),
    ('shop-b', 'pcon', 'CON-3', 'CON-B', 150000, 50, true);
DO $$
DECLARE
    o record;
    v_listing bigint;
BEGIN
    FOR o IN SELECT DISTINCT store, product FROM fx_offers ORDER BY store, product LOOP
        PERFORM nova_test.act(CASE o.store WHEN 'shop-a' THEN 'owner.a@test.example.com' ELSE 'owner.b@test.example.com' END);
        INSERT INTO nova.product_listings (store_id, product_id)
        SELECT nova_test.store(o.store), id FROM nova.products WHERE slug = o.product RETURNING id INTO v_listing;
        INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd, cost_price_vnd)
        SELECT nova_test.store(o.store), v_listing, pv.product_id, pv.id, f.sku, f.price, f.price / 2
        FROM fx_offers f JOIN nova.product_variants pv ON pv.sku = f.master WHERE f.store = o.store AND f.product = o.product;
        UPDATE nova.product_listings SET moderation_status = 'PENDING_REVIEW' WHERE id = v_listing;
        PERFORM nova_test.act('admin@test.example.com');
        UPDATE nova.product_listings SET moderation_status = 'APPROVED' WHERE id = v_listing;
    END LOOP;
END $$;
-- a listing still waiting for review (not publicly sellable)
SELECT nova_test.act('owner.a@test.example.com');
INSERT INTO nova.products (category_id, brand_id, name, slug, status, published_at)
SELECT category_id, brand_id, 'Sản phẩm chờ duyệt', 'p-draft', 'ACTIVE', now() FROM nova.products WHERE slug = 'p1';
INSERT INTO nova.product_variants (product_id, sku, variant_name) SELECT id, 'PD-V1', 'Chờ duyệt' FROM nova.products WHERE slug = 'p-draft';
INSERT INTO nova.product_listings (store_id, product_id) SELECT nova_test.store('shop-a'), id FROM nova.products WHERE slug = 'p-draft';
INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd)
SELECT l.store_id, l.id, l.product_id, pv.id, 'SKU-DRAFT', 50000
FROM nova.product_listings l JOIN nova.product_variants pv ON pv.product_id = l.product_id
WHERE l.store_id = nova_test.store('shop-a') AND pv.sku = 'PD-V1';
UPDATE nova.product_listings SET moderation_status = 'PENDING_REVIEW'
 WHERE store_id = nova_test.store('shop-a') AND product_id = (SELECT id FROM nova.products WHERE slug = 'p-draft');

-- ---------------------------------------------------------------- warehouses + stock
INSERT INTO nova.warehouses (store_id, code, name, province, ward, address_line)
SELECT id, 'WH-1', 'Kho ' || name, 'Thành phố Hồ Chí Minh', 'Phường Thủ Đức', '1 Kho' FROM nova.stores WHERE slug IN ('shop-a', 'shop-b');
DO $$
DECLARE
    s text;
    v_receipt bigint;
BEGIN
    FOREACH s IN ARRAY ARRAY['shop-a', 'shop-b'] LOOP
        PERFORM nova_test.act(CASE s WHEN 'shop-a' THEN 'owner.a@test.example.com' ELSE 'owner.b@test.example.com' END);
        INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name)
        SELECT id, 'NCC test' FROM nova.warehouses WHERE store_id = nova_test.store(s) RETURNING id INTO v_receipt;
        INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, listing_variant_id, quantity, unit_cost)
        SELECT v_receipt, 0, nova_test.lv(s, f.sku), f.qty, f.price / 2 FROM fx_offers f WHERE f.store = s ORDER BY f.sku;
        UPDATE nova.purchase_receipts SET status = 'POSTED' WHERE id = v_receipt;
    END LOOP;
END $$;

SELECT nova_test.act('admin@test.example.com');
INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note, verified_by, verified_at)
SELECT pv.id, d.id, x.st, x.cond, 'STAFF_TEST', 'Test nội bộ', nova_test.uid('admin@test.example.com'), now()
FROM (VALUES ('P1-V1', 'VERIFIED_COMPATIBLE', NULL), ('P1-V2', 'CONDITIONAL_COMPATIBLE', 'Cần đầu chuyển')) AS x(sku, st, cond)
JOIN nova.product_variants pv ON pv.sku = x.sku CROSS JOIN nova.device_models d WHERE d.name = 'Laptop Test 14';
SELECT set_config('nova.actor_user_id', '', false);
