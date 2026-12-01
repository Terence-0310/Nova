-- =============================================================================
-- OPTIONAL performance dataset — ONLY for database nova_perf (never dev/test/prod).
-- Bulk-loaded with session_replication_role = replica (skips triggers and FK checks)
-- for speed, so this script itself builds consistent totals, balances and statuses.
-- Size: ~5k products, 20k SKUs, 300 devices, 60k verdicts, 50k customers,
--       200k orders, ~500k order lines (last 365 days). Synthetic, not business data.
-- =============================================================================
\set ON_ERROR_STOP on
DO $$ BEGIN
    IF current_database() <> 'nova_perf' THEN RAISE EXCEPTION 'perf dataset is only for nova_perf'; END IF;
END $$;
SET session_replication_role = replica;
SELECT setseed(0.31);

INSERT INTO nova.categories (name, slug) SELECT 'Danh mục ' || g, 'danh-muc-' || g FROM generate_series(1, 30) g;
INSERT INTO nova.brands (name, slug) SELECT 'Thương hiệu ' || g, 'thuong-hieu-' || g FROM generate_series(1, 40) g;
INSERT INTO nova.warranty_policies (code, name, provider, duration_months, terms) VALUES
    ('P-12M', 'BH 12 tháng', 'NOVA', 12, 'Điều khoản'), ('P-24M', 'BH 24 tháng', 'MANUFACTURER', 24, 'Điều khoản');

INSERT INTO nova.products (category_id, brand_id, warranty_policy_id, name, slug, status, published_at, created_at)
SELECT 1 + g % 30, 1 + g % 40, CASE WHEN g % 3 = 0 THEN NULL ELSE 1 + g % 2 END,
       (ARRAY['Bàn phím', 'Chuột', 'Cáp', 'Sạc', 'Hub', 'Giá đỡ', 'Lót chuột', 'Túi', 'Tai nghe', 'Đèn'])[1 + g % 10] || ' ' ||
       (ARRAY['không dây', 'USB-C', 'cơ', 'mini', 'pastel', 'Pro', 'nhôm', 'gaming', 'gấp gọn', 'Bluetooth'])[1 + (g / 10) % 10] || ' ' || g,
       'san-pham-' || g,
       CASE WHEN g % 50 = 0 THEN 'INACTIVE' ELSE 'ACTIVE' END,
       now() - (g % 365) * interval '1 day', now() - (g % 365 + 2) * interval '1 day'
FROM generate_series(1, 5000) g;

INSERT INTO nova.product_variants (product_id, sku, variant_name, price, cost_price, status)
SELECT p, 'PERF-' || p || '-' || k, 'Biến thể ' || k,
       (50 + (p * 7 + k * 13) % 950) * 1000, (30 + (p * 7 + k * 13) % 550) * 1000,
       CASE WHEN (p + k) % 40 = 0 THEN 'INACTIVE' ELSE 'ACTIVE' END
FROM generate_series(1, 5000) p, generate_series(1, 4) k;

INSERT INTO nova.product_images (product_id, url, alt_text, is_primary)
SELECT id, '/media/perf/' || id || '.webp', name, true FROM nova.products;

INSERT INTO nova.device_models (brand_id, device_type_id, name)
SELECT 1 + g % 40, 1 + g % 5, 'Thiết bị ' || g FROM generate_series(1, 300) g;

INSERT INTO nova.users (email, password_hash, full_name, status)
VALUES ('perf.staff@example.com', '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e', 'Staff', 'ACTIVE');
INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note, verified_by, verified_at)
SELECT DISTINCT ON (v, d) v, d,
       (ARRAY['VERIFIED_COMPATIBLE', 'CONDITIONAL_COMPATIBLE', 'NOT_COMPATIBLE'])[1 + (v + d) % 3],
       CASE WHEN (v + d) % 3 = 0 THEN NULL ELSE 'Điều kiện' END, 'STAFF_TEST', 'perf', 1, now()
FROM (SELECT (1 + (g * 7919) % 20000)::int AS v, (1 + (g * 104729) % 300)::int AS d FROM generate_series(1::bigint, 62000) g) x;

