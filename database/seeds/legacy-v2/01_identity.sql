-- =============================================================================
-- Demo identities. ALL PEOPLE ARE FICTIONAL. Emails use the reserved example.com
-- domain; phone numbers are made up. Demo password for every account (dev only):
-- NovaDemo@2026  (stored as bcrypt hash).
-- =============================================================================
\set ON_ERROR_STOP on
\set demo_hash '$2a$10$rT8N5yu.jIptlZnX3f5eAuBVXpYBboCFBybFLTw8wOnU/H3ctQE7e'

INSERT INTO nova.users (email, phone, password_hash, full_name, status, email_verified_at, created_at)
VALUES
    ('admin@nova.example.com',  '0900000001', :'demo_hash', 'Quản trị Nova',        'ACTIVE', '2026-08-01 08:00+07', '2026-08-01 08:00+07'),
    ('staff.kho@nova.example.com', '0900000002', :'demo_hash', 'Trần Minh Kho',     'ACTIVE', '2026-08-01 08:10+07', '2026-08-01 08:10+07'),
    ('staff.cskh@nova.example.com','0900000003', :'demo_hash', 'Lê Thu Hỗ Trợ',     'ACTIVE', '2026-08-01 08:20+07', '2026-08-01 08:20+07'),
    ('staff.donhang@nova.example.com','0900000004', :'demo_hash', 'Phạm Quốc Đơn', 'ACTIVE', '2026-08-01 08:30+07', '2026-08-01 08:30+07');

INSERT INTO nova.user_roles (user_id, role_id)
SELECT u.id, r.id FROM nova.users u JOIN nova.roles r ON r.code = 'ADMIN' WHERE u.email = 'admin@nova.example.com'
UNION ALL
SELECT u.id, r.id FROM nova.users u JOIN nova.roles r ON r.code = 'STAFF' WHERE u.email LIKE 'staff.%';

-- 24 fictional customers (sinh viên / người mới đi làm).
INSERT INTO nova.users (email, phone, password_hash, full_name, date_of_birth, status, email_verified_at,
                        marketing_opt_in, created_at)
SELECT c.email, c.phone, :'demo_hash', c.full_name, c.dob::date,
       CASE WHEN c.n = 24 THEN 'PENDING_VERIFICATION' WHEN c.n = 23 THEN 'LOCKED' ELSE 'ACTIVE' END,
       CASE WHEN c.n = 24 THEN NULL ELSE c.joined::timestamptz + interval '10 minutes' END,
       c.n % 3 = 0,
       c.joined::timestamptz
FROM (VALUES
    ( 1, 'an.nguyen@example.com',     '0912000001', 'Nguyễn Hoài An',     '2005-03-14', '2026-08-20 19:00+07'),
    ( 2, 'binh.tran@example.com',     '0912000002', 'Trần Gia Bình',      '2004-11-02', '2026-08-21 20:15+07'),
    ( 3, 'chi.le@example.com',        '0912000003', 'Lê Bảo Chi',         '2006-01-25', '2026-08-22 21:30+07'),
    ( 4, 'dung.pham@example.com',     '0912000004', 'Phạm Tiến Dũng',     '2001-07-09', '2026-08-23 09:45+07'),
    ( 5, 'giang.hoang@example.com',   '0912000005', 'Hoàng Thu Giang',    '2003-05-30', '2026-08-25 12:00+07'),
    ( 6, 'hieu.vo@example.com',       '0912000006', 'Võ Minh Hiếu',       '2000-12-12', '2026-08-26 18:20+07'),
    ( 7, 'khanh.dang@example.com',    '0912000007', 'Đặng Ngọc Khánh',    '2005-09-17', '2026-08-28 22:05+07'),
    ( 8, 'lam.bui@example.com',       '0912000008', 'Bùi Tùng Lâm',       '2002-02-28', '2026-09-01 08:30+07'),
    ( 9, 'mai.do@example.com',        '0912000009', 'Đỗ Thanh Mai',       '2004-04-04', '2026-09-02 10:10+07'),
    (10, 'nam.ngo@example.com',       '0912000010', 'Ngô Hải Nam',        '1999-10-21', '2026-09-03 13:40+07'),
    (11, 'oanh.duong@example.com',    '0912000011', 'Dương Kim Oanh',     '2006-06-06', '2026-09-05 16:00+07'),
    (12, 'phuc.ly@example.com',       '0912000012', 'Lý Hồng Phúc',       '2003-08-15', '2026-09-07 19:25+07'),
    (13, 'quynh.vu@example.com',      '0912000013', 'Vũ Như Quỳnh',       '2005-12-01', '2026-09-10 20:50+07'),
    (14, 'son.trinh@example.com',     '0912000014', 'Trịnh Thái Sơn',     '2001-03-03', '2026-09-12 07:15+07'),
    (15, 'thao.mai@example.com',      '0912000015', 'Mai Phương Thảo',    '2004-07-27', '2026-09-15 11:35+07'),
    (16, 'uyen.ha@example.com',       '0912000016', 'Hà Tú Uyên',         '2006-02-19', '2026-09-18 14:45+07'),
    (17, 'vinh.ta@example.com',       '0912000017', 'Tạ Quang Vinh',      '2000-05-23', '2026-09-20 17:05+07'),
    (18, 'xuan.cao@example.com',      '0912000018', 'Cao Thanh Xuân',     '2002-09-09', '2026-09-24 21:10+07'),
    (19, 'yen.lam@example.com',       '0912000019', 'Lâm Hải Yến',        '2005-11-11', '2026-09-28 09:00+07'),
    (20, 'duc.phan@example.com',      '0912000020', 'Phan Anh Đức',       '1998-01-30', '2026-10-02 12:30+07'),
    (21, 'ha.kieu@example.com',       '0912000021', 'Kiều Ngân Hà',       '2003-03-21', '2026-10-08 15:55+07'),
    (22, 'tuan.luong@example.com',    '0912000022', 'Lương Minh Tuấn',    '2001-06-16', '2026-10-15 19:40+07'),
    (23, 'locked.user@example.com',   '0912000023', 'Tài khoản Bị Khóa',  '2004-10-10', '2026-10-20 10:00+07'),
    (24, 'new.user@example.com',      '0912000024', 'Người dùng Chưa Xác Minh', '2006-12-24', '2026-11-28 23:00+07')
) AS c(n, email, phone, full_name, dob, joined);

