-- =============================================================================
-- Demo catalog. Accessory brands (Nova Basics, Lumio, Kabo, Tecca, Deskly,
-- Mochi Studio) are FICTIONAL; prices and specs are illustrative, not real offers.
-- Device brands (Apple, Samsung, ...) exist only so Nova Fit has real device names.
-- =============================================================================
\set ON_ERROR_STOP on

INSERT INTO nova.categories (name, slug, description, sort_order) VALUES
    ('Phụ kiện công nghệ', 'phu-kien-cong-nghe', 'Cáp, sạc, hub và phụ kiện cho thiết bị', 1),
    ('Bàn phím & Chuột',   'ban-phim-chuot',     'Bàn phím, chuột và thiết bị ngoại vi', 2),
    ('Desk Setup',         'desk-setup',         'Lót chuột, giá đỡ, đèn và phụ kiện góc làm việc', 3),
    ('Lifestyle & Quà tặng','lifestyle-qua-tang','Túi, balo, phụ kiện mang theo và quà tặng', 4);
INSERT INTO nova.categories (parent_id, name, slug, description, sort_order)
SELECT p.id, c.name, c.slug, c.description, c.sort_order
FROM (VALUES
    ('phu-kien-cong-nghe', 'Cáp & Hub',            'cap-hub',              'Cáp sạc/dữ liệu, hub chuyển đổi', 1),
    ('phu-kien-cong-nghe', 'Sạc',                  'sac',                  'Củ sạc và sạc không dây có chứng nhận', 2),
    ('phu-kien-cong-nghe', 'Phụ kiện điện thoại',  'phu-kien-dien-thoai',  'Ốp lưng, kính cường lực, giá đỡ', 3),
    ('phu-kien-cong-nghe', 'Phụ kiện laptop',      'phu-kien-laptop',      'Giá đỡ, túi chống sốc, đế tản nhiệt', 4),
    ('phu-kien-cong-nghe', 'Âm thanh',             'am-thanh',             'Tai nghe có dây và không dây', 5),
    ('lifestyle-qua-tang', 'Túi & Balo',           'tui-balo',             'Túi phụ kiện, balo laptop', 1)
) AS c(parent_slug, name, slug, description, sort_order)
JOIN nova.categories p ON p.slug = c.parent_slug;

INSERT INTO nova.brands (name, slug, country, website_url) VALUES
    ('Nova Basics',  'nova-basics',  'Việt Nam', NULL),
    ('Lumio',        'lumio',        NULL, NULL),
    ('Kabo',         'kabo',         NULL, NULL),
    ('Tecca',        'tecca',        NULL, NULL),
    ('Deskly',       'deskly',       NULL, NULL),
    ('Mochi Studio', 'mochi-studio', 'Việt Nam', NULL),
    ('Apple',        'apple',        'Hoa Kỳ', 'https://www.apple.com'),
    ('Samsung',      'samsung',      'Hàn Quốc', 'https://www.samsung.com'),
    ('Xiaomi',       'xiaomi',       'Trung Quốc', 'https://www.mi.com'),
    ('ASUS',         'asus',         'Đài Loan', 'https://www.asus.com'),
    ('Lenovo',       'lenovo',       'Trung Quốc', 'https://www.lenovo.com'),
    ('Dell',         'dell',         'Hoa Kỳ', 'https://www.dell.com');

INSERT INTO nova.warranty_policies (code, name, provider, duration_months, terms) VALUES
    ('NOVA-6M',  'Nova đổi mới 6 tháng',        'NOVA',         6,  'Đổi sản phẩm mới cùng loại nếu lỗi do nhà sản xuất trong 6 tháng kể từ ngày nhận hàng. Không áp dụng cho hư hỏng do rơi vỡ, vào nước.'),
    ('NOVA-12M', 'Nova bảo hành 12 tháng',      'NOVA',         12, 'Sửa chữa hoặc đổi mới nếu lỗi kỹ thuật trong 12 tháng. Cần mã đơn hàng; không cần hộp.'),
    ('MFR-12M',  'Bảo hành hãng 12 tháng',      'MANUFACTURER', 12, 'Bảo hành theo chính sách hãng qua Nova tiếp nhận. Thời gian xử lý phụ thuộc hãng.'),
    ('MFR-24M',  'Bảo hành hãng 24 tháng',      'MANUFACTURER', 24, 'Bảo hành theo chính sách hãng 24 tháng, Nova hỗ trợ tiếp nhận và gửi hãng.'),
    ('NONE',     'Không bảo hành (chỉ đổi trả)','NOVA',         0,  'Chỉ áp dụng chính sách đổi trả khi lỗi khi nhận hàng.');

