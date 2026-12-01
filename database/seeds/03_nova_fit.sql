-- =============================================================================
-- Nova Fit demo data. Every verdict is marked source_type = 'ILLUSTRATIVE':
-- it demonstrates the data model and MUST be re-verified by staff (manufacturer
-- documents or hands-on test) before being shown as fact to real customers.
-- =============================================================================
\set ON_ERROR_STOP on

INSERT INTO nova.device_models (brand_id, device_type_id, name, model_code, release_year, specifications)
SELECT b.id, t.id, d.name, d.code, d.yr, d.specs::jsonb
FROM (VALUES
    ('apple',   'PHONE',  'iPhone 13',                 'A2633', 2021, '{"cong_sac":"Lightning","sac_khong_day":"Qi, MagSafe"}'),
    ('apple',   'PHONE',  'iPhone 14',                 'A2882', 2022, '{"cong_sac":"Lightning","sac_khong_day":"Qi, MagSafe"}'),
    ('apple',   'PHONE',  'iPhone 15',                 'A3090', 2023, '{"cong_sac":"USB-C","sac_khong_day":"Qi2, MagSafe"}'),
    ('apple',   'PHONE',  'iPhone 15 Pro',             'A3102', 2023, '{"cong_sac":"USB-C","sac_khong_day":"Qi2, MagSafe"}'),
    ('apple',   'PHONE',  'iPhone 16',                 'A3286', 2024, '{"cong_sac":"USB-C","sac_khong_day":"Qi2, MagSafe"}'),
    ('apple',   'TABLET', 'iPad Air 11 inch (M2)',     'A2902', 2024, '{"cong":"USB-C","xuat_hinh":"Có"}'),
    ('apple',   'TABLET', 'iPad (thế hệ 10)',          'A2696', 2022, '{"cong":"USB-C"}'),
    ('apple',   'LAPTOP', 'MacBook Air 13 inch (M2)',  'A2681', 2022, '{"cong":"2x Thunderbolt/USB 4, MagSafe 3","man_hinh_inch":13.6,"he_dieu_hanh":"macOS"}'),
    ('apple',   'LAPTOP', 'MacBook Air 13 inch (M3)',  'A3113', 2024, '{"cong":"2x Thunderbolt/USB 4, MagSafe 3","man_hinh_inch":13.6,"he_dieu_hanh":"macOS"}'),
    ('apple',   'LAPTOP', 'MacBook Pro 14 inch (M3)',  'A2918', 2023, '{"cong":"Thunderbolt, HDMI, SDXC, MagSafe 3","man_hinh_inch":14.2,"he_dieu_hanh":"macOS"}'),
    ('samsung', 'PHONE',  'Galaxy S23',                'SM-S911', 2023, '{"cong_sac":"USB-C","sac_khong_day":"Qi"}'),
    ('samsung', 'PHONE',  'Galaxy S24',                'SM-S921', 2024, '{"cong_sac":"USB-C","sac_khong_day":"Qi","dex":"Có"}'),
    ('samsung', 'PHONE',  'Galaxy A55',                'SM-A556', 2024, '{"cong_sac":"USB-C","sac_khong_day":"Không"}'),
    ('samsung', 'PHONE',  'Galaxy A35',                'SM-A356', 2024, '{"cong_sac":"USB-C","sac_khong_day":"Không"}'),
    ('samsung', 'TABLET', 'Galaxy Tab S9 FE',          'SM-X510', 2023, '{"cong":"USB-C"}'),
    ('xiaomi',  'PHONE',  'Redmi Note 13',             '23129RAA4G', 2024, '{"cong_sac":"USB-C","sac_khong_day":"Không"}'),
    ('xiaomi',  'PHONE',  'Redmi Note 14',             '24117RN76G', 2025, '{"cong_sac":"USB-C","sac_khong_day":"Không"}'),
    ('xiaomi',  'PHONE',  'Xiaomi 14T',                '2406APNFAG', 2024, '{"cong_sac":"USB-C"}'),
    ('xiaomi',  'TABLET', 'Redmi Pad SE',              '23073RPBFG', 2023, '{"cong":"USB-C"}'),
    ('asus',    'LAPTOP', 'Vivobook 15 (X1504)',       'X1504VA', 2023, '{"cong":"USB-C (dữ liệu), 2x USB-A, HDMI","man_hinh_inch":15.6,"he_dieu_hanh":"Windows"}'),
    ('asus',    'LAPTOP', 'TUF Gaming F15',            'FX507', 2023, '{"cong":"Thunderbolt 4, USB-A, HDMI","man_hinh_inch":15.6,"he_dieu_hanh":"Windows"}'),
    ('lenovo',  'LAPTOP', 'IdeaPad Slim 5 14',         '14IRL8', 2023, '{"cong":"USB-C (PD, DP), USB-A, HDMI","man_hinh_inch":14,"he_dieu_hanh":"Windows"}'),
    ('lenovo',  'LAPTOP', 'ThinkPad E14 Gen 5',        '21JK', 2023, '{"cong":"USB-C (PD, DP), USB-A, HDMI","man_hinh_inch":14,"he_dieu_hanh":"Windows"}'),
    ('dell',    'LAPTOP', 'Inspiron 15 3530',          '3530', 2023, '{"cong":"USB-C (dữ liệu), USB-A, HDMI","man_hinh_inch":15.6,"he_dieu_hanh":"Windows"}'),
    ('dell',    'LAPTOP', 'Latitude 3440',             '3440', 2023, '{"cong":"USB-C (PD, DP), USB-A, HDMI","man_hinh_inch":14,"he_dieu_hanh":"Windows"}')
) AS d(brand, dtype, name, code, yr, specs)
JOIN nova.brands b ON b.slug = d.brand
JOIN nova.device_types t ON t.code = d.dtype;

