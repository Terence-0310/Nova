-- =============================================================================
-- OPTIONAL v3 performance dataset — ONLY for database nova_perf (never dev/test/prod).
-- Bulk-loaded with session_replication_role = replica (skips triggers/FK checks) for
-- speed; this script builds the derived data itself (allocations, commission, ledger).
-- Size: 60 stores, 5.000 products, 20.000 master variants, ~60.000 listing variants,
--       50.000 customers, 200.000 parent orders, ~400.000 seller orders, ~500.000 lines.
-- Synthetic, not business data.
-- =============================================================================
\set ON_ERROR_STOP on
DO $$ BEGIN
    IF current_database() <> 'nova_perf' THEN RAISE EXCEPTION 'perf dataset is only for nova_perf'; END IF;
END $$;
SET session_replication_role = replica;

INSERT INTO nova.categories (name, slug) SELECT 'Danh mục ' || g, 'danh-muc-' || g FROM generate_series(1, 30) g;
INSERT INTO nova.brands (name, slug) SELECT 'Thương hiệu ' || g, 'thuong-hieu-' || g FROM generate_series(1, 40) g;
INSERT INTO nova.products (category_id, brand_id, name, slug, status, published_at, created_at)
SELECT 1 + g % 30, 1 + g % 40,
       (ARRAY['Bàn phím', 'Chuột', 'Cáp', 'Sạc', 'Hub', 'Giá đỡ', 'Lót chuột', 'Túi', 'Tai nghe', 'Đèn'])[1 + g % 10] || ' ' ||
       (ARRAY['không dây', 'USB-C', 'cơ', 'mini', 'pastel', 'Pro', 'nhôm', 'gaming', 'gấp gọn', 'Bluetooth'])[1 + (g / 10) % 10] || ' ' || g,
       'san-pham-' || g, 'ACTIVE', now() - (g % 365) * interval '1 day', now() - interval '400 days'
FROM generate_series(1, 5000) g;
INSERT INTO nova.product_variants (product_id, sku, variant_name)
SELECT p, 'PV-' || p || '-' || k, 'Biến thể ' || k FROM generate_series(1, 5000) p, generate_series(1, 4) k;
INSERT INTO nova.product_images (product_id, url, alt_text, is_primary) SELECT id, '/media/perf/' || id || '.webp', name, true FROM nova.products;
INSERT INTO nova.device_models (brand_id, device_type_id, name) SELECT 1 + g % 40, 1 + g % 5, 'Thiết bị ' || g FROM generate_series(1, 300) g;

INSERT INTO nova.users (email, password_hash, full_name, status, created_at)
SELECT CASE WHEN g = 0 THEN 'perf.admin@example.com' ELSE 'khach' || g || '@example.com' END,
       '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e', 'Người dùng ' || g, 'ACTIVE', now() - interval '400 days'
FROM generate_series(0, 50000) g;
INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
SELECT id, full_name, '0900000000', 'Thành phố Hồ Chí Minh', 'Phường Sài Gòn', 'Địa chỉ', true FROM nova.users;
INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note, verified_by, verified_at)
SELECT DISTINCT ON (v, d) v, d, (ARRAY['VERIFIED_COMPATIBLE', 'CONDITIONAL_COMPATIBLE', 'NOT_COMPATIBLE'])[1 + (v + d) % 3],
       CASE WHEN (v + d) % 3 = 0 THEN NULL ELSE 'Điều kiện' END, 'STAFF_TEST', 'perf', 1, now()
FROM (SELECT (1 + (g * 7919) % 20000)::int AS v, (1 + (g * 104729) % 300)::int AS d FROM generate_series(1::bigint, 62000) g) x;

-- 60 approved sellers/stores (each owned by a customer account), 1 warehouse each.
INSERT INTO nova.sellers (owner_user_id, legal_name, business_type, contact_email, status, approved_at, created_at)
SELECT 1 + g, 'Nhà bán ' || g, 'INDIVIDUAL', 'shop' || g || '@example.com', 'APPROVED', now() - interval '390 days', now() - interval '390 days'
FROM generate_series(1, 60) g;
INSERT INTO nova.stores (seller_id, name, slug, status, approved_at, created_at)
SELECT id, 'Shop ' || id, 'shop-' || id, 'ACTIVE', now() - interval '389 days', now() - interval '389 days' FROM nova.sellers;
INSERT INTO nova.warehouses (store_id, code, name, province, ward, address_line) SELECT id, 'WH-1', 'Kho', 'HCM', 'P', 'x' FROM nova.stores;
INSERT INTO nova.commission_rules (rule_code, scope, rate_bps, effective_from, status)
VALUES ('PERF-DEFAULT', 'PLATFORM_DEFAULT', 600, now() - interval '2 years', 'ACTIVE');

