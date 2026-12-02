> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Hướng mở rộng (chỉ định hướng — chưa triển khai)

Nguyên tắc: chỉ mở rộng khi có **tín hiệu nghiệp vụ** (trigger). Mọi thay đổi đi bằng migration mới, theo kiểu expand → migrate → contract.

| Tính năng | Trigger để triển khai | Module ảnh hưởng | Thay đổi schema dự kiến | Migration strategy | Rủi ro | Lý do chưa làm |
|---|---|---|---|---|---|---|
| **Nhiều kho** | Mở kho thứ 2 / giao liên tỉnh chậm | Inventory, Orders | Không đổi bảng (đã có `warehouse_id`); thêm movement `TRANSFER_OUT/IN` + `stock_transfers`; quy tắc chọn kho khi giữ hàng | Thêm giá trị CHECK, bảng mới; backend chọn kho | Giữ hàng chia nhiều kho, vận đơn tách | MVP 1 kho |
| **Nhiều phương thức thanh toán** | Tích hợp VNPay/MoMo/ZaloPay thật | Payment | Thêm giá trị `method`, bảng `payment_provider_configs` (không lưu secret) | Mở rộng CHECK; webhook dùng inbox sẵn có | Đối soát, phí giao dịch | Cần hợp đồng, đối soát (blueprint) |
| **Nhiều đơn vị vận chuyển / nhiều kiện** | Đơn lớn tách kiện; API GHN/GHTK | Shipping | Bỏ `shipments_one_active_per_order_uk`; thêm `shipment_items (shipment_id, order_item_id, quantity)`; bảng mã hành chính chuẩn cho API | Thêm bảng, backfill 1 kiện = toàn đơn | Trạng thái đơn khi giao một phần | Chưa có nhu cầu |
| **Nhiều danh mục / loại biến thể** | > 200 SKU, cần lọc theo thuộc tính | Catalog | `product_options`, `product_option_values`, `variant_option_values` thay `option_values` JSONB; GIN trên specs nếu lọc JSONB | Tạo bảng, backfill từ JSONB, giữ JSONB làm cache rồi bỏ | Đồng bộ hai nguồn trong giai đoạn chuyển | Danh mục nhỏ (20–30 SKU) |
| **Quản lý nhà cung cấp** | ≥ 3 nhà cung cấp, công nợ | Inventory | `suppliers`, `purchase_receipts.supplier_id` (giữ `supplier_name` làm snapshot), `supplier_payments` | Thêm cột NULL → backfill → NOT NULL | Trùng tên nhà cung cấp | Blueprint: text đủ cho pilot |
| **Khách hàng thân thiết** | Tỷ lệ mua lại đủ lớn | Identity, Orders | `loyalty_accounts`, `loyalty_ledger` (sổ điểm chỉ thêm, cùng mẫu sổ kho) | Bảng mới | Phức tạp hóa giá; luật khuyến mãi | Đặc tả: "không điểm thưởng phức tạp" |
| **Giá vốn chính xác** (bình quân gia quyền/FIFO) | Giá nhập biến động > 5% | Inventory, Reporting | `inventory_cost_layers` hoặc `moving_average_cost` trên balances; tính `order_items.unit_cost` từ đó | Bảng mới + job tính lại | Sai lệch báo cáo lịch sử | Giá vốn chuẩn đủ cho pilot |
| **Phân tích kinh doanh** | Báo cáo > 1 s hoặc dữ liệu > 2 triệu dòng | Reporting | Bảng tổng hợp `daily_sales_summary` (job), read replica cho BI, hoặc xuất sang data warehouse | Thêm bảng tổng hợp, không đổi bảng giao dịch | Độ trễ dữ liệu | Truy vấn trực tiếp hiện 0,1–0,7 s ở 200k đơn |
| **Lịch sử giá** | Cần biểu đồ giá / kiểm tra khuyến mãi ảo | Catalog | `price_history (variant_id, price, valid_from)` ghi bằng trigger | Bảng mới + trigger | Dung lượng nhỏ | Đơn đã có snapshot giá |
| **Khuyến mãi theo danh mục/sản phẩm, tự động** | Chạy chiến dịch theo nhóm hàng | Promotion | `voucher_scopes (voucher_id, category_id/product_id)`, `promotions` tự áp dụng | Bảng mới; mở rộng hàm tính giảm giá | Xếp chồng khuyến mãi | Đặc tả: không phức tạp như sàn |
| **Ảnh đánh giá** | Khách yêu cầu | Reviews | `review_images` | Bảng mới | Kiểm duyệt ảnh | Không cần cho MVP |
| **Hóa đơn điện tử** | Bán thật cho doanh nghiệp/đúng luật | Orders | `invoices`, `invoice_items` (snapshot) | Bảng mới | Tuân thủ thuế | Cần tư vấn pháp lý |
| **Row Level Security** | Nhiều dịch vụ truy cập DB trực tiếp | Security | Policy trên bảng dữ liệu khách, dùng `nova.current_actor_id()` | Bật từng bảng + test | Sai policy chặn nhầm | Một backend duy nhất |
| **Multi-vendor (sàn)** | Quyết định chiến lược đổi mô hình | Hầu hết | `vendors`; `vendor_id` ở products, inventory, orders (tách đơn theo người bán), payouts, phí sàn | Dự án lớn riêng: thêm `vendor_id` NULL → backfill "Nova" → NOT NULL theo từng domain | Thay đổi toàn bộ quy tắc tồn/đơn/hoàn tiền | **Đặc tả cấm** thiết kế multi-vendor bây giờ; **không** thêm `vendor_id`/`tenant_id` sớm |

Không có trong danh sách (đặc tả loại bỏ): AI recommendation, AR, livestream, ví điện tử nội bộ, microservices, blockchain.
