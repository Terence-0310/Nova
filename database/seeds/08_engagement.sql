-- =============================================================================
-- Demo carts, wishlists, saved devices, notifications and audit log entries.
-- =============================================================================
\set ON_ERROR_STOP on

-- Saved devices ("Thiết bị của tôi") for 20 customers.
INSERT INTO nova.customer_devices (user_id, device_model_id, nickname, created_at)
SELECT u.id, dm.id, CASE WHEN dt.code = 'LAPTOP' THEN 'Laptop đi học' ELSE 'Điện thoại' END, u.created_at + interval '1 hour'
FROM (SELECT u.*, row_number() OVER (ORDER BY u.id) AS rn
      FROM nova.users u JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id
      WHERE r.code = 'CUSTOMER' AND u.status = 'ACTIVE') u
JOIN (SELECT dm.*, row_number() OVER (ORDER BY dm.id) AS rn FROM nova.device_models dm) dm
  ON dm.rn = 1 + ((u.rn * 5) % 25)
JOIN nova.device_types dt ON dt.id = dm.device_type_id;

-- Carts for 10 customers (no prices stored; validated again at checkout).
INSERT INTO nova.carts (user_id, created_at)
SELECT u.id, '2026-11-25 10:00+07'::timestamptz + (u.id % 5) * interval '1 day'
FROM nova.users u JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id
WHERE r.code = 'CUSTOMER' AND u.status = 'ACTIVE'
ORDER BY u.id LIMIT 10;

INSERT INTO nova.cart_items (cart_id, variant_id, quantity, added_at)
SELECT c.id, v.id, 1 + (c.id + v.id) % 2, c.created_at + interval '5 minutes'
FROM nova.carts c
JOIN LATERAL (SELECT v.id FROM nova.product_variants v JOIN nova.products p ON p.id = v.product_id
              WHERE v.status = 'ACTIVE' AND p.status = 'ACTIVE'
              ORDER BY (v.id * 31 + c.id * 17) % 97 LIMIT 1 + (c.id % 3)) v ON true;

-- One cart line added from a Nova Picks combo (attribution only).
INSERT INTO nova.cart_items (cart_id, variant_id, quantity, source_bundle_id, added_at)
SELECT (SELECT max(id) FROM nova.carts), bi.variant_id, 1, bi.bundle_id, '2026-11-30 21:00+07'
FROM nova.bundle_items bi JOIN nova.bundles b ON b.id = bi.bundle_id
WHERE b.code = 'PICK-GIFT-SV' AND NOT bi.is_optional
ON CONFLICT (cart_id, variant_id) DO NOTHING;

INSERT INTO nova.wishlist_items (user_id, product_id, created_at)
SELECT u.id, p.id, '2026-11-01 10:00+07'::timestamptz + (u.id + p.id) % 20 * interval '1 day'
FROM nova.users u
JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id AND r.code = 'CUSTOMER'
JOIN nova.products p ON p.status = 'ACTIVE' AND (p.id * 7 + u.id * 3) % 23 = 0;

-- Notifications derived from real order history (read for older ones).
INSERT INTO nova.notifications (user_id, type, title, body, reference_type, reference_code, read_at, created_at)
SELECT o.user_id, 'ORDER_STATUS',
       CASE h.to_status WHEN 'CONFIRMED' THEN 'Đơn hàng đã được xác nhận'
                        WHEN 'SHIPPING'  THEN 'Đơn hàng đang được giao'
                        WHEN 'DELIVERED' THEN 'Giao hàng thành công'
                        WHEN 'CANCELLED' THEN 'Đơn hàng đã hủy' END,
       'Đơn ' || o.order_code || ' chuyển sang trạng thái ' || h.to_status || '.',
       'ORDER', o.order_code,
       CASE WHEN h.changed_at < '2026-11-25' THEN h.changed_at + interval '3 hours' END,
       h.changed_at
FROM nova.order_status_history h JOIN nova.orders o ON o.id = h.order_id
WHERE h.to_status IN ('CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED');

INSERT INTO nova.notifications (user_id, type, title, body, reference_type, reference_code, created_at)
SELECT u.id, 'PROMOTION', 'Voucher FREESHIP30', 'Miễn phí giao 30K cho đơn từ 200K đến hết năm.', 'VOUCHER', 'FREESHIP30', '2026-11-20 09:00+07'
FROM nova.users u WHERE u.marketing_opt_in;

-- Audit log: important back-office actions (no secrets; values masked where needed).
INSERT INTO nova.audit_logs (actor_user_id, action, entity_type, entity_id, changes, ip_address, user_agent, request_id, created_at)
SELECT (SELECT id FROM nova.users WHERE email = 'admin@nova.example.com'), x.action, x.etype,
       (SELECT id FROM nova.product_variants WHERE sku = 'NOVA-K01-WHITE-RED'), x.changes::jsonb,
       '10.0.0.15'::inet, 'NovaAdmin/0.1 (demo)', 'req-demo-' || x.n, x.at::timestamptz
FROM (VALUES
    (1, 'product_variant.update_price', 'product_variant', '{"price":{"old":990000,"new":890000},"compare_at_price":{"old":null,"new":990000}}', '2026-11-10 09:00+07'),
    (2, 'voucher.create',               'voucher',         '{"code":"BF15","discount_type":"PERCENTAGE","discount_value":15}',                 '2026-11-20 10:00+07')
) AS x(n, action, etype, changes, at);

INSERT INTO nova.audit_logs (actor_user_id, action, entity_type, entity_id, changes, ip_address, created_at)
SELECT (SELECT id FROM nova.users WHERE email = 'staff.kho@nova.example.com'), 'inventory.adjust', 'inventory_movement', m.id,
       jsonb_build_object('sku', v.sku, 'delta', m.quantity_delta, 'reason', m.reason), '10.0.0.21'::inet, m.occurred_at
FROM nova.inventory_movements m JOIN nova.product_variants v ON v.id = m.variant_id
WHERE m.movement_type IN ('ADJUSTMENT_OUT', 'WRITE_OFF');

INSERT INTO nova.audit_logs (actor_user_id, action, entity_type, entity_id, changes, ip_address, created_at)
SELECT (SELECT id FROM nova.users WHERE email = 'admin@nova.example.com'), 'user.lock', 'user', u.id,
       '{"status":{"old":"ACTIVE","new":"LOCKED"},"reason":"Nhiều lần đăng nhập sai"}', '10.0.0.15'::inet, '2026-11-15 08:00+07'
FROM nova.users u WHERE u.email = 'locked.user@example.com';
