-- =============================================================================
-- Demo vouchers, Nova Picks (combos + collections) and shipping carriers.
-- =============================================================================
\set ON_ERROR_STOP on

SELECT nova_sim.set_actor(nova_sim.user_id('admin@nova.example.com'));

INSERT INTO nova.vouchers (code, name, description, target, discount_type, discount_value, max_discount_amount,
                           min_order_amount, starts_at, ends_at, usage_limit_total, usage_limit_per_user, status,
                           created_by, created_at)
VALUES
    ('NOVASV50',   'Sinh viên giảm 50K',      'Giảm 50.000đ cho đơn từ 400.000đ', 'MERCHANDISE', 'FIXED_AMOUNT', 50000, NULL,
     400000, '2026-08-15 00:00+07', '2027-01-01 00:00+07', 200, 1, 'ACTIVE', nova.current_actor_id(), '2026-08-14 10:00+07'),
    ('GIAM10',     'Giảm 10% tối đa 100K',    'Giảm 10% tối đa 100.000đ cho đơn từ 300.000đ', 'MERCHANDISE', 'PERCENTAGE', 10, 100000,
     300000, '2026-09-01 00:00+07', '2027-01-01 00:00+07', NULL, 3, 'ACTIVE', nova.current_actor_id(), '2026-08-30 10:00+07'),
    ('FREESHIP30', 'Miễn phí giao 30K',       'Giảm tới 30.000đ phí giao cho đơn từ 200.000đ', 'SHIPPING', 'FIXED_AMOUNT', 30000, NULL,
     200000, '2026-08-15 00:00+07', '2027-01-01 00:00+07', 500, 5, 'ACTIVE', nova.current_actor_id(), '2026-08-14 10:05+07'),
    ('BF15',       'Black Friday 15%',        'Giảm 15% tối đa 150.000đ (đã kết thúc)', 'MERCHANDISE', 'PERCENTAGE', 15, 150000,
     500000, '2026-11-27 00:00+07', '2026-12-01 00:00+07', 100, 1, 'ENDED', nova.current_actor_id(), '2026-11-20 10:00+07'),
    ('TET2027',    'Tết 2027 (nháp)',         'Chương trình Tết đang chuẩn bị', 'MERCHANDISE', 'FIXED_AMOUNT', 80000, NULL,
     600000, '2027-01-20 00:00+07', '2027-02-20 00:00+07', 300, 1, 'DRAFT', nova.current_actor_id(), '2026-11-30 10:00+07');

INSERT INTO nova.shipping_providers (code, name, tracking_url_template) VALUES
    ('GHN',       'Giao Hàng Nhanh',            'https://donhang.ghn.vn/?order_code={tracking_number}'),
    ('GHTK',      'Giao Hàng Tiết Kiệm',        'https://i.ghtk.vn/{tracking_number}'),
    ('NOVA_SELF', 'Nova tự giao (nội thành)',   NULL);

-- Nova Picks combos (prices are always computed from SKUs, see v_bundle_pricing).
INSERT INTO nova.bundles (code, slug, name, description, usage_scenario_id, budget_max_amount, status, created_by, created_at)
SELECT b.code, b.slug, b.name, b.descr, us.id, b.budget, b.status, nova.current_actor_id(), '2026-09-01 09:00+07'
FROM (VALUES
    ('PICK-STUDY-500', 'goc-hoc-tap-duoi-500k',    'Góc học tập dưới 500K',        'Lót chuột lớn, giá đỡ điện thoại, dây gọn cáp',            'STUDY_DESK',  500000,  'ACTIVE'),
    ('PICK-WORK-1M',   'combo-lam-viec-duoi-1tr',  'Combo làm việc dưới 1 triệu',  'Giá đỡ laptop, chuột Bluetooth, lót chuột',                'REMOTE_WORK', 1000000, 'ACTIVE'),
    ('PICK-GIFT-SV',   'qua-tang-sinh-vien',       'Combo quà tặng sinh viên',     'Túi phụ kiện, chuột im lặng, dây gọn cáp',                 'GIFT',        450000,  'ACTIVE'),
    ('PICK-LAPTOP-KIT','bo-phu-kien-laptop-co-ban','Bộ phụ kiện laptop cơ bản',    'Hub 6-in-1, túi chống sốc 14 inch, cáp USB-C 100W',        'LAPTOP_KIT',  1000000, 'ACTIVE'),
    ('PICK-TRAVEL',    'mang-theo-di-hoc',         'Mang theo đi học',             'Sạc GaN 65W, cáp USB-C, túi phụ kiện (đang soạn)',          'ON_THE_GO',   900000,  'DRAFT')
) AS b(code, slug, name, descr, scenario, budget, status)
JOIN nova.usage_scenarios us ON us.code = b.scenario;