UPDATE nova.users SET failed_login_attempts = 5, locked_until = '2026-12-31 00:00+07'
 WHERE email = 'locked.user@example.com';

INSERT INTO nova.user_roles (user_id, role_id)
SELECT u.id, r.id FROM nova.users u CROSS JOIN nova.roles r
WHERE r.code = 'CUSTOMER' AND u.email LIKE '%@example.com' AND u.email NOT LIKE '%@nova.example.com';

-- Addresses (2025 two-level administrative units: province → ward). One default each.
INSERT INTO nova.addresses (user_id, label, recipient_name, recipient_phone, province, ward, address_line, is_default, created_at)
SELECT u.id, 'Nhà', u.full_name, u.phone, 'Thành phố Hồ Chí Minh',
       (ARRAY['Phường Sài Gòn', 'Phường Bến Thành', 'Phường Tân Định', 'Phường Gia Định', 'Phường Bình Thạnh',
              'Phường Phú Nhuận', 'Phường Tân Sơn Nhất', 'Phường Bảy Hiền', 'Phường Thủ Đức', 'Phường Linh Xuân',
              'Phường Tăng Nhơn Phú', 'Phường Hiệp Bình', 'Phường An Khánh', 'Phường Long Trường'])[1 + (u.id % 14)::int],
       (10 + u.id * 7) || ' Đường Số ' || (u.id % 30 + 1) || ' (địa chỉ minh họa)',
       true, u.created_at
FROM nova.users u
JOIN nova.user_roles ur ON ur.user_id = u.id JOIN nova.roles r ON r.id = ur.role_id AND r.code = 'CUSTOMER';

-- A few customers also keep a second (non-default) address, e.g. dormitory / office.
INSERT INTO nova.addresses (user_id, label, recipient_name, recipient_phone, province, ward, address_line, is_default, created_at)
SELECT u.id, CASE WHEN u.id % 2 = 0 THEN 'Ký túc xá' ELSE 'Công ty' END, u.full_name, u.phone,
       'Thành phố Hồ Chí Minh', 'Phường Linh Xuân', 'Khu ký túc xá minh họa, tòa ' || chr(65 + (u.id % 5)::int), false, u.created_at
FROM nova.users u
WHERE u.email IN ('an.nguyen@example.com', 'binh.tran@example.com', 'mai.do@example.com', 'nam.ngo@example.com', 'thao.mai@example.com');

-- One soft-deleted address (customer removed it) to show the lifecycle.
UPDATE nova.addresses SET deleted_at = '2026-10-01 10:00+07'
WHERE id = (SELECT min(id) FROM nova.addresses WHERE NOT is_default);
