> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Giả định thiết kế và các điểm chưa rõ — Phase 01

Nguồn yêu cầu: `Nova_Product.docx` (Product & Business Blueprint v2.0, 01.12.2026) và đặc tả Phase 01. Khi hai nguồn khác nhau, **đặc tả Phase 01 (mới hơn) được ưu tiên**. Mọi giả định dưới đây có thể đảo ngược bằng migration mới.

## 1. Mâu thuẫn giữa các nguồn và cách xử lý

| # | Điểm khác nhau | Blueprint v2.0 | Đặc tả Phase 01 | Quyết định |
|---|---|---|---|---|
| C1 | State management Flutter | Riverpod | Provider | Không ảnh hưởng database. Ghi nhận để nhóm thống nhất ở Phase 03. |
| C2 | Quản lý schema | Không nêu | Flyway, Hibernate `ddl-auto=validate` | Flyway là nguồn sự thật duy nhất của schema. |
| C3 | Nhóm sản phẩm | Phụ kiện công nghệ, desk setup; **không** bán pin dự phòng, sạc không rõ chứng nhận | Thêm "Lifestyle", "Combo & quà tặng" | Danh mục mẫu theo blueprint. Không có pin dự phòng. Sạc chỉ có sản phẩm minh họa kèm ghi chú "cần xác minh chứng nhận". |
| C4 | Trạng thái tương thích | 3 trạng thái: phù hợp / không phù hợp / chưa xác minh | 4 trạng thái: VERIFIED / CONDITIONAL / NOT / UNKNOWN | Dùng 4 trạng thái của đặc tả. UNKNOWN **không lưu**: không có dòng nghĩa là chưa xác minh (blueprint: "không suy đoán khi thiếu dữ liệu"). |
| C5 | Số thành viên nhóm | 4 người | Bài thuyết trình LTDD có 5 người | Không ảnh hưởng database. |
| C6 | Kiến trúc admin | Flutter Web admin nếu kịp | Không xây admin ở Phase 01 | Chỉ chuẩn bị quyền (permissions) cho STAFF/ADMIN. |

## 2. Giả định nghiệp vụ

| # | Giả định | Lý do / hệ quả |
|---|---|---|
| A1 | Mô hình B2C **một người bán** (Nova); không có `vendor_id`/`tenant_id`. | Theo blueprint; đa người bán là FUTURE (future-expansion.md). |
| A2 | Tiền tệ duy nhất **VND**, lưu số nguyên đồng (`bigint`). Giá đã gồm VAT. | Blueprint: "Tiền VND lưu số nguyên". Không quy đổi ngoại tệ. |
| A3 | Guest xem hàng không cần đăng nhập. **Đặt hàng bắt buộc đăng nhập** (`orders.user_id NOT NULL`). Giỏ của guest lưu trên máy (SQLite) và gộp sau khi đăng nhập. | Đặc tả: Guest không có bản ghi. Blueprint: quản lý đơn theo chủ đơn. |
| A4 | Thời điểm **giữ hàng** = lúc checkout (đơn PENDING_CONFIRMATION). **Xuất kho** = lúc bàn giao vận chuyển (SHIPPING). **Giải phóng** = khi hủy trước khi giao. | Blueprint: "Khóa/giữ tồn bằng transaction" ở checkout. Đơn COD có thể bị hủy khi xác nhận nên chưa trừ on_hand. |
| A5 | Giao thất bại (khách không nhận): vận đơn FAILED → RETURNED, đơn CANCELLED (DELIVERY_FAILED), hàng nhập lại bằng movement `DELIVERY_RETURN`. | Rất phổ biến với COD tại Việt Nam. Cần truy vết riêng, không lẫn với đổi trả. |
| A6 | Hủy đơn **trả lại lượt dùng voucher**. | Thực tế phổ biến. Cấu hình khác (không trả lượt) chỉ cần đổi trigger release. |
| A7 | COD: tạo payment `PENDING` lúc checkout và chuyển `SUCCEEDED` khi đơn vị vận chuyển thu tiền. `orders.payment_status = PENDING` nghĩa là "chờ thu". | Giúp đối soát COD theo mã đơn (blueprint mục 16). |
| A8 | Đơn chỉ `COMPLETED` khi đã thu tiền (PAID hoặc PARTIALLY_REFUNDED). | Blueprint: "Hoàn tất sau khi đã thu tiền". |
| A9 | Doanh thu hàng hóa ghi nhận **theo ngày giao**. Phí giao không phải doanh thu hàng hóa. | Blueprint mục 15. Định nghĩa đầy đủ ở performance-report.md. |
| A10 | Bảo hành bắt đầu từ **ngày giao hàng** (giờ Việt Nam), kết thúc ngày cuối cùng của tháng thứ N (bao gồm). | Thông lệ bán lẻ. Có thể đổi bằng cách đổi trigger tạo `warranty_records`. |
| A11 | **Thời hạn đổi trả** (ví dụ 7 ngày) là cấu hình của backend, không cứng trong database. Database chỉ chặn đổi trả trước khi giao và trả vượt số lượng. | Chưa có chính sách đổi trả chính thức (blueprint: "cần tư vấn pháp lý"). |
| A12 | Mỗi đơn tối đa **1 voucher hàng hóa + 1 voucher phí giao**. Giảm giá phân bổ tỷ lệ vào từng dòng (làm tròn xuống, phần dư vào dòng lớn nhất). | Đơn giản, đủ cho MVP, giúp tính tiền hoàn chính xác theo dòng. |
| A13 | MVP có **một kho** (HCM-01) và **một vận đơn đang hoạt động cho mỗi đơn**. Thiết kế vẫn có `warehouse_id` ở mọi dòng tồn. | Đặc tả: hỗ trợ một kho nhưng dễ mở rộng nhiều kho. |
| A14 | Danh sách phường/tỉnh lưu dạng text theo cấu trúc **hai cấp** sau sáp nhập 01.07.2025 (tỉnh → phường/xã), không có cột quận/huyện. | Chưa cần bảng hành chính chuẩn. Bảng mã hành chính là EXTENSION khi tích hợp đơn vị vận chuyển. |
| A15 | Nhà cung cấp lưu dạng text trên phiếu nhập (`supplier_name`). | Bảng nhà cung cấp là FUTURE khi có nhiều nhà cung cấp và công nợ. |
| A16 | Giá vốn dùng **giá vốn chuẩn** hiện tại của SKU (`cost_price`), snapshot vào dòng đơn. Phiếu nhập lưu giá nhập thực tế. | Bình quân gia quyền/FIFO là FUTURE. |
| A17 | Vai trò nghiệp vụ: CUSTOMER, STAFF, ADMIN; STAFF được cấp quyền chi tiết qua `permissions`. | Blueprint: "Staff xử lý được cấp quyền". |

