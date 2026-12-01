-- =============================================================================
-- V018 — Reference data required in EVERY environment (dev, test, production).
-- This is configuration, not demo data. Demo data lives in database/seeds/.
-- =============================================================================

INSERT INTO nova.roles (code, name, description) VALUES
    ('CUSTOMER', 'Khách hàng', 'Mua hàng, quản lý đơn, giỏ, địa chỉ, thiết bị, yêu cầu hậu mãi của chính mình'),
    ('STAFF',    'Nhân viên',  'Xử lý nghiệp vụ được cấp quyền: đơn hàng, kho, hỗ trợ, kiểm duyệt'),
    ('ADMIN',    'Quản trị',   'Toàn quyền quản trị cửa hàng, người dùng và cấu hình');

INSERT INTO nova.permissions (code, description) VALUES
    ('catalog.manage',          'Tạo/sửa danh mục, thương hiệu, sản phẩm, SKU, giá'),
    ('compatibility.verify',    'Ghi nhận và xác minh dữ liệu tương thích Nova Fit'),
    ('inventory.receive',       'Lập và ghi sổ phiếu nhập kho'),
    ('inventory.adjust',        'Điều chỉnh tồn kho có lý do'),
    ('order.view_all',          'Xem mọi đơn hàng'),
    ('order.update_status',     'Chuyển trạng thái đơn hàng'),
    ('order.cancel',            'Hủy đơn hàng'),
    ('shipment.manage',         'Tạo và cập nhật vận đơn'),
    ('payment.reconcile',       'Đối soát, xác nhận thanh toán COD/chuyển khoản'),
    ('refund.create',           'Tạo yêu cầu hoàn tiền'),
    ('refund.approve',          'Duyệt/hoàn tất hoàn tiền'),
    ('voucher.manage',          'Tạo/sửa voucher'),
    ('bundle.manage',           'Cấu hình combo và bộ sưu tập Nova Picks'),
    ('support.handle',          'Xử lý ticket hỗ trợ, đổi trả, bảo hành'),
    ('review.moderate',         'Kiểm duyệt đánh giá'),
    ('report.view',             'Xem báo cáo doanh thu, tồn kho'),
    ('user.manage',             'Quản lý tài khoản và phân quyền'),
    ('audit.view',              'Xem nhật ký kiểm toán');

-- STAFF: daily operations. ADMIN: everything. CUSTOMER: no back-office permission.
INSERT INTO nova.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM nova.roles r CROSS JOIN nova.permissions p
WHERE r.code = 'ADMIN'
   OR (r.code = 'STAFF' AND p.code IN ('compatibility.verify', 'inventory.receive', 'order.view_all',
        'order.update_status', 'order.cancel', 'shipment.manage', 'payment.reconcile', 'refund.create',
        'support.handle', 'review.moderate'));

INSERT INTO nova.device_types (code, name) VALUES
    ('PHONE',   'Điện thoại'),
    ('TABLET',  'Máy tính bảng'),
    ('LAPTOP',  'Laptop'),
    ('DESKTOP', 'Máy tính để bàn'),
    ('MONITOR', 'Màn hình');

INSERT INTO nova.compatibility_standards (code, name, kind, description) VALUES
    ('USB_A',          'USB-A',                    'PORT',     'Cổng USB Type-A'),
    ('USB_C',          'USB-C',                    'PORT',     'Cổng USB Type-C (không đồng nghĩa hỗ trợ xuất hình/sạc)'),
    ('USB_C_DP_ALT',   'USB-C DisplayPort Alt Mode','PORT',    'USB-C có xuất hình ảnh'),
    ('THUNDERBOLT',    'Thunderbolt 3/4/USB4',     'PORT',     'Cổng Thunderbolt/USB4'),
    ('LIGHTNING',      'Lightning',                'PORT',     'Cổng Lightning của Apple'),
    ('HDMI',           'HDMI',                     'PORT',     'Cổng HDMI full-size'),
    ('DISPLAYPORT',    'DisplayPort',              'PORT',     'Cổng DisplayPort full-size'),
    ('AUDIO_3_5',      'Jack 3.5mm',               'PORT',     'Cổng âm thanh 3.5mm'),
    ('BLUETOOTH_5',    'Bluetooth 5.x',            'WIRELESS', 'Bluetooth 5.0 trở lên'),
    ('WIFI_2_4_DONGLE','USB receiver 2.4GHz',      'WIRELESS', 'Đầu thu không dây 2.4GHz qua USB-A'),
    ('USB_PD',         'USB Power Delivery',       'CHARGING', 'Sạc nhanh chuẩn USB PD'),
    ('QI',             'Sạc không dây Qi/Qi2',     'CHARGING', 'Sạc không dây chuẩn Qi'),
    ('MAGSAFE',        'MagSafe (iPhone)',         'CHARGING', 'Nam châm MagSafe cho iPhone'),
    ('OS_WINDOWS',     'Windows',                  'OS',       'Hệ điều hành Windows'),
    ('OS_MACOS',       'macOS',                    'OS',       'Hệ điều hành macOS'),
    ('OS_IOS',         'iOS/iPadOS',               'OS',       'Hệ điều hành iOS/iPadOS'),
    ('OS_ANDROID',     'Android',                  'OS',       'Hệ điều hành Android'),
    ('LAPTOP_13_14',   'Laptop 13–14 inch',        'SIZE',     'Kích thước laptop 13–14 inch'),
    ('LAPTOP_15_16',   'Laptop 15–16 inch',        'SIZE',     'Kích thước laptop 15–16 inch');

INSERT INTO nova.usage_scenarios (code, name, description, sort_order) VALUES
    ('STUDY_DESK',  'Góc học tập',        'Setup bàn học gọn gàng, đủ dùng cho sinh viên', 1),
    ('REMOTE_WORK', 'Làm việc',           'Setup làm việc tại nhà/văn phòng cho người mới đi làm', 2),
    ('ON_THE_GO',   'Di chuyển',          'Phụ kiện mang theo khi đi học, đi làm, du lịch', 3),
    ('GIFT',        'Quà tặng',           'Quà nhỏ, đẹp, dễ dùng', 4),
    ('LAPTOP_KIT',  'Phụ kiện laptop',    'Bộ phụ kiện cơ bản cho laptop mới', 5);
