# Future Expansion — Nova v3.0 Marketplace

Chỉ làm khi có nhu cầu/bằng chứng. Mỗi mục ghi rõ điểm mở rộng đã có sẵn trong schema.

| Hạng mục | Điểm mở rộng hiện có | Điều kiện kích hoạt |
|---|---|---|
| Nhiều shop / nhà bán | `stores.seller_id` là N–1 | Nhà bán thật yêu cầu nhiều thương hiệu |
| Voucher marketplace (shop chịu / nền tảng chịu) | `vouchers`, `order_discounts` (legacy) giữ lại; `seller_orders.discount_amount` đã có | Thiết kế chính sách khuyến mãi + phân bổ chi phí vào ledger |
| Checkout từng phần | Đơn con độc lập đã sẵn | Khi tỷ lệ checkout lỗi do một SKU đáng kể |
| Hoa hồng theo danh mục / phí cố định / phí thanh toán | `commission_rules.scope` (CHECK mở rộng được), `commission_records` snapshot | Chính sách thương mại được phê duyệt |
| Thuế TMĐT (khấu trừ cho hộ/cá nhân), hóa đơn điện tử | `sellers.business_type`, ledger `ADJUSTMENT` | Tư vấn pháp lý/kế toán |
| Chi trả thật | `payouts` (idempotency key, external_ref) | Hợp tác trung gian thanh toán được cấp phép; KYC tài khoản nhận lưu ở kho bảo mật |
| Thu hồi số dư âm của nhà bán | Ledger mang số âm sang kỳ sau | Chính sách thu hồi được phê duyệt |
| Phí giao theo đơn vị vận chuyển | `shipments` theo đơn con, `seller_orders.shipping_fee_amount` | Tích hợp GHN/GHTK… |
| Row Level Security | Actor GUC `nova.actor_user_id` đã có | API cho bên thứ ba hoặc yêu cầu audit (ADR-006) |
| Contract cấu trúc deprecated | Danh sách + điều kiện trong `marketplace-migration-report.md` §6 | Backend không còn đọc cấu trúc cũ |
| Bảng tổng hợp báo cáo theo ngày | Ledger có index thời gian (V032) | Báo cáo back-office > 200 ms ở dữ liệu thật |
| Read replica cho báo cáo | Role `nova_readonly` tách sẵn | Tải báo cáo ảnh hưởng giao dịch |
| Partitioning ledger / movements theo thời gian | PK `bigint`, mọi truy vấn có điều kiện thời gian hoặc store | Hàng chục triệu dòng; **chưa cần** |
| Tìm kiếm nâng cao | GIN trigram hiện tại | Cần xếp hạng/đồng nghĩa → OpenSearch (chưa cần) |
| Đánh giá shop | `product_reviews` theo dòng đơn (đã biết shop) | Yêu cầu sản phẩm |
| Chat khách – shop | `support_tickets` có store | Nhu cầu realtime |