INSERT INTO nova.bundle_items (bundle_id, variant_id, quantity, is_optional, sort_order, note)
SELECT bu.id, v.id, x.qty, x.optional, x.ord, x.note
FROM (VALUES
    ('PICK-STUDY-500', 'DESKLY-PAD80-MIST', 1, false, 1, 'Mặt bàn êm, đủ chỗ cho phím và chuột'),
    ('PICK-STUDY-500', 'DESKLY-PSTAND-SLV', 1, false, 2, 'Xem bài giảng trên điện thoại ngang tầm mắt'),
    ('PICK-STUDY-500', 'NOVA-CLIP-10PK',    1, true,  3, 'Giữ dây sạc gọn gàng'),
    ('PICK-STUDY-500', 'LUMIO-M1-PNK',      1, true,  4, 'Chuột click êm cho thư viện'),
    ('PICK-WORK-1M',   'DESKLY-LSTAND-SLV', 1, false, 1, 'Nâng laptop, đỡ mỏi cổ'),
    ('PICK-WORK-1M',   'LUMIO-M3-GRY',      1, false, 2, 'Chuyển nhanh giữa laptop và tablet'),
    ('PICK-WORK-1M',   'DESKLY-PAD80-CRM',  1, true,  3, NULL),
    ('PICK-GIFT-SV',   'MOCHI-POUCH-MIST',  1, false, 1, NULL),
    ('PICK-GIFT-SV',   'LUMIO-M1-MNT',      1, false, 2, NULL),
    ('PICK-GIFT-SV',   'NOVA-CLIP-10PK',    1, true,  3, NULL),
    ('PICK-LAPTOP-KIT','TECCA-HUB6-GRY',    1, false, 1, 'Cần máy có USB-C xuất hình — kiểm tra Nova Fit'),
    ('PICK-LAPTOP-KIT','MOCHI-SLEEVE14-MIST',1, true, 2, 'Chỉ cho laptop 13–14 inch'),
    ('PICK-LAPTOP-KIT','KABO-CC100-1M-BLK', 1, true,  3, NULL),
    ('PICK-TRAVEL',    'LUMIO-GAN65-WHT',   1, false, 1, NULL),
    ('PICK-TRAVEL',    'KABO-CC100-2M-BLK', 1, false, 2, NULL),
    ('PICK-TRAVEL',    'MOCHI-POUCH-CRM',   1, true,  3, NULL)
) AS x(bundle, sku, qty, optional, ord, note)
JOIN nova.bundles bu ON bu.code = x.bundle
JOIN nova.product_variants v ON v.sku = x.sku;

INSERT INTO nova.collections (slug, name, description, usage_scenario_id, budget_max_amount, status, sort_order)
SELECT c.slug, c.name, c.descr, us.id, c.budget, c.status, c.ord
FROM (VALUES
    ('qua-tang-duoi-300k',    'Quà tặng dưới 300K',          'Quà nhỏ xinh, dễ dùng',                 'GIFT',        300000, 'ACTIVE', 1),
    ('setup-ban-hoc-pastel',  'Setup bàn học tông pastel',    'Màu dịu mắt cho góc học tập',           'STUDY_DESK',  NULL,   'ACTIVE', 2),
    ('cho-macbook-air',       'Phụ kiện cho MacBook Air',     'Đã kiểm tra với MacBook Air M2 (minh họa)', 'LAPTOP_KIT', NULL, 'ACTIVE', 3)
) AS c(slug, name, descr, scenario, budget, status, ord)
JOIN nova.usage_scenarios us ON us.code = c.scenario;

INSERT INTO nova.collection_items (collection_id, product_id, sort_order)
SELECT co.id, p.id, x.ord
FROM (VALUES
    ('qua-tang-duoi-300k', 'chuot-khong-day-im-lang-m1', 1), ('qua-tang-duoi-300k', 'tui-phu-kien-du-lich', 2),
    ('qua-tang-duoi-300k', 'lot-chuot-lon-80x30', 3), ('qua-tang-duoi-300k', 'op-lung-iphone-15-silicon', 4),
    ('qua-tang-duoi-300k', 'gia-do-dien-thoai-nhom', 5),
    ('setup-ban-hoc-pastel', 'lot-chuot-lon-80x30', 1), ('setup-ban-hoc-pastel', 'keycap-pbt-pastel', 2),
    ('setup-ban-hoc-pastel', 'ban-phim-co-nova-k01', 3), ('setup-ban-hoc-pastel', 'den-ban-led-chong-choi', 4),
    ('cho-macbook-air', 'hub-usb-c-6in1', 1), ('cho-macbook-air', 'sac-gan-65w', 2),
    ('cho-macbook-air', 'tui-chong-soc-laptop-14', 3), ('cho-macbook-air', 'chuot-bluetooth-da-thiet-bi-m3', 4)
) AS x(coll, slug, ord)
JOIN nova.collections co ON co.slug = x.coll
JOIN nova.products p ON p.slug = x.slug;
