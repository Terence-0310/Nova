-- =============================================================================
-- Marketplace actors. ALL people and businesses are FICTIONAL (example.com e-mails,
-- made-up phone numbers, no tax codes, no real documents: verification references
-- are demo:// placeholders). Demo password (dev only): NovaDemo@2026.
-- Onboarding goes through the real flow: seller PENDING → verification APPROVED by
-- a platform admin → seller APPROVED → store ACTIVE → owner membership.
-- =============================================================================
\set ON_ERROR_STOP on
\set demo_hash '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e'

INSERT INTO nova.users (email, phone, password_hash, full_name, status, email_verified_at, created_at) VALUES
    ('owner.lumio@shop.example.com',   '0933100001', :'demo_hash', 'Hồ Gia Lumi',      'ACTIVE', '2026-10-20 09:00+07', '2026-10-20 09:00+07'),
    ('owner.deskly@shop.example.com',  '0933100002', :'demo_hash', 'Trương Bàn Đẹp',   'ACTIVE', '2026-10-21 09:00+07', '2026-10-21 09:00+07'),
    ('owner.kabo@shop.example.com',    '0933100003', :'demo_hash', 'Mạc Cáp Bền',      'ACTIVE', '2026-10-22 09:00+07', '2026-10-22 09:00+07'),
    ('owner.tecca@shop.example.com',   '0933100004', :'demo_hash', 'Ông Hub Tê',       'ACTIVE', '2026-10-23 09:00+07', '2026-10-23 09:00+07'),
    ('owner.mochi@shop.example.com',   '0933100005', :'demo_hash', 'Lạc Quà Xinh',     'ACTIVE', '2026-11-25 09:00+07', '2026-11-25 09:00+07'),
    ('staff.lumio.cskh@shop.example.com','0933100006', :'demo_hash', 'Phí Đơn Nhanh',   'ACTIVE', '2026-10-25 09:00+07', '2026-10-25 09:00+07'),
    ('staff.deskly.kho@shop.example.com','0933100007', :'demo_hash', 'Kha Kho Gọn',     'ACTIVE', '2026-10-25 09:00+07', '2026-10-25 09:00+07');
INSERT INTO nova.user_roles (user_id, role_id)
SELECT u.id, r.id FROM nova.users u JOIN nova.roles r ON r.code = 'CUSTOMER' WHERE u.email LIKE '%@shop.example.com';
INSERT INTO nova.addresses (user_id, recipient_name, recipient_phone, province, ward, address_line, is_default)
SELECT id, full_name, phone, 'Thành phố Hồ Chí Minh', 'Phường Bình Thạnh', 'Địa chỉ minh họa của chủ shop', true
FROM nova.users WHERE email LIKE '%@shop.example.com';

-- ---------------------------------------------------------------- sellers (each owner applies)
DO $$
DECLARE
    r record;
    v_seller bigint;
BEGIN
    FOR r IN SELECT * FROM (VALUES
        ('owner.lumio@shop.example.com',  'Công ty TNHH Phụ kiện Lumio (hư cấu)', 'COMPANY',            'hello@lumio.example.com',  'BUSINESS_LICENSE',  '2026-10-20 10:00+07'),
        ('owner.deskly@shop.example.com', 'Hộ kinh doanh Deskly Studio (hư cấu)', 'HOUSEHOLD_BUSINESS', 'deskly@shop.example.com',  'HOUSEHOLD_LICENSE', '2026-10-21 10:00+07'),
        ('owner.kabo@shop.example.com',   'Mạc Cáp Bền (cá nhân, hư cấu)',        'INDIVIDUAL',         'kabo@shop.example.com',    'NATIONAL_ID',       '2026-10-22 10:00+07'),
        ('owner.tecca@shop.example.com',  'Ông Hub Tê (cá nhân, hư cấu)',         'INDIVIDUAL',         'tecca@shop.example.com',   'NATIONAL_ID',       '2026-10-23 10:00+07'),
        ('owner.mochi@shop.example.com',  'Lạc Quà Xinh (cá nhân, hư cấu)',       'INDIVIDUAL',         'mochi@shop.example.com',   'NATIONAL_ID',       '2026-11-25 10:00+07')
    ) AS x(owner, legal, btype, mail, doc, at)
    LOOP
        PERFORM nova_sim.set_actor(nova_sim.user_id(r.owner));
        INSERT INTO nova.sellers (owner_user_id, legal_name, business_type, contact_email, created_at)
        VALUES (nova_sim.user_id(r.owner), r.legal, r.btype, r.mail, r.at::timestamptz) RETURNING id INTO v_seller;
        INSERT INTO nova.seller_verifications (seller_id, document_type, document_reference, submitted_at)
        VALUES (v_seller, r.doc, 'demo://verification/' || v_seller || '/' || lower(r.doc), r.at::timestamptz);
    END LOOP;
END $$;

-- Platform admin reviews: four approved, Mochi still pending.
SELECT nova_sim.set_actor(nova_sim.user_id('admin@nova.example.com'));
UPDATE nova.seller_verifications v SET status = 'APPROVED', reviewed_at = s.created_at + interval '1 day'
  FROM nova.sellers s WHERE s.id = v.seller_id AND s.legal_name NOT LIKE 'Lạc Quà Xinh%';
UPDATE nova.sellers SET status = 'APPROVED', approved_at = created_at + interval '1 day'
 WHERE NOT is_platform_operated AND legal_name NOT LIKE 'Lạc Quà Xinh%';

-- ---------------------------------------------------------------- stores
INSERT INTO nova.stores (seller_id, name, slug, description, province, payout_hold_days, created_at)
SELECT s.id, x.name, x.slug, x.descr, 'Thành phố Hồ Chí Minh', 7, s.created_at + interval '1 day'
FROM (VALUES
    ('Công ty TNHH Phụ kiện Lumio%', 'Lumio Official',   'lumio-official',   'Gian hàng chính hãng Lumio (hư cấu): sạc, chuột, bàn phím, tai nghe'),
    ('Hộ kinh doanh Deskly%',        'Deskly Studio',    'deskly-studio',    'Desk setup tông pastel: giá đỡ, lót chuột, đèn bàn'),
    ('Mạc Cáp Bền%',                 'Kabo Cable House', 'kabo-cable-house', 'Cáp, hub, đầu chuyển kiểm tra kỹ trước khi giao'),
    ('Ông Hub Tê%',                  'Tecca Hub Shop',   'tecca-hub-shop',   'Hub và phụ kiện laptop'),
    ('Lạc Quà Xinh%',                'Mochi Gift Corner','mochi-gift-corner','Quà tặng công nghệ dễ thương (đang chờ duyệt)')
) AS x(legal, name, slug, descr)
JOIN nova.sellers s ON s.legal_name LIKE x.legal;
UPDATE nova.stores SET status = 'ACTIVE', approved_at = created_at + interval '6 hours'
 WHERE slug IN ('lumio-official', 'deskly-studio', 'kabo-cable-house', 'tecca-hub-shop');

-- Owners (created by the platform when the store is approved) and invited staff.
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_listings, can_manage_inventory, can_manage_orders,
                                can_view_finance, can_manage_members, joined_at)