-- product: slug, name, category, brand, warranty, short description, specs, variants[]
CREATE TEMP TABLE seed_products (slug text, name text, cat text, brand text, warranty text, short_desc text,
                                 specs jsonb, variants jsonb, status text DEFAULT 'ACTIVE', published timestamptz) ON COMMIT DROP;
INSERT INTO seed_products (slug, name, cat, brand, warranty, short_desc, specs, variants) VALUES
('cap-usb-c-100w', 'Cáp USB-C sang USB-C 100W bọc dù', 'cap-hub', 'kabo', 'NOVA-12M', 'Sạc nhanh PD 100W, truyền dữ liệu USB 2.0',
 '{"chuan":"USB-C","cong_suat_toi_da_w":100,"du_lieu":"USB 2.0 480Mbps","chat_lieu":"Bọc dù"}',
 '[{"sku":"KABO-CC100-1M-BLK","name":"1m – Đen","opt":{"chieu_dai":"1m","mau":"Đen"},"price":129000,"cost":62000},
   {"sku":"KABO-CC100-2M-BLK","name":"2m – Đen","opt":{"chieu_dai":"2m","mau":"Đen"},"price":159000,"cost":78000},
   {"sku":"KABO-CC100-1M-WHT","name":"1m – Trắng","opt":{"chieu_dai":"1m","mau":"Trắng"},"price":129000,"cost":62000,"status":"ARCHIVED"}]'),
('cap-usb-c-lightning', 'Cáp USB-C sang Lightning 1m', 'cap-hub', 'kabo', 'NOVA-12M', 'Sạc nhanh 20W cho iPhone cổng Lightning',
 '{"chuan":"USB-C to Lightning","cong_suat_toi_da_w":20,"chieu_dai_m":1}',
 '[{"sku":"KABO-CL20-1M-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":149000,"cost":70000},
   {"sku":"KABO-CL20-1M-BLK","name":"Đen","opt":{"mau":"Đen"},"price":149000,"cost":70000}]'),
('hub-usb-c-6in1', 'Hub USB-C 6 trong 1 HDMI 4K', 'cap-hub', 'tecca', 'MFR-12M', 'HDMI 4K60, 2 USB-A, đọc thẻ SD/microSD, sạc PD 100W',
 '{"cong":["HDMI 4K60","USB-A 3.0 x2","SD","microSD","USB-C PD 100W"],"yeu_cau_may":"USB-C hỗ trợ DisplayPort Alt Mode để xuất hình"}',
 '[{"sku":"TECCA-HUB6-GRY","name":"Xám không gian","opt":{"mau":"Xám"},"price":549000,"cost":330000,"barcode":"8930000000013"},
   {"sku":"TECCA-HUB6-SLV","name":"Bạc","opt":{"mau":"Bạc"},"price":549000,"cost":330000,"barcode":"8930000000020"}]'),
('hub-usb-c-4-usb-a', 'Hub USB-C ra 4 cổng USB-A 3.0', 'cap-hub', 'tecca', 'MFR-12M', 'Mở rộng 4 cổng USB-A cho laptop mỏng',
 '{"cong":["USB-A 3.0 x4"],"toc_do":"5Gbps"}',
 '[{"sku":"TECCA-HUB4A-GRY","name":"Xám","opt":{"mau":"Xám"},"price":249000,"cost":140000}]'),
('cap-hdmi-2-0', 'Cáp HDMI 2.0 4K', 'cap-hub', 'kabo', 'NOVA-6M', 'Cáp HDMI 4K60 cho màn hình, TV',
 '{"chuan":"HDMI 2.0","do_phan_giai":"4K60"}',
 '[{"sku":"KABO-HDMI-1M5","name":"1,5m","opt":{"chieu_dai":"1,5m"},"price":119000,"cost":52000},
   {"sku":"KABO-HDMI-3M","name":"3m","opt":{"chieu_dai":"3m"},"price":169000,"cost":75000}]'),
