# Assumptions & Open Questions — Nova v3.0 Marketplace

## 1. Giả định đã dùng khi thiết kế (cần xác nhận kinh doanh)

| # | Giả định | Ảnh hưởng nếu sai |
|---|---|---|
| A1 | Nova thu hộ toàn bộ tiền khách (kể cả COD) rồi chi trả cho nhà bán theo kỳ | Nếu nhà bán tự thu COD: allocation/ledger phải đổi chiều |
| A2 | Hoa hồng tính trên giá hàng sau giảm giá do shop chịu, **không** trên phí giao; làm tròn xuống (floor) | Đổi công thức → migration mới cho CHECK + hàm |
| A3 | Phí giao thuộc nhà bán (được ghi vào SALE_CREDIT) | Nếu Nova giữ phí giao: tách bút toán |
| A4 | Thời gian giữ tiền mặc định 7 ngày sau giao (`stores.payout_hold_days`) | Chỉ là cấu hình |
| A5 | MVP: một SKU không bán được → hủy cả checkout | Checkout từng phần = thay đổi backend, schema đã hỗ trợ |
| A6 | Một listing / (shop, sản phẩm); một shop / nhà bán ở UI | Bỏ UNIQUE bằng migration |
| A7 | Kết luận Nova Fit thuộc về biến thể chuẩn, áp dụng cho mọi shop | Nếu shop bán hàng khác phiên bản: phải tạo biến thể chuẩn riêng |
| A8 | Dữ liệu v2 là hàng do Nova tự bán → không có hoa hồng/công nợ | Đúng theo thực tế v2 |
| A9 | Số dư âm của nhà bán chỉ mang sang kỳ sau, không thu hồi | Cần chính sách thu hồi |
| A10 | Chi trả là mô phỏng; không có thông tin tài khoản ngân hàng | Tích hợp thật cần KYC + đối tác |
| A11 | Giờ nghiệp vụ Asia/Ho_Chi_Minh; lưu UTC | — |

## 2. Sai lệch tên so với blueprint (có chủ đích, xem ADR)

| Blueprint v3.0 | Schema thực tế | Lý do |
|---|---|---|
| `compatibility_rules` | `variant_compatibilities` | Giữ bảng v2 đã có dữ liệu và test (ADR-007) |
| `saved_devices` | `customer_devices` | như trên |
| `warranty_snapshots` | `warranty_records` + snapshot trên `order_items` | như trên |
| `ticket_events` | `support_ticket_messages` (loại STATUS_CHANGE/SYSTEM) | như trên |
| `delta_reserved` trên movements | Giữ hàng qua `inventory_reservations` (bộ đếm `reserved`) | ADR-005, ADR-008 |
| Trạng thái đơn cha tự cập nhật | Dẫn xuất bằng trigger, app không UPDATE | ADR-009 |

## 3. Câu hỏi mở

1. Thuế TMĐT và nghĩa vụ khấu trừ thay cho hộ/cá nhân kinh doanh trên sàn.
2. Voucher: shop chịu hay nền tảng chịu; ảnh hưởng tới cơ sở tính hoa hồng.
3. Chính sách đổi trả: thời hạn, ai chịu phí giao chiều về.
4. Ngưỡng tối thiểu để chi trả; tần suất kỳ đối soát (15 ngày trong demo).
5. Thời hạn lưu trữ dữ liệu tài chính và giấy tờ nhà bán.