INSERT INTO nova.users (email, password_hash, full_name, status, created_at)
SELECT 'khach' || g || '@example.com', '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e',
       'Khách ' || g, 'ACTIVE', now() - interval '400 days'
FROM generate_series(1, 50000) g;
INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
SELECT id, full_name, '0900000000', 'Thành phố Hồ Chí Minh', 'Phường Sài Gòn', 'Địa chỉ', true FROM nova.users WHERE id > 1;

INSERT INTO nova.warehouses (code, name, province, ward, address_line) VALUES ('HCM-01', 'Kho', 'HCM', 'P', 'x');
INSERT INTO nova.inventory_balances (warehouse_id, variant_id, on_hand, reserved)
SELECT 1, id, 500 + id % 300, id % 5 FROM nova.product_variants;

-- Orders: id = g, user = 2..50001, 1–4 lines each.
CREATE TEMP TABLE perf_lines AS
SELECT o.g AS order_id, k AS line_no,
       1 + ((o.g * 31 + k * 7919) % 20000) AS variant_id,
       1 + (o.g + k) % 2 AS qty
FROM generate_series(1, 200000) o(g)
CROSS JOIN LATERAL generate_series(1, 1 + (o.g * 13) % 4) k;

INSERT INTO nova.orders (id, order_code, user_id, status, payment_status, payment_method, subtotal_amount,
                         merchandise_discount_amount, shipping_fee_amount, shipping_discount_amount, total_amount,
                         recipient_name, recipient_phone, shipping_province, shipping_ward, shipping_address_line,
                         checkout_idempotency_key, placed_at, status_changed_at, delivered_at, cancelled_at, cancel_reason_code,
                         created_at)
OVERRIDING SYSTEM VALUE
SELECT t.order_id, 'ORD-PERF-' || lpad(t.order_id::text, 7, '0'), 2 + t.order_id % 50000,
       s.status,
       CASE WHEN s.status IN ('COMPLETED', 'DELIVERED') THEN 'PAID' WHEN s.status = 'CANCELLED' THEN 'UNPAID' ELSE 'PENDING' END,
       'COD', t.subtotal, 0, 30000, 0, t.subtotal + 30000,
       'Khách', '0900000000', 'HCM', 'P', 'x', gen_random_uuid(),
       t.placed, t.placed,
       CASE WHEN s.status IN ('COMPLETED', 'DELIVERED') THEN t.placed + interval '3 days' END,
       CASE WHEN s.status = 'CANCELLED' THEN t.placed + interval '2 hours' END,
       CASE WHEN s.status = 'CANCELLED' THEN 'CUSTOMER_REQUEST' END,
       t.placed
FROM (SELECT l.order_id, sum(v.price * l.qty) AS subtotal,
             now() - interval '2 days' - ((200000 - l.order_id) * interval '155 seconds') AS placed
      FROM perf_lines l JOIN nova.product_variants v ON v.id = l.variant_id GROUP BY l.order_id) t
CROSS JOIN LATERAL (SELECT CASE
        WHEN t.order_id % 100 < 75 THEN 'COMPLETED'
        WHEN t.order_id % 100 < 80 THEN 'DELIVERED'
        WHEN t.order_id % 100 < 83 THEN 'SHIPPING'
        WHEN t.order_id % 100 < 85 THEN 'PACKING'
        WHEN t.order_id % 100 < 87 THEN 'CONFIRMED'
        WHEN t.order_id % 100 < 90 THEN 'PENDING_CONFIRMATION'
        ELSE 'CANCELLED' END AS status) s;

INSERT INTO nova.order_items (order_id, variant_id, product_id, sku, product_name, variant_name, unit_price, unit_cost,
                              quantity, line_subtotal, discount_amount, line_total, warranty_policy_id, warranty_provider,
                              warranty_months, warranty_terms, created_at)