('dau-chuyen-otg', 'Đầu chuyển USB-C sang USB-A OTG (bộ 2)', 'cap-hub', 'kabo', 'NONE', 'Cắm USB, chuột có dây vào điện thoại/laptop USB-C',
 '{"chuan":"USB-C (đực) to USB-A (cái)","so_luong":2}',
 '[{"sku":"KABO-OTG-2PK","name":"Bộ 2 cái","opt":{},"price":79000,"cost":30000}]'),
('cap-usb-c-hdmi', 'Cáp USB-C sang HDMI 4K 1,8m', 'cap-hub', 'tecca', 'MFR-12M', 'Xuất hình trực tiếp từ laptop/tablet USB-C',
 '{"chuan":"USB-C (DP Alt Mode) to HDMI","do_phan_giai":"4K60","chieu_dai_m":1.8}',
 '[{"sku":"TECCA-C2HDMI-1M8","name":"1,8m","opt":{},"price":279000,"cost":150000}]'),
('sac-gan-65w', 'Củ sạc GaN 65W 2C1A', 'sac', 'lumio', 'MFR-24M', 'Sạc laptop, điện thoại cùng lúc; nhỏ gọn',
 '{"cong":["USB-C x2","USB-A x1"],"cong_suat_toi_da_w":65,"chuan":["USB PD 3.0","PPS"],"chung_nhan":"Hồ sơ chứng nhận cần xác minh trước khi bán thật"}',
 '[{"sku":"LUMIO-GAN65-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":590000,"cost":360000},
   {"sku":"LUMIO-GAN65-BLK","name":"Đen","opt":{"mau":"Đen"},"price":590000,"cost":360000}]'),
('sac-nhanh-20w', 'Củ sạc nhanh 20W USB-C PD', 'sac', 'lumio', 'MFR-12M', 'Sạc nhanh cho iPhone/Android',
 '{"cong":["USB-C"],"cong_suat_toi_da_w":20,"chuan":["USB PD"]}',
 '[{"sku":"LUMIO-PD20-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":199000,"cost":105000},
   {"sku":"LUMIO-PD20-BLK","name":"Đen","opt":{"mau":"Đen"},"price":199000,"cost":105000}]'),
('de-sac-khong-day-15w', 'Đế sạc không dây 15W', 'sac', 'lumio', 'MFR-12M', 'Sạc không dây chuẩn Qi, đèn báo dịu',
 '{"chuan":"Qi","cong_suat_toi_da_w":15}',
 '[{"sku":"LUMIO-QI15-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":349000,"cost":190000}]'),
('sac-tu-tinh-15w', 'Sạc không dây từ tính 15W', 'sac', 'lumio', 'MFR-12M', 'Hít nam châm cho iPhone hỗ trợ MagSafe',
 '{"chuan":"Qi2/từ tính","cong_suat_toi_da_w":15}',
 '[{"sku":"LUMIO-MAG15-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":429000,"cost":245000}]'),
('sac-gan-100w', 'Củ sạc GaN 100W 3 cổng', 'sac', 'lumio', 'MFR-24M', 'Một củ sạc cho cả laptop, tablet và điện thoại',
 '{"cong":["USB-C x2","USB-A x1"],"cong_suat_toi_da_w":100,"chuan":["USB PD 3.0"]}',
 '[{"sku":"LUMIO-GAN100-GRY","name":"Xám","opt":{"mau":"Xám"},"price":890000,"cost":560000}]'),
('op-lung-iphone-15-silicon', 'Ốp lưng silicon iPhone 15', 'phu-kien-dien-thoai', 'mochi-studio', 'NONE', 'Silicon mềm, màu pastel, lót vải',
 '{"danh_cho":"iPhone 15","chat_lieu":"Silicon"}',
 '[{"sku":"MOCHI-CASE-IP15-PNK","name":"Hồng pastel","opt":{"mau":"Hồng pastel"},"price":179000,"cost":65000},
   {"sku":"MOCHI-CASE-IP15-MNT","name":"Xanh mint","opt":{"mau":"Xanh mint"},"price":179000,"cost":65000},
   {"sku":"MOCHI-CASE-IP15-CRM","name":"Kem","opt":{"mau":"Kem"},"price":179000,"cost":65000}]'),