-- Each product listed by 3 stores (store = 1 + (p + k*17) % 60), approved; every master variant offered.
INSERT INTO nova.product_listings (store_id, product_id, moderation_status, listing_status, submitted_at, approved_at, created_at)
SELECT DISTINCT 1 + (p + k * 17) % 60, p, 'APPROVED', 'ACTIVE', now() - interval '380 days', now() - interval '380 days', now() - interval '380 days'
FROM generate_series(1, 5000) p, generate_series(0, 2) k;
INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd, status)
SELECT l.store_id, l.id, l.product_id, v.id, 'SKU-' || v.id, (50 + (v.id * 7 + l.store_id * 13) % 950) * 1000, 'ACTIVE'
FROM nova.product_listings l JOIN nova.product_variants v ON v.product_id = l.product_id;
INSERT INTO nova.inventories (store_id, warehouse_id, listing_variant_id, on_hand, reserved)
SELECT lv.store_id, w.id, lv.id, 500 + lv.id % 300, 0 FROM nova.listing_variants lv JOIN nova.warehouses w ON w.store_id = lv.store_id;

-- Orders: 1–4 lines each from 1–2 stores.
CREATE TEMP TABLE perf_lines AS
SELECT o.g AS order_id, (SELECT id FROM nova.listing_variants WHERE id = 1 + ((o.g * 31 + k * 7919) % (SELECT max(id) FROM nova.listing_variants))) AS lv,
       1 + (o.g + k) % 2 AS qty
FROM generate_series(1, 200000) o(g) CROSS JOIN LATERAL generate_series(1, 1 + (o.g * 13) % 4) k;
CREATE TEMP TABLE perf_l AS
SELECT DISTINCT ON (l.order_id, l.lv) l.order_id, l.lv, l.qty, lv.store_id, lv.price_vnd, lv.product_id, lv.product_variant_id, lv.seller_sku
FROM perf_lines l JOIN nova.listing_variants lv ON lv.id = l.lv;
CREATE TEMP TABLE perf_so AS
SELECT row_number() OVER (ORDER BY order_id, store_id) AS id, order_id, store_id, sum(price_vnd * qty) AS sub,
       chr(64 + row_number() OVER (PARTITION BY order_id ORDER BY store_id)::int) AS letter
FROM perf_l GROUP BY order_id, store_id;
CREATE TEMP TABLE perf_o AS
SELECT order_id, sum(sub) AS sub, count(*) AS stores,
       now() - interval '2 days' - ((200000 - order_id) * interval '155 seconds') AS placed,
       CASE WHEN order_id % 100 < 75 THEN 'COMPLETED' WHEN order_id % 100 < 80 THEN 'DELIVERED' WHEN order_id % 100 < 84 THEN 'SHIPPING'
            WHEN order_id % 100 < 88 THEN 'CONFIRMED' WHEN order_id % 100 < 92 THEN 'PENDING_CONFIRMATION' ELSE 'CANCELLED' END AS status
FROM perf_so GROUP BY order_id;

INSERT INTO nova.orders (id, order_code, user_id, status, payment_status, payment_method, subtotal_amount, merchandise_discount_amount,
                         shipping_fee_amount, shipping_discount_amount, total_amount, checkout_idempotency_key, checkout_request_hash,
                         placed_at, status_changed_at, cancelled_at, cancel_reason_code, created_at)
OVERRIDING SYSTEM VALUE
SELECT order_id, 'ORD-P-' || lpad(order_id::text, 7, '0'), 61 + order_id % 49000, status,
       CASE WHEN status IN ('COMPLETED', 'DELIVERED') THEN 'PAID' WHEN status = 'CANCELLED' THEN 'UNPAID' ELSE 'PENDING' END,
       'COD', sub, 0, 20000 * stores, 0, sub + 20000 * stores, gen_random_uuid(), sha256(order_id::text::bytea), placed, placed,
       CASE WHEN status = 'CANCELLED' THEN placed + interval '2 hours' END, CASE WHEN status = 'CANCELLED' THEN 'CUSTOMER_REQUEST' END, placed
FROM perf_o;
INSERT INTO nova.order_address_snapshots (order_id, recipient_name, recipient_phone, province, ward, address_line)
SELECT order_id, 'Khách', '0900000000', 'HCM', 'P', 'x' FROM perf_o;
INSERT INTO nova.seller_orders (id, seller_order_code, order_id, store_id, store_name, status, subtotal_amount, shipping_fee_amount, total_amount,
                                placed_at, status_changed_at, delivered_at, cancelled_at, cancel_reason_code, created_at)
OVERRIDING SYSTEM VALUE
SELECT so.id, 'ORD-P-' || lpad(so.order_id::text, 7, '0') || '-' || so.letter, so.order_id, so.store_id, 'Shop ' || so.store_id, o.status,
       so.sub, 20000, so.sub + 20000, o.placed, o.placed,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN o.placed + interval '2 days' END,
       CASE WHEN o.status = 'CANCELLED' THEN o.placed + interval '2 hours' END, CASE WHEN o.status = 'CANCELLED' THEN 'CUSTOMER_REQUEST' END, o.placed
