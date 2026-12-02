-- =============================================================================
-- Minimal, committed test fixture (nova_test only). Independent of demo seeds.
-- Each test file then works inside BEGIN ... ROLLBACK and leaves it untouched;
-- only 99_concurrency.sql commits (through dblink) and uses its own SKUs.
-- =============================================================================
\set ON_ERROR_STOP on
\set hash '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e'

DO $$ BEGIN
    IF current_database() <> 'nova_test' THEN RAISE EXCEPTION 'fixture is for nova_test only'; END IF;
END $$;

INSERT INTO nova.users (email, phone, password_hash, full_name, status) VALUES
    ('cust.a@test.example.com', '0911111111', :'hash', 'Khách A', 'ACTIVE'),
    ('cust.b@test.example.com', '0922222222', :'hash', 'Khách B', 'ACTIVE'),
    ('cust.c@test.example.com', '0933333333', :'hash', 'Khách C', 'ACTIVE'),
    ('staff@test.example.com',  '0944444444', :'hash', 'Nhân viên', 'ACTIVE');
INSERT INTO nova.user_roles (user_id, role_id)
SELECT u.id, r.id FROM nova.users u JOIN nova.roles r
  ON r.code = CASE WHEN u.email LIKE 'staff%' THEN 'STAFF' ELSE 'CUSTOMER' END;
INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
SELECT id, full_name, phone, 'Thành phố Hồ Chí Minh', 'Phường Sài Gòn', '1 Đường Test', true FROM nova.users;

INSERT INTO nova.categories (name, slug) VALUES ('Danh mục test', 'danh-muc-test');
INSERT INTO nova.brands (name, slug) VALUES ('Brand Test', 'brand-test'), ('Device Brand', 'device-brand');
INSERT INTO nova.warranty_policies (code, name, provider, duration_months, terms)
VALUES ('TEST-12M', 'Bảo hành test 12 tháng', 'NOVA', 12, 'Điều khoản test phiên bản 1');

INSERT INTO nova.products (category_id, brand_id, warranty_policy_id, name, slug, status, published_at)
SELECT c.id, b.id, w.id, 'Sản phẩm test', 'san-pham-test', 'ACTIVE', now()
FROM nova.categories c, nova.brands b, nova.warranty_policies w
WHERE c.slug = 'danh-muc-test' AND b.slug = 'brand-test' AND w.code = 'TEST-12M';

INSERT INTO nova.product_variants (product_id, sku, variant_name, price, cost_price)
SELECT p.id, x.sku, x.name, x.price, x.cost
FROM nova.products p, (VALUES
    ('TST-KB-01',   'Bàn phím test',      500000, 300000),
    ('TST-KB-02',   'Chuột test',         200000, 100000),
    ('TST-LAST-01', 'Hàng còn 1 cái',     100000,  60000),
    ('TST-MANY-01', 'Hàng tồn nhiều',     250000, 150000),
    -- reserved for 99_concurrency.sql (committed changes)
    ('CON-LAST-01', 'Concurrency last unit', 100000, 60000),
    ('CON-STOCK-A', 'Concurrency stock A',   150000, 90000),
    ('CON-STOCK-B', 'Concurrency stock B',   150000, 90000)
) AS x(sku, name, price, cost)
WHERE p.slug = 'san-pham-test';

INSERT INTO nova.warehouses (code, name, province, ward, address_line)
VALUES ('HCM-01', 'Kho test', 'Thành phố Hồ Chí Minh', 'Phường Thủ Đức', '1 Kho Test');

INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name) SELECT id, 'NCC test' FROM nova.warehouses;
INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, quantity, unit_cost)
SELECT (SELECT max(id) FROM nova.purchase_receipts), v.id,
       CASE v.sku WHEN 'TST-LAST-01' THEN 1 WHEN 'CON-LAST-01' THEN 1 WHEN 'TST-MANY-01' THEN 100
                  WHEN 'CON-STOCK-A' THEN 50 WHEN 'CON-STOCK-B' THEN 50 ELSE 10 END,
       v.cost_price
FROM nova.product_variants v ORDER BY v.id;
UPDATE nova.purchase_receipts SET status = 'POSTED';

INSERT INTO nova.vouchers (code, name, target, discount_type, discount_value, max_discount_amount, min_order_amount,
                           starts_at, ends_at, usage_limit_total, usage_limit_per_user, status) VALUES
    ('TPCT10',  'Test 10%',          'MERCHANDISE', 'PERCENTAGE',   10, 30000, 100000, now() - interval '1 day', now() + interval '30 days', NULL, 5, 'ACTIVE'),
    ('TFIX20',  'Test 20K/1 lần/KH', 'MERCHANDISE', 'FIXED_AMOUNT', 20000, NULL, 100000, now() - interval '1 day', now() + interval '30 days', NULL, 1, 'ACTIVE'),
    ('TSHIP',   'Test freeship',     'SHIPPING',    'FIXED_AMOUNT', 15000, NULL, 0,      now() - interval '1 day', now() + interval '30 days', NULL, 5, 'ACTIVE'),
    ('TPAUSE',  'Test paused',       'MERCHANDISE', 'FIXED_AMOUNT', 10000, NULL, 0,      now() - interval '1 day', now() + interval '30 days', NULL, 5, 'PAUSED'),
    ('TONE1',   'Test 1 slot',       'MERCHANDISE', 'FIXED_AMOUNT', 10000, NULL, 0,      now() - interval '1 day', now() + interval '30 days', 1,    5, 'ACTIVE'),
    ('CONONE1', 'Concurrency 1 slot','MERCHANDISE', 'FIXED_AMOUNT', 10000, NULL, 0,      now() - interval '1 day', now() + interval '30 days', 1,    5, 'ACTIVE');

INSERT INTO nova.shipping_providers (code, name) VALUES ('GHN', 'GHN test'), ('NOVA_SELF', 'Tự giao');

INSERT INTO nova.device_models (brand_id, device_type_id, name)
SELECT b.id, t.id, x.name FROM nova.brands b, nova.device_types t, (VALUES ('Laptop Test 14'), ('Laptop Test 16')) AS x(name)
WHERE b.slug = 'device-brand' AND t.code = 'LAPTOP';
INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note, verified_by, verified_at)
SELECT v.id, d.id, x.status, x.cond, 'STAFF_TEST', 'Test nội bộ', (SELECT id FROM nova.users WHERE email = 'staff@test.example.com'), now()
FROM (VALUES ('TST-KB-01', 'Laptop Test 14', 'VERIFIED_COMPATIBLE', NULL),
             ('TST-KB-02', 'Laptop Test 14', 'CONDITIONAL_COMPATIBLE', 'Cần đầu chuyển'),
             ('TST-MANY-01', 'Laptop Test 14', 'NOT_COMPATIBLE', 'Sai chuẩn cổng')) AS x(sku, dev, status, cond)
JOIN nova.product_variants v ON v.sku = x.sku JOIN nova.device_models d ON d.name = x.dev;