('kinh-cuong-luc-iphone-15', 'Kính cường lực iPhone 15', 'phu-kien-dien-thoai', 'nova-basics', 'NONE', 'Kèm khung dán canh chuẩn',
 '{"danh_cho":"iPhone 15","do_cung":"9H"}',
 '[{"sku":"NOVA-GLASS-IP15","name":"Trong suốt","opt":{},"price":99000,"cost":28000}]'),
('gia-do-dien-thoai-nhom', 'Giá đỡ điện thoại để bàn nhôm', 'phu-kien-dien-thoai', 'deskly', 'NOVA-6M', 'Gập gọn, chỉnh góc, chống trượt',
 '{"chat_lieu":"Nhôm","phu_hop":"Điện thoại/tablet 4–11 inch"}',
 '[{"sku":"DESKLY-PSTAND-SLV","name":"Bạc","opt":{"mau":"Bạc"},"price":159000,"cost":70000},
   {"sku":"DESKLY-PSTAND-GRY","name":"Xám","opt":{"mau":"Xám"},"price":159000,"cost":70000}]'),
('op-lung-galaxy-s24-trong', 'Ốp lưng trong suốt Galaxy S24', 'phu-kien-dien-thoai', 'mochi-studio', 'NONE', 'Chống ố vàng, viền chống sốc',
 '{"danh_cho":"Galaxy S24"}',
 '[{"sku":"MOCHI-CASE-S24-CLR","name":"Trong suốt","opt":{},"price":149000,"cost":50000}]'),
('gia-do-laptop-nhom', 'Giá đỡ laptop nhôm gấp gọn', 'phu-kien-laptop', 'deskly', 'NOVA-12M', 'Nâng màn hình ngang tầm mắt, 6 nấc',
 '{"chat_lieu":"Nhôm","phu_hop":"Laptop 10–16 inch","tai_trong_kg":8}',
 '[{"sku":"DESKLY-LSTAND-SLV","name":"Bạc","opt":{"mau":"Bạc"},"price":359000,"cost":180000},
   {"sku":"DESKLY-LSTAND-GRY","name":"Xám","opt":{"mau":"Xám"},"price":359000,"cost":180000}]'),
('tui-chong-soc-laptop-14', 'Túi chống sốc laptop 13–14 inch', 'phu-kien-laptop', 'mochi-studio', 'NOVA-6M', 'Lót nhung, ngăn phụ đựng sạc',
 '{"kich_thuoc_trong_cm":"33 x 24 x 2","phu_hop":"Laptop 13–14 inch"}',
 '[{"sku":"MOCHI-SLEEVE14-MIST","name":"Xanh sương","opt":{"mau":"Xanh sương"},"price":289000,"cost":120000},
   {"sku":"MOCHI-SLEEVE14-CRM","name":"Kem","opt":{"mau":"Kem"},"price":289000,"cost":120000},
   {"sku":"MOCHI-SLEEVE14-PNK","name":"Hồng","opt":{"mau":"Hồng"},"price":289000,"cost":120000}]'),
('tui-chong-soc-laptop-16', 'Túi chống sốc laptop 15–16 inch', 'phu-kien-laptop', 'mochi-studio', 'NOVA-6M', 'Dày dặn, khóa kéo hai chiều',
 '{"kich_thuoc_trong_cm":"38 x 27 x 2.5","phu_hop":"Laptop 15–16 inch"}',
 '[{"sku":"MOCHI-SLEEVE16-GRY","name":"Xám","opt":{"mau":"Xám"},"price":329000,"cost":140000},
   {"sku":"MOCHI-SLEEVE16-NVY","name":"Xanh navy","opt":{"mau":"Xanh navy"},"price":329000,"cost":140000}]'),
('mieng-dan-ban-phim-macbook-air', 'Miếng phủ bàn phím MacBook Air M2/M3', 'phu-kien-laptop', 'nova-basics', 'NONE', 'Silicon mỏng, chống bụi',
 '{"danh_cho":"MacBook Air 13 inch M2/M3"}',
 '[{"sku":"NOVA-KBCOVER-MBA13","name":"Trong suốt","opt":{},"price":89000,"cost":25000}]'),
('de-tan-nhiet-laptop', 'Đế tản nhiệt laptop 2 quạt', 'phu-kien-laptop', 'tecca', 'NOVA-6M', 'Quạt êm, nguồn USB-A',
 '{"phu_hop":"Laptop tới 15,6 inch","nguon":"USB-A 5V"}',
 '[{"sku":"TECCA-COOLER-2F","name":"Đen","opt":{"mau":"Đen"},"price":299000,"cost":150000}]'),
