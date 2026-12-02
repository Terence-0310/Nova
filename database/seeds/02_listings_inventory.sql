-- =============================================================================
-- Seller listings on the shared master catalog + store inventory.
-- Several stores sell the same master variant at different prices; the seller SKU
-- "M1-WHITE" exists in two stores and "PD20-W" in two stores (allowed: unique per store).
-- Listings go through moderation (submitted by the store, decided by the platform).
-- =============================================================================
\set ON_ERROR_STOP on

CREATE TEMP TABLE seed_offers (store text, product_slug text, master_sku text, seller_sku text, price bigint,
                               cost bigint, qty integer, moderation text DEFAULT 'APPROVED') ON COMMIT DROP;
INSERT INTO seed_offers (store, product_slug, master_sku, seller_sku, price, cost, qty) VALUES
    ('lumio-official', 'sac-gan-65w',                    'LUMIO-GAN65-WHT',     'GAN65-W',     579000, 350000, 25),
    ('lumio-official', 'sac-gan-65w',                    'LUMIO-GAN65-BLK',     'GAN65-B',     579000, 350000, 20),
    ('lumio-official', 'sac-nhanh-20w',                  'LUMIO-PD20-WHT',      'PD20-W',      189000, 100000, 40),
    ('lumio-official', 'sac-nhanh-20w',                  'LUMIO-PD20-BLK',      'PD20-B',      189000, 100000, 30),
    ('lumio-official', 'chuot-khong-day-im-lang-m1',     'LUMIO-M1-WHT',        'M1-WHITE',    195000,  92000, 40),
    ('lumio-official', 'chuot-khong-day-im-lang-m1',     'LUMIO-M1-PNK',        'M1-PINK',     195000,  92000, 30),
    ('lumio-official', 'chuot-bluetooth-da-thiet-bi-m3', 'LUMIO-M3-GRY',        'M3-GRAY',     379000, 210000, 25),
    ('lumio-official', 'tai-nghe-bluetooth-h2',          'LUMIO-H2-WHT',        'H2-WHITE',    500000, 300000, 20),
    ('lumio-official', 'tai-nghe-bluetooth-h2',          'LUMIO-H2-BLK',        'H2-BLACK',    500000, 300000, 20),
    ('lumio-official', 'ban-phim-khong-day-slim-k2',     'LUMIO-K2-WHT',        'K2-WHITE',    449000, 255000, 20),
    ('deskly-studio',  'gia-do-laptop-nhom',             'DESKLY-LSTAND-SLV',   'LS-SILVER',   300000, 170000, 30),
    ('deskly-studio',  'gia-do-laptop-nhom',             'DESKLY-LSTAND-GRY',   'LS-GRAY',     310000, 170000, 20),
    ('deskly-studio',  'lot-chuot-lon-80x30',            'DESKLY-PAD80-MIST',   'PAD80-MIST',  149000,  58000, 35),
    ('deskly-studio',  'lot-chuot-lon-80x30',            'DESKLY-PAD80-CRM',    'PAD80-CREAM', 149000,  58000, 35),
    ('deskly-studio',  'lot-chuot-lon-80x30',            'DESKLY-PAD80-LAV',    'PAD80-LAV',   155000,  58000, 25),
    ('deskly-studio',  'den-ban-led-chong-choi',         'DESKLY-LAMP-WHT',     'LAMP-W',      449000, 245000, 15),
    ('deskly-studio',  'ke-man-hinh-go-2-tang',          'DESKLY-RISER-OAK',    'RISER-OAK',   419000, 205000, 15),
    ('deskly-studio',  'chuot-khong-day-im-lang-m1',     'LUMIO-M1-WHT',        'M1-WHITE',    185000,  95000, 20),
    ('deskly-studio',  'khay-giau-day-duoi-ban',         'DESKLY-TRAY-BLK',     'TRAY-B',      139000,  58000, 25),
    ('deskly-studio',  'gia-do-dien-thoai-nhom',         'DESKLY-PSTAND-SLV',   'PSTAND-S',    155000,  68000, 30),
    ('kabo-cable-house','cap-usb-c-100w',                'KABO-CC100-1M-BLK',   'CC100-1M',    119000,  60000, 50),
    ('kabo-cable-house','cap-usb-c-100w',                'KABO-CC100-2M-BLK',   'CC100-2M',    149000,  76000, 40),
    ('kabo-cable-house','cap-usb-c-lightning',           'KABO-CL20-1M-WHT',    'CL20-W',      139000,  68000, 30),
    ('kabo-cable-house','cap-hdmi-2-0',                  'KABO-HDMI-1M5',       'HDMI-1M5',    109000,  50000, 30),
    ('kabo-cable-house','cap-hdmi-2-0',                  'KABO-HDMI-3M',        'HDMI-3M',     159000,  72000, 20),
    ('kabo-cable-house','hub-usb-c-6in1',                'TECCA-HUB6-GRY',      'HUB6-GRAY',   529000, 325000, 15),
    ('kabo-cable-house','dau-chuyen-otg',                'KABO-OTG-2PK',        'OTG-2PK',      69000,  29000, 40),
    ('kabo-cable-house','tai-nghe-usb-c',                'KABO-EAR-USBC-WHT',   'EAR-USBC',    139000,  58000, 25),
    ('kabo-cable-house','sac-nhanh-20w',                 'LUMIO-PD20-WHT',      'PD20-W',      179000, 102000, 25),
    ('tecca-hub-shop', 'hub-usb-c-4-usb-a',              'TECCA-HUB4A-GRY',     'HUB4A',       239000, 138000, 20),
    ('tecca-hub-shop', 'de-tan-nhiet-laptop',            'TECCA-COOLER-2F',     'COOLER-2F',   289000, 148000, 15),
    ('tecca-hub-shop', 'cap-usb-c-hdmi',                 'TECCA-C2HDMI-1M8',    'C2HDMI',      269000, 148000, 15);