SELECT l.order_id, v.id, v.product_id, v.sku, p.name, v.variant_name, v.price, v.cost_price, l.qty,
       v.price * l.qty, 0, v.price * l.qty, p.warranty_policy_id, wp.provider, coalesce(wp.duration_months, 0), wp.terms,
       o.placed_at
FROM perf_lines l
JOIN nova.product_variants v ON v.id = l.variant_id
JOIN nova.products p ON p.id = v.product_id
LEFT JOIN nova.warranty_policies wp ON wp.id = p.warranty_policy_id
JOIN nova.orders o ON o.id = l.order_id
ORDER BY l.order_id, v.id
ON CONFLICT (order_id, variant_id) DO NOTHING;

-- Some orders lost a duplicate line in ON CONFLICT: recompute header totals from lines.
UPDATE nova.orders o SET subtotal_amount = x.s, total_amount = x.s + o.shipping_fee_amount
FROM (SELECT order_id, sum(line_subtotal) s FROM nova.order_items GROUP BY order_id) x
WHERE x.order_id = o.id AND o.subtotal_amount <> x.s;

INSERT INTO nova.payments (order_id, method, amount, status, idempotency_key, initiated_at, succeeded_at)
SELECT id, 'COD', total_amount,
       CASE WHEN payment_status = 'PAID' THEN 'SUCCEEDED' WHEN status = 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END,
       gen_random_uuid(), placed_at, CASE WHEN payment_status = 'PAID' THEN delivered_at END
FROM nova.orders;

INSERT INTO nova.warranty_records (order_item_id, quantity, provider, starts_on, ends_on)
SELECT i.id, i.quantity, i.warranty_provider, (o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
       ((o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + make_interval(months => i.warranty_months) - interval '1 day')::date
FROM nova.order_items i JOIN nova.orders o ON o.id = i.order_id
WHERE o.delivered_at IS NOT NULL AND i.warranty_months > 0;

INSERT INTO nova.vouchers (code, name, discount_type, discount_value, starts_at, ends_at, status, usage_limit_total)
SELECT 'PERFV' || g, 'Voucher ' || g, 'FIXED_AMOUNT', 10000 * g, now() - interval '10 days', now() + interval '20 days',
       CASE WHEN g % 4 = 0 THEN 'PAUSED' ELSE 'ACTIVE' END, 1000
FROM generate_series(1, 40) g;

INSERT INTO nova.bundles (code, slug, name, usage_scenario_id, budget_max_amount, status)
SELECT 'PB-' || g, 'combo-' || g, 'Combo ' || g, 1 + g % 5, 300000 + (g % 10) * 100000, 'ACTIVE' FROM generate_series(1, 200) g;
INSERT INTO nova.bundle_items (bundle_id, variant_id, quantity, is_optional)
SELECT b, 1 + (b * 97 + k * 389) % 20000, 1, k = 3 FROM generate_series(1, 200) b, generate_series(1, 3) k
ON CONFLICT DO NOTHING;

-- A few hundred completed returns so return-rate reports have data.
INSERT INTO nova.support_tickets (customer_id, order_id, category, subject, status, closed_at)
SELECT user_id, id, 'RETURN', 'Trả hàng', 'CLOSED', delivered_at + interval '5 days'
FROM nova.orders WHERE status = 'COMPLETED' AND id % 97 = 0;
INSERT INTO nova.return_requests (order_id, ticket_id, reason_code, status, resolution, requested_at, completed_at)
SELECT t.order_id, t.id, CASE WHEN t.id % 3 = 0 THEN 'NOT_COMPATIBLE' ELSE 'DEFECTIVE' END, 'COMPLETED', 'REFUND',
       o.delivered_at + interval '1 day', o.delivered_at + interval '5 days'
FROM nova.support_tickets t JOIN nova.orders o ON o.id = t.order_id;
INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
SELECT r.id, r.order_id, (SELECT min(i.id) FROM nova.order_items i WHERE i.order_id = r.order_id), 1 FROM nova.return_requests r;

SELECT setval(pg_get_serial_sequence('nova.orders', 'id'), (SELECT max(id) FROM nova.orders));
SET session_replication_role = origin;
ANALYZE;