('ban-phim-co-nova-k01', 'Bàn phím cơ Nova K01 75%', 'ban-phim-chuot', 'nova-basics', 'NOVA-12M', 'Hot-swap, kết nối có dây USB-C và Bluetooth',
 '{"layout":"75%","ket_noi":["USB-C","Bluetooth 5.1"],"hot_swap":true,"he_dieu_hanh":["Windows","macOS"]}',
 '[{"sku":"NOVA-K01-WHITE-RED","name":"Trắng – Red switch","opt":{"mau":"Trắng","switch":"Red"},"price":890000,"cost":540000,"barcode":"8930000001010"},
   {"sku":"NOVA-K01-BLACK-BROWN","name":"Đen – Brown switch","opt":{"mau":"Đen","switch":"Brown"},"price":890000,"cost":540000,"barcode":"8930000001027"},
   {"sku":"NOVA-K01-PINK-RED","name":"Hồng – Red switch","opt":{"mau":"Hồng","switch":"Red"},"price":920000,"cost":560000,"barcode":"8930000001034"}]'),
('ban-phim-khong-day-slim-k2', 'Bàn phím không dây mỏng Lumio Slim K2', 'ban-phim-chuot', 'lumio', 'MFR-12M', 'Bluetooth đa thiết bị + receiver 2.4GHz',
 '{"ket_noi":["Bluetooth 5.0","2.4GHz USB-A"],"pin":"AAA x2","he_dieu_hanh":["Windows","macOS","iPadOS","Android"]}',
 '[{"sku":"LUMIO-K2-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":459000,"cost":260000},
   {"sku":"LUMIO-K2-BLK","name":"Đen","opt":{"mau":"Đen"},"price":459000,"cost":260000}]'),
('chuot-khong-day-im-lang-m1', 'Chuột không dây im lặng Lumio M1', 'ban-phim-chuot', 'lumio', 'MFR-12M', 'Click êm, receiver 2.4GHz USB-A',
 '{"ket_noi":["2.4GHz USB-A"],"dpi":"800–1600","pin":"AA x1"}',
 '[{"sku":"LUMIO-M1-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":199000,"cost":95000},
   {"sku":"LUMIO-M1-PNK","name":"Hồng","opt":{"mau":"Hồng"},"price":199000,"cost":95000},
   {"sku":"LUMIO-M1-MNT","name":"Xanh mint","opt":{"mau":"Xanh mint"},"price":199000,"cost":95000}]'),
('chuot-bluetooth-da-thiet-bi-m3', 'Chuột Bluetooth đa thiết bị Lumio M3', 'ban-phim-chuot', 'lumio', 'MFR-12M', 'Chuyển nhanh 3 thiết bị, sạc USB-C',
 '{"ket_noi":["Bluetooth 5.1"],"sac":"USB-C","he_dieu_hanh":["Windows","macOS","iPadOS","Android"]}',
 '[{"sku":"LUMIO-M3-GRY","name":"Xám","opt":{"mau":"Xám"},"price":389000,"cost":215000},
   {"sku":"LUMIO-M3-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":389000,"cost":215000}]'),
('combo-phim-chuot-km100', 'Combo bàn phím + chuột không dây KM100', 'ban-phim-chuot', 'nova-basics', 'NOVA-12M', 'Một receiver cho cả phím và chuột',
 '{"ket_noi":["2.4GHz USB-A"]}',
 '[{"sku":"NOVA-KM100-BLK","name":"Đen","opt":{"mau":"Đen"},"price":399000,"cost":220000}]'),
('keycap-pbt-pastel', 'Bộ keycap PBT pastel 108 phím', 'ban-phim-chuot', 'mochi-studio', 'NONE', 'Profile Cherry, in dye-sub',
 '{"chat_lieu":"PBT","so_phim":108,"tuong_thich":"Switch chân cắm MX"}',
 '[{"sku":"MOCHI-KEYCAP-PEACH","name":"Peach","opt":{"mau":"Peach"},"price":349000,"cost":160000},
   {"sku":"MOCHI-KEYCAP-LAV","name":"Lavender","opt":{"mau":"Lavender"},"price":349000,"cost":160000}]'),