-- Standards supported by devices (helps staff find candidates; not a verdict).
INSERT INTO nova.device_model_standards (device_model_id, standard_id)
SELECT dm.id, cs.id
FROM (VALUES
    ('iPhone 13', 'LIGHTNING'), ('iPhone 13', 'QI'), ('iPhone 13', 'MAGSAFE'), ('iPhone 13', 'OS_IOS'),
    ('iPhone 14', 'LIGHTNING'), ('iPhone 14', 'QI'), ('iPhone 14', 'MAGSAFE'), ('iPhone 14', 'OS_IOS'),
    ('iPhone 15', 'USB_C'), ('iPhone 15', 'USB_PD'), ('iPhone 15', 'QI'), ('iPhone 15', 'MAGSAFE'), ('iPhone 15', 'OS_IOS'),
    ('iPhone 15 Pro', 'USB_C'), ('iPhone 15 Pro', 'USB_PD'), ('iPhone 15 Pro', 'QI'), ('iPhone 15 Pro', 'MAGSAFE'),
    ('iPhone 16', 'USB_C'), ('iPhone 16', 'USB_PD'), ('iPhone 16', 'QI'), ('iPhone 16', 'MAGSAFE'),
    ('iPad Air 11 inch (M2)', 'USB_C'), ('iPad Air 11 inch (M2)', 'USB_C_DP_ALT'), ('iPad Air 11 inch (M2)', 'BLUETOOTH_5'),
    ('iPad (thế hệ 10)', 'USB_C'), ('iPad (thế hệ 10)', 'BLUETOOTH_5'),
    ('MacBook Air 13 inch (M2)', 'THUNDERBOLT'), ('MacBook Air 13 inch (M2)', 'USB_C'), ('MacBook Air 13 inch (M2)', 'USB_C_DP_ALT'),
    ('MacBook Air 13 inch (M2)', 'USB_PD'), ('MacBook Air 13 inch (M2)', 'BLUETOOTH_5'), ('MacBook Air 13 inch (M2)', 'OS_MACOS'), ('MacBook Air 13 inch (M2)', 'LAPTOP_13_14'),
    ('MacBook Air 13 inch (M3)', 'THUNDERBOLT'), ('MacBook Air 13 inch (M3)', 'USB_C'), ('MacBook Air 13 inch (M3)', 'USB_PD'), ('MacBook Air 13 inch (M3)', 'LAPTOP_13_14'),
    ('MacBook Pro 14 inch (M3)', 'THUNDERBOLT'), ('MacBook Pro 14 inch (M3)', 'HDMI'), ('MacBook Pro 14 inch (M3)', 'USB_PD'), ('MacBook Pro 14 inch (M3)', 'LAPTOP_13_14'),
    ('Galaxy S24', 'USB_C'), ('Galaxy S24', 'USB_PD'), ('Galaxy S24', 'QI'), ('Galaxy S24', 'USB_C_DP_ALT'), ('Galaxy S24', 'OS_ANDROID'),
    ('Galaxy S23', 'USB_C'), ('Galaxy S23', 'QI'), ('Galaxy A55', 'USB_C'), ('Galaxy A35', 'USB_C'),
    ('Redmi Note 13', 'USB_C'), ('Redmi Note 14', 'USB_C'), ('Xiaomi 14T', 'USB_C'),
    ('Vivobook 15 (X1504)', 'USB_C'), ('Vivobook 15 (X1504)', 'USB_A'), ('Vivobook 15 (X1504)', 'HDMI'), ('Vivobook 15 (X1504)', 'LAPTOP_15_16'), ('Vivobook 15 (X1504)', 'OS_WINDOWS'),
    ('TUF Gaming F15', 'THUNDERBOLT'), ('TUF Gaming F15', 'USB_A'), ('TUF Gaming F15', 'HDMI'), ('TUF Gaming F15', 'LAPTOP_15_16'),
    ('ThinkPad E14 Gen 5', 'USB_C'), ('ThinkPad E14 Gen 5', 'USB_C_DP_ALT'), ('ThinkPad E14 Gen 5', 'USB_PD'), ('ThinkPad E14 Gen 5', 'USB_A'), ('ThinkPad E14 Gen 5', 'LAPTOP_13_14'),
    ('Inspiron 15 3530', 'USB_C'), ('Inspiron 15 3530', 'USB_A'), ('Inspiron 15 3530', 'HDMI'), ('Inspiron 15 3530', 'LAPTOP_15_16')
) AS x(device, std)
JOIN nova.device_models dm ON dm.name = x.device
JOIN nova.compatibility_standards cs ON cs.code = x.std;