INSERT INTO seed_offers (store, product_slug, master_sku, seller_sku, price, cost, qty, moderation) VALUES
    ('lumio-official', 'de-sac-khong-day-15w',           'LUMIO-QI15-WHT',      'QI15',        339000, 188000, 10, 'PENDING_REVIEW'),
    ('deskly-studio',  'keycap-pbt-pastel',              'MOCHI-KEYCAP-PEACH',  'KEYCAP-PEACH',339000, 158000, 10, 'REJECTED');

DO $$
DECLARE
    o record;
    v_listing bigint;
    v_owner bigint;
    v_admin bigint := nova_sim.user_id('admin@nova.example.com');
BEGIN
    FOR o IN SELECT DISTINCT ON (store, product_slug) store, product_slug, moderation FROM seed_offers ORDER BY store, product_slug LOOP
        SELECT se.owner_user_id INTO v_owner FROM nova.stores s JOIN nova.sellers se ON se.id = s.seller_id WHERE s.slug = o.store;
        PERFORM nova_sim.set_actor(v_owner);
        INSERT INTO nova.product_listings (store_id, product_id, handling_days, created_at)
        SELECT nova_sim.store_id(o.store), p.id, 1, '2026-10-28 09:00+07' FROM nova.products p WHERE p.slug = o.product_slug
        RETURNING id INTO v_listing;
        INSERT INTO nova.listing_variants (store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd, cost_price_vnd, created_at)
        SELECT nova_sim.store_id(o.store), v_listing, pv.product_id, pv.id, so.seller_sku, so.price, so.cost, '2026-10-28 09:00+07'
        FROM seed_offers so JOIN nova.product_variants pv ON pv.sku = so.master_sku
        WHERE so.store = o.store AND so.product_slug = o.product_slug;
        UPDATE nova.product_listings SET moderation_status = 'PENDING_REVIEW' WHERE id = v_listing;   -- store submits
        IF o.moderation IN ('APPROVED', 'REJECTED') THEN
            PERFORM nova_sim.set_actor(v_admin);                                                       -- Nova decides
            UPDATE nova.product_listings
               SET moderation_status = o.moderation,
                   moderation_note = CASE WHEN o.moderation = 'REJECTED' THEN 'Ảnh sản phẩm không đúng mẫu trong catalog chuẩn' END
             WHERE id = v_listing;
        END IF;
    END LOOP;
END $$;

-- ---------------------------------------------------------------- warehouses + opening stock
INSERT INTO nova.warehouses (store_id, code, name, province, ward, address_line, created_at)
SELECT s.id, 'WH-1', 'Kho ' || s.name || ' (minh họa)', 'Thành phố Hồ Chí Minh', 'Phường Gia Định', 'Kho minh họa', '2026-10-28 08:00+07'
FROM nova.stores s WHERE s.slug IN ('lumio-official', 'deskly-studio', 'kabo-cable-house', 'tecca-hub-shop');

DO $$
DECLARE
    s record;
    v_receipt bigint;
BEGIN
    FOR s IN SELECT st.id, st.slug, se.owner_user_id FROM nova.stores st JOIN nova.sellers se ON se.id = st.seller_id
             WHERE st.slug IN ('lumio-official', 'deskly-studio', 'kabo-cable-house', 'tecca-hub-shop') ORDER BY st.id LOOP
        PERFORM nova_sim.set_actor(s.owner_user_id);
        INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name, supplier_invoice_no, note, created_at)
        SELECT w.id, 'Nhà cung cấp của ' || s.slug || ' (minh họa)', 'HD-' || upper(left(s.slug, 4)) || '-01', 'Nhập hàng mở shop', '2026-10-29 09:00+07'
        FROM nova.warehouses w WHERE w.store_id = s.id
        RETURNING id INTO v_receipt;
        INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, listing_variant_id, quantity, unit_cost)
        SELECT v_receipt, 0, lv.id, so.qty, so.cost
        FROM seed_offers so JOIN nova.listing_variants lv ON lv.store_id = s.id AND lv.seller_sku = so.seller_sku
        WHERE so.store = s.slug ORDER BY lv.id;
        UPDATE nova.purchase_receipts SET status = 'POSTED', received_at = '2026-10-30 10:00+07', posted_at = '2026-10-30 11:00+07'
         WHERE id = v_receipt;
    END LOOP;
END $$;