('lot-chuot-lon-80x30', 'Lót chuột cỡ lớn 80 x 30 cm', 'desk-setup', 'deskly', 'NONE', 'Mặt vải mịn, đế cao su, viền khâu',
 '{"kich_thuoc_cm":"80 x 30","do_day_mm":3}',
 '[{"sku":"DESKLY-PAD80-MIST","name":"Xanh sương","opt":{"mau":"Xanh sương"},"price":159000,"cost":60000},
   {"sku":"DESKLY-PAD80-CRM","name":"Kem","opt":{"mau":"Kem"},"price":159000,"cost":60000},
   {"sku":"DESKLY-PAD80-LAV","name":"Lavender","opt":{"mau":"Lavender"},"price":159000,"cost":60000}]'),
('lot-chuot-da-pu-60x30', 'Lót chuột da PU 60 x 30 cm', 'desk-setup', 'deskly', 'NONE', 'Chống nước, lau sạch dễ dàng',
 '{"kich_thuoc_cm":"60 x 30","chat_lieu":"Da PU"}',
 '[{"sku":"DESKLY-PU60-BLK","name":"Đen","opt":{"mau":"Đen"},"price":189000,"cost":75000},
   {"sku":"DESKLY-PU60-BRN","name":"Nâu","opt":{"mau":"Nâu"},"price":189000,"cost":75000}]'),
('den-ban-led-chong-choi', 'Đèn bàn LED chống chói', 'desk-setup', 'deskly', 'NOVA-12M', '3 chế độ màu, nguồn USB-C',
 '{"nguon":"USB-C 5V","che_do_mau":3}',
 '[{"sku":"DESKLY-LAMP-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":459000,"cost":250000}]'),
('khay-giau-day-duoi-ban', 'Khay giấu dây dưới bàn', 'desk-setup', 'deskly', 'NONE', 'Gọn dây sạc, ổ cắm dưới mặt bàn',
 '{"kich_thuoc_cm":"40 x 12","lap_dat":"Kẹp hoặc vít"}',
 '[{"sku":"DESKLY-TRAY-BLK","name":"Đen","opt":{"mau":"Đen"},"price":149000,"cost":60000}]'),
('ke-man-hinh-go-2-tang', 'Kệ màn hình gỗ 2 tầng', 'desk-setup', 'deskly', 'NOVA-6M', 'Nâng màn hình, ngăn để đồ phía dưới',
 '{"kich_thuoc_cm":"60 x 22 x 12","chat_lieu":"Gỗ MDF phủ melamine"}',
 '[{"sku":"DESKLY-RISER-OAK","name":"Gỗ sáng","opt":{"mau":"Gỗ sáng"},"price":429000,"cost":210000},
   {"sku":"DESKLY-RISER-BLK","name":"Đen","opt":{"mau":"Đen"},"price":429000,"cost":210000}]'),
('day-dan-quan-ly-cap', 'Bộ dây dán quản lý cáp silicon (10 cái)', 'desk-setup', 'nova-basics', 'NONE', 'Giữ cáp không rơi khỏi bàn',
 '{"so_luong":10,"chat_lieu":"Silicon"}',
 '[{"sku":"NOVA-CLIP-10PK","name":"Nhiều màu","opt":{},"price":49000,"cost":15000}]'),
('tui-phu-kien-du-lich', 'Túi đựng phụ kiện công nghệ', 'tui-balo', 'mochi-studio', 'NONE', 'Nhiều ngăn cho sạc, cáp, chuột',
 '{"kich_thuoc_cm":"24 x 16 x 8","chong_nuoc":"Nhẹ"}',
 '[{"sku":"MOCHI-POUCH-MIST","name":"Xanh sương","opt":{"mau":"Xanh sương"},"price":199000,"cost":80000},
   {"sku":"MOCHI-POUCH-CRM","name":"Kem","opt":{"mau":"Kem"},"price":199000,"cost":80000}]'),
('balo-laptop-chong-nuoc', 'Balo laptop 15,6 inch chống nước', 'tui-balo', 'mochi-studio', 'NOVA-12M', 'Ngăn laptop chống sốc, cổng sạc ngoài',
 '{"phu_hop":"Laptop tới 15,6 inch","dung_tich_l":20}',
 '[{"sku":"MOCHI-BP156-GRY","name":"Xám","opt":{"mau":"Xám"},"price":589000,"cost":300000},
   {"sku":"MOCHI-BP156-BLK","name":"Đen","opt":{"mau":"Đen"},"price":589000,"cost":300000}]'),