FROM perf_so so JOIN perf_o o USING (order_id);
INSERT INTO nova.order_items (order_id, seller_order_id, store_id, listing_variant_id, variant_id, product_id, sku, seller_sku, store_name,
                              product_name, variant_name, unit_price, quantity, line_subtotal, line_total, created_at)
SELECT l.order_id, so.id, l.store_id, l.lv, l.product_variant_id, l.product_id, 'PV', l.seller_sku, 'Shop', 'Sản phẩm', 'Biến thể',
       l.price_vnd, l.qty, l.price_vnd * l.qty, l.price_vnd * l.qty, now()
FROM perf_l l JOIN perf_so so ON so.order_id = l.order_id AND so.store_id = l.store_id;
INSERT INTO nova.payments (id, order_id, method, amount, status, idempotency_key, initiated_at, succeeded_at)
OVERRIDING SYSTEM VALUE
SELECT o.order_id, o.order_id, 'COD', o.sub + 20000 * o.stores,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN 'SUCCEEDED' WHEN o.status = 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END,
       gen_random_uuid(), o.placed, CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN o.placed + interval '2 days' END
FROM perf_o o;
INSERT INTO nova.payment_allocations (payment_id, order_id, seller_order_id, store_id, amount, status, collected_at)
SELECT so.order_id, so.order_id, so.id, so.store_id, so.sub + 20000,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN 'COLLECTED' WHEN o.status = 'CANCELLED' THEN 'VOIDED' ELSE 'PENDING' END,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN o.placed + interval '2 days' END
FROM perf_so so JOIN perf_o o USING (order_id);
INSERT INTO nova.commission_records (seller_order_id, store_id, rule_id, rate_bps_snapshot, base_amount, fee_amount, status, recognized_at, created_at)
SELECT so.id, so.store_id, 1, 600, so.sub, so.sub * 600 / 10000,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN 'RECOGNIZED' WHEN o.status = 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END,
       CASE WHEN o.status IN ('COMPLETED', 'DELIVERED') THEN o.placed + interval '2 days' END, o.placed
FROM perf_so so JOIN perf_o o USING (order_id);
INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key, commission_record_id, description, occurred_at, available_at)
SELECT so.store_id, so.id, 'SALE_CREDIT', so.sub + 20000, 'SO:' || so.id || ':SALE', NULL, 'Sale', o.placed + interval '2 days', o.placed + interval '9 days'
FROM perf_so so JOIN perf_o o USING (order_id) WHERE o.status IN ('COMPLETED', 'DELIVERED')
UNION ALL
SELECT so.store_id, so.id, 'COMMISSION_DEBIT', -(so.sub * 600 / 10000), 'SO:' || so.id || ':COMMISSION', c.id, 'Commission', o.placed + interval '2 days', o.placed + interval '9 days'
FROM perf_so so JOIN perf_o o USING (order_id) JOIN nova.commission_records c ON c.seller_order_id = so.id WHERE o.status IN ('COMPLETED', 'DELIVERED');

-- Monthly settlements for ledger entries older than 40 days (paid).
INSERT INTO nova.settlements (store_id, period_start, period_end, status, total_amount, approved_amount, paid_amount, approved_at, paid_at)
SELECT e.store_id, date_trunc('month', e.available_at)::date, (date_trunc('month', e.available_at) + interval '1 month - 1 day')::date,
       'PAID', sum(e.signed_amount), sum(e.signed_amount), sum(e.signed_amount), now(), now()
FROM nova.seller_ledger_entries e WHERE e.available_at < now() - interval '40 days'
GROUP BY e.store_id, date_trunc('month', e.available_at);
INSERT INTO nova.settlement_items (settlement_id, store_id, ledger_entry_id, amount)
SELECT st.id, e.store_id, e.id, e.signed_amount
FROM nova.seller_ledger_entries e JOIN nova.settlements st ON st.store_id = e.store_id AND e.available_at::date BETWEEN st.period_start AND st.period_end;
INSERT INTO nova.payouts (settlement_id, store_id, amount, status, idempotency_key, external_ref, processed_at)
SELECT id, store_id, approved_amount, 'SUCCEEDED', gen_random_uuid(), 'SIM-P-' || id, now() FROM nova.settlements WHERE approved_amount > 0;

SELECT setval(pg_get_serial_sequence('nova.orders', 'id'), (SELECT max(id) FROM nova.orders));
SELECT setval(pg_get_serial_sequence('nova.seller_orders', 'id'), (SELECT max(id) FROM nova.seller_orders));
SELECT setval(pg_get_serial_sequence('nova.payments', 'id'), (SELECT max(id) FROM nova.payments));
SET session_replication_role = origin;
ANALYZE;