-- Standards used by accessory SKUs.
INSERT INTO nova.variant_standards (variant_id, standard_id)
SELECT v.id, cs.id
FROM (VALUES
    ('KABO-CC100-1M-BLK', 'USB_C'), ('KABO-CC100-1M-BLK', 'USB_PD'), ('KABO-CC100-2M-BLK', 'USB_C'), ('KABO-CC100-2M-BLK', 'USB_PD'),
    ('KABO-CL20-1M-WHT', 'LIGHTNING'), ('KABO-CL20-1M-BLK', 'LIGHTNING'),
    ('TECCA-HUB6-GRY', 'USB_C_DP_ALT'), ('TECCA-HUB6-GRY', 'HDMI'), ('TECCA-HUB6-GRY', 'USB_A'), ('TECCA-HUB6-GRY', 'USB_PD'),
    ('TECCA-HUB6-SLV', 'USB_C_DP_ALT'), ('TECCA-HUB6-SLV', 'HDMI'), ('TECCA-HUB6-SLV', 'USB_A'), ('TECCA-HUB6-SLV', 'USB_PD'),
    ('TECCA-HUB4A-GRY', 'USB_C'), ('TECCA-HUB4A-GRY', 'USB_A'),
    ('KABO-HDMI-1M5', 'HDMI'), ('KABO-HDMI-3M', 'HDMI'), ('TECCA-C2HDMI-1M8', 'USB_C_DP_ALT'), ('TECCA-C2HDMI-1M8', 'HDMI'),
    ('LUMIO-GAN65-WHT', 'USB_PD'), ('LUMIO-GAN65-BLK', 'USB_PD'), ('LUMIO-PD20-WHT', 'USB_PD'), ('LUMIO-PD20-BLK', 'USB_PD'),
    ('LUMIO-GAN100-GRY', 'USB_PD'), ('LUMIO-QI15-WHT', 'QI'), ('LUMIO-MAG15-WHT', 'MAGSAFE'), ('LUMIO-MAG15-WHT', 'QI'),
    ('LUMIO-K2-WHT', 'BLUETOOTH_5'), ('LUMIO-K2-WHT', 'WIFI_2_4_DONGLE'), ('LUMIO-K2-BLK', 'BLUETOOTH_5'), ('LUMIO-K2-BLK', 'WIFI_2_4_DONGLE'),
    ('LUMIO-M1-WHT', 'WIFI_2_4_DONGLE'), ('LUMIO-M1-PNK', 'WIFI_2_4_DONGLE'), ('LUMIO-M1-MNT', 'WIFI_2_4_DONGLE'),
    ('LUMIO-M3-GRY', 'BLUETOOTH_5'), ('LUMIO-M3-WHT', 'BLUETOOTH_5'), ('NOVA-KM100-BLK', 'WIFI_2_4_DONGLE'),
    ('MOCHI-SLEEVE14-MIST', 'LAPTOP_13_14'), ('MOCHI-SLEEVE14-CRM', 'LAPTOP_13_14'), ('MOCHI-SLEEVE14-PNK', 'LAPTOP_13_14'),
    ('MOCHI-SLEEVE16-GRY', 'LAPTOP_15_16'), ('MOCHI-SLEEVE16-NVY', 'LAPTOP_15_16'), ('KABO-EAR-USBC-WHT', 'USB_C')
) AS x(sku, std)
JOIN nova.product_variants v ON v.sku = x.sku
JOIN nova.compatibility_standards cs ON cs.code = x.std;