('tai-nghe-bluetooth-h2', 'Tai nghe Bluetooth chụp tai Lumio H2', 'am-thanh', 'lumio', 'MFR-12M', 'Pin 40 giờ, gập gọn, micro đàm thoại',
 '{"ket_noi":["Bluetooth 5.3","Jack 3.5mm"],"pin_gio":40}',
 '[{"sku":"LUMIO-H2-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":690000,"cost":410000},
   {"sku":"LUMIO-H2-BLK","name":"Đen","opt":{"mau":"Đen"},"price":690000,"cost":410000}]'),
('tai-nghe-usb-c', 'Tai nghe nhét tai có dây USB-C', 'am-thanh', 'kabo', 'NOVA-6M', 'DAC tích hợp, micro, nút điều khiển',
 '{"ket_noi":["USB-C"],"micro":true}',
 '[{"sku":"KABO-EAR-USBC-WHT","name":"Trắng","opt":{"mau":"Trắng"},"price":149000,"cost":60000}]');

-- One product temporarily unavailable, one still in draft (lifecycle demo).
UPDATE seed_products SET status = 'INACTIVE' WHERE slug = 'mieng-dan-ban-phim-macbook-air';
UPDATE seed_products SET published = '2026-08-15 09:00+07'::timestamptz + (row_number_hack.rn * interval '13 hours')
FROM (SELECT slug, row_number() OVER (ORDER BY slug) AS rn FROM seed_products) row_number_hack
WHERE row_number_hack.slug = seed_products.slug;

INSERT INTO nova.products (category_id, brand_id, warranty_policy_id, name, slug, short_description, description,
                           specifications, status, published_at, created_at)
SELECT c.id, b.id, w.id, s.name, s.slug, s.short_desc,
       s.short_desc || '. Thông tin minh họa cho môi trường phát triển Nova.',
       s.specs, s.status, s.published, s.published - interval '2 days'
FROM seed_products s
JOIN nova.categories c ON c.slug = s.cat
JOIN nova.brands b ON b.slug = s.brand
LEFT JOIN nova.warranty_policies w ON w.code = s.warranty AND w.duration_months > 0;

INSERT INTO nova.products (category_id, brand_id, name, slug, short_description, specifications, status, created_at)
SELECT c.id, b.id, 'Bộ quà tặng "Góc học tập xinh" (đang soạn)', 'bo-qua-goc-hoc-tap-xinh',
       'Sản phẩm nháp, chưa mở bán', '{}', 'DRAFT', '2026-11-25 10:00+07'
FROM nova.categories c, nova.brands b WHERE c.slug = 'lifestyle-qua-tang' AND b.slug = 'nova-basics';

INSERT INTO nova.product_variants (product_id, sku, variant_name, option_values, barcode, price, cost_price,
                                   weight_grams, status, created_at)
SELECT p.id, v.sku, v.name, coalesce(v.opt, '{}'), v.barcode, v.price, v.cost,
       150 + (length(v.sku) * 13) % 600, coalesce(v.status, 'ACTIVE'), p.created_at
FROM seed_products s
JOIN nova.products p ON p.slug = s.slug
CROSS JOIN LATERAL jsonb_to_recordset(s.variants)
    AS v(sku text, name text, opt jsonb, price bigint, cost bigint, barcode text, status text);

-- A sale price example: compare_at_price shows the "before" price.
UPDATE nova.product_variants SET compare_at_price = 990000 WHERE sku IN ('NOVA-K01-WHITE-RED', 'NOVA-K01-BLACK-BROWN');

-- Images: URLs are placeholders on a CDN path (no files are downloaded in Phase 01).
INSERT INTO nova.product_images (product_id, url, alt_text, sort_order, is_primary)
SELECT p.id, '/media/products/' || p.slug || '/main.webp', p.name, 0, true FROM nova.products p;
INSERT INTO nova.product_images (product_id, variant_id, url, alt_text, sort_order)
SELECT v.product_id, v.id, '/media/products/' || p.slug || '/' || lower(v.sku) || '.webp',
       p.name || ' – ' || v.variant_name, 1
FROM nova.product_variants v JOIN nova.products p ON p.id = v.product_id
WHERE jsonb_typeof(v.option_values -> 'mau') = 'string';