## 3. Giả định kỹ thuật

| # | Giả định | Ghi chú |
|---|---|---|
| T1 | Backend Spring Boot chạy giao dịch mức **READ COMMITTED** (mặc định PostgreSQL/Spring). | Các bất biến dùng UPDATE nguyên tử + CHECK, nên vẫn an toàn ở REPEATABLE READ/SERIALIZABLE (khi đó backend phải retry lỗi 40001). |
| T2 | Backend đặt `SET LOCAL nova.actor_user_id = '<id>'` đầu mỗi transaction ghi dữ liệu. | Để lịch sử trạng thái/audit biết ai thao tác. Không đặt → ghi NULL (hệ thống). |
| T3 | Backend chuẩn hóa email về chữ thường, băm mật khẩu (BCrypt) và token (SHA-256) trước khi lưu. | Database chặn dữ liệu sai định dạng. |
| T4 | Ảnh lưu ở object storage/CDN; database chỉ lưu URL. | Không tải ảnh trong Phase 01. |
| T5 | Mã đơn `ORD-YYMMDD-NNNNNN`: phần ngày là **ngày tạo bản ghi**, tính duy nhất nhờ sequence. | Với dữ liệu demo nhập "lùi ngày", phần ngày trong mã là ngày chạy seed, không phải `placed_at`. |
| T6 | Môi trường dev/test chạy trong Docker trên máy cá nhân; production triển khai riêng (managed PostgreSQL hoặc VM) với TLS và secret manager. | Xem security-model.md. |
| T7 | Dữ liệu demo là **giả lập**: người không có thật (email `@example.com`), thương hiệu phụ kiện hư cấu, kết luận tương thích đánh dấu `ILLUSTRATIVE`, đánh giá có `is_sample = true`. | Không dùng làm bằng chứng kinh doanh. |

## 4. Câu hỏi cần nhóm/giảng viên xác nhận

1. Thời hạn đổi trả chính thức (7/15/30 ngày?) và điều kiện "đổi ý".
2. Có cho khách hủy đơn khi đã CONFIRMED hay chỉ nhân viên hủy?
3. Voucher có được trả lại lượt dùng khi đơn **giao thất bại** không? (hiện tại: có, vì đơn bị hủy)
4. Có cần hóa đơn điện tử (VAT invoice) trong pilot không? Nếu có, cần thêm module hóa đơn (FUTURE).
5. Chính sách lưu trữ dữ liệu cá nhân sau khi xóa tài khoản (đề xuất: ẩn danh ngay, giữ đơn hàng 10 năm theo nghĩa vụ kế toán).