-- Verdicts (ILLUSTRATIVE). conditions required for CONDITIONAL / NOT_COMPATIBLE.
INSERT INTO nova.variant_compatibilities (variant_id, device_model_id, status, conditions, source_type, source_note,
                                          verified_by, verified_at)
SELECT v.id, dm.id, x.status, x.cond, 'ILLUSTRATIVE',
       'Dữ liệu minh họa cho môi trường phát triển — cần nhân viên xác minh lại trước khi dùng thật.',
       (SELECT id FROM nova.users WHERE email = 'staff.kho@nova.example.com'),
       '2026-09-01 10:00+07'::timestamptz + (row_number() OVER () * interval '3 hours')
FROM (VALUES
    ('MOCHI-CASE-IP15-PNK', 'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('MOCHI-CASE-IP15-PNK', 'iPhone 15 Pro', 'NOT_COMPATIBLE',         'Kích thước thân máy và cụm camera khác iPhone 15.'),
    ('MOCHI-CASE-IP15-PNK', 'iPhone 14',     'NOT_COMPATIBLE',         'Vị trí nút và camera khác; ốp không ôm khít.'),
    ('MOCHI-CASE-IP15-MNT', 'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('MOCHI-CASE-IP15-CRM', 'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('NOVA-GLASS-IP15',     'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('MOCHI-CASE-S24-CLR',  'Galaxy S24',    'VERIFIED_COMPATIBLE',    NULL),
    ('MOCHI-CASE-S24-CLR',  'Galaxy S23',    'NOT_COMPATIBLE',         'Galaxy S23 nhỏ hơn và khác vị trí camera.'),
    ('KABO-CL20-1M-WHT',    'iPhone 13',     'VERIFIED_COMPATIBLE',    NULL),
    ('KABO-CL20-1M-WHT',    'iPhone 14',     'VERIFIED_COMPATIBLE',    NULL),
    ('KABO-CL20-1M-WHT',    'iPhone 15',     'NOT_COMPATIBLE',         'iPhone 15 dùng cổng USB-C, không dùng Lightning.'),
    ('KABO-CC100-1M-BLK',   'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('KABO-CC100-1M-BLK',   'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('KABO-CC100-1M-BLK',   'Galaxy S24',    'VERIFIED_COMPATIBLE',    NULL),
    ('KABO-CC100-1M-BLK',   'iPhone 14',     'NOT_COMPATIBLE',         'iPhone 14 dùng cổng Lightning.'),
    ('LUMIO-GAN65-WHT',     'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-GAN65-WHT',     'MacBook Pro 14 inch (M3)', 'CONDITIONAL_COMPATIBLE', 'Sạc được nhưng chậm hơn sạc gốc công suất cao hơn.'),
    ('LUMIO-GAN65-WHT',     'ThinkPad E14 Gen 5', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-GAN65-WHT',     'Vivobook 15 (X1504)', 'NOT_COMPATIBLE',   'Cổng USB-C của máy không nhận sạc; máy dùng sạc chân tròn.'),
    ('LUMIO-GAN65-WHT',     'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('LUMIO-PD20-WHT',      'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('LUMIO-PD20-WHT',      'iPhone 13',     'CONDITIONAL_COMPATIBLE', 'Cần cáp USB-C sang Lightning (bán riêng).'),
    ('LUMIO-PD20-WHT',      'MacBook Air 13 inch (M2)', 'CONDITIONAL_COMPATIBLE', 'Chỉ đủ duy trì pin khi dùng nhẹ; sạc rất chậm.'),
    ('TECCA-HUB6-GRY',      'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('TECCA-HUB6-GRY',      'MacBook Pro 14 inch (M3)', 'VERIFIED_COMPATIBLE', NULL),
    ('TECCA-HUB6-GRY',      'iPad Air 11 inch (M2)', 'CONDITIONAL_COMPATIBLE', 'Xuất hình được; ổ cứng ngoài cần cấp nguồn qua cổng PD.'),
    ('TECCA-HUB6-GRY',      'Galaxy S24',    'CONDITIONAL_COMPATIBLE', 'Xuất hình ở chế độ Samsung DeX.'),
    ('TECCA-HUB6-GRY',      'ThinkPad E14 Gen 5', 'VERIFIED_COMPATIBLE', NULL),
    ('TECCA-HUB6-GRY',      'Inspiron 15 3530', 'CONDITIONAL_COMPATIBLE', 'Cổng USB-C của máy chỉ truyền dữ liệu: dùng được USB/SD, không xuất HDMI.'),
    ('TECCA-HUB6-GRY',      'Redmi Note 13', 'NOT_COMPATIBLE',         'Máy không hỗ trợ xuất hình qua USB-C.'),
    ('TECCA-C2HDMI-1M8',    'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('TECCA-C2HDMI-1M8',    'Inspiron 15 3530', 'NOT_COMPATIBLE',      'Cổng USB-C của máy không xuất hình.'),
    ('LUMIO-MAG15-WHT',     'iPhone 15',     'VERIFIED_COMPATIBLE',    NULL),
    ('LUMIO-MAG15-WHT',     'iPhone 16',     'VERIFIED_COMPATIBLE',    NULL),
    ('LUMIO-MAG15-WHT',     'Galaxy S24',    'CONDITIONAL_COMPATIBLE', 'Không hít nam châm; cần đặt đúng vị trí, sạc chậm hơn.'),
    ('LUMIO-QI15-WHT',      'Galaxy S24',    'VERIFIED_COMPATIBLE',    NULL),
    ('LUMIO-QI15-WHT',      'iPhone 15',     'CONDITIONAL_COMPATIBLE', 'Sạc chuẩn Qi, công suất thấp hơn sạc MagSafe.'),
    ('LUMIO-QI15-WHT',      'Redmi Note 13', 'NOT_COMPATIBLE',         'Máy không hỗ trợ sạc không dây.'),
    ('MOCHI-SLEEVE14-MIST', 'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('MOCHI-SLEEVE14-MIST', 'ThinkPad E14 Gen 5', 'VERIFIED_COMPATIBLE', NULL),
    ('MOCHI-SLEEVE14-MIST', 'Vivobook 15 (X1504)', 'NOT_COMPATIBLE',   'Máy 15,6 inch lớn hơn túi.'),
    ('MOCHI-SLEEVE16-GRY',  'Vivobook 15 (X1504)', 'VERIFIED_COMPATIBLE', NULL),
    ('MOCHI-SLEEVE16-GRY',  'TUF Gaming F15', 'CONDITIONAL_COMPATIBLE', 'Vừa máy nhưng chật nếu để kèm cục sạc.'),
    ('NOVA-KBCOVER-MBA13',  'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('NOVA-KBCOVER-MBA13',  'MacBook Air 13 inch (M3)', 'VERIFIED_COMPATIBLE', NULL),
    ('NOVA-KBCOVER-MBA13',  'MacBook Pro 14 inch (M3)', 'NOT_COMPATIBLE', 'Bố cục bàn phím khác kích thước.'),
    ('LUMIO-M3-GRY',        'MacBook Air 13 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-M3-GRY',        'iPad Air 11 inch (M2)', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-M3-GRY',        'Galaxy Tab S9 FE', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-K2-WHT',        'iPad (thế hệ 10)', 'VERIFIED_COMPATIBLE', NULL),
    ('LUMIO-K2-WHT',        'MacBook Air 13 inch (M2)', 'CONDITIONAL_COMPATIBLE', 'Một số phím chức năng macOS cần gán lại trong cài đặt.'),
    ('LUMIO-M1-WHT',        'MacBook Air 13 inch (M2)', 'CONDITIONAL_COMPATIBLE', 'Receiver USB-A cần đầu chuyển USB-C (bán riêng).'),
    ('LUMIO-M1-WHT',        'Vivobook 15 (X1504)', 'VERIFIED_COMPATIBLE', NULL)
) AS x(sku, device, status, cond)
JOIN nova.product_variants v ON v.sku = x.sku
JOIN nova.device_models dm ON dm.name = x.device;