SELECT st.id, se.owner_user_id, 'OWNER', 'ACTIVE', true, true, true, true, true, st.created_at
FROM nova.stores st JOIN nova.sellers se ON se.id = st.seller_id WHERE NOT se.is_platform_operated;

SELECT nova_sim.set_actor(nova_sim.user_id('owner.lumio@shop.example.com'));
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_orders, joined_at)
VALUES (nova_sim.store_id('lumio-official'), nova_sim.user_id('staff.lumio.cskh@shop.example.com'), 'STAFF', 'ACTIVE', true, '2026-10-26 09:00+07');
SELECT nova_sim.set_actor(nova_sim.user_id('owner.deskly@shop.example.com'));
INSERT INTO nova.store_members (store_id, user_id, role, status, can_manage_inventory, joined_at)
VALUES (nova_sim.store_id('deskly-studio'), nova_sim.user_id('staff.deskly.kho@shop.example.com'), 'STAFF', 'ACTIVE', true, '2026-10-26 09:00+07');

-- Commission policy (configuration for the demo, not hard-coded): 6% platform default,
-- Deskly gets a 5% store-specific promotional rate from 20.11.2026.
SELECT nova_sim.set_actor(nova_sim.user_id('admin@nova.example.com'));
INSERT INTO nova.commission_rules (rule_code, scope, store_id, rate_bps, effective_from, effective_to, status, note, created_by) VALUES
    ('COMM-DEFAULT-2026', 'PLATFORM_DEFAULT', NULL, 600, '2026-11-01 00:00+07', NULL, 'ACTIVE',
     'Mức minh họa 6% trên giá hàng sau giảm giá do shop tài trợ; không tính phí giao', nova.current_actor_id()),
    ('COMM-DESKLY-PROMO', 'STORE', nova_sim.store_id('deskly-studio'), 500, '2026-11-20 00:00+07', '2027-01-01 00:00+07', 'ACTIVE',
     'Ưu đãi gian hàng mới (minh họa)', nova.current_actor_id()),
    ('COMM-DRAFT-2027', 'PLATFORM_DEFAULT', NULL, 650, '2027-01-01 00:00+07', NULL, 'DRAFT',
     'Bản nháp chính sách 2027 (chưa áp dụng)', nova.current_actor_id());
