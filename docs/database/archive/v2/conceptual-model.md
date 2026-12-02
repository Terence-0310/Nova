> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Mô hình dữ liệu khái niệm (Conceptual Model)

Mô hình khái niệm mô tả **thực thể nghiệp vụ và quan hệ**, chưa quan tâm kiểu dữ liệu. Ký hiệu cardinality: `1`, `0..1`, `0..N`, `1..N`. Optionality ghi ở phía con: "bắt buộc" = con không thể tồn tại nếu không có cha.

## 1. Thực thể

| Thực thể | Loại | Định danh nghiệp vụ | Thuộc tính chính | Thuộc tính đa trị / dẫn xuất |
|---|---|---|---|---|
| Người dùng (User) | Mạnh | email; public_id | họ tên, SĐT, ngày sinh, trạng thái | Vai trò (đa trị → User_Role); Tuổi (dẫn xuất từ ngày sinh, không lưu) |
| Vai trò, Quyền | Mạnh | code | tên, mô tả | Quyền của vai trò (đa trị → Role_Permission) |
| Địa chỉ | Phụ thuộc User | (user, id) | người nhận, SĐT, tỉnh, phường, địa chỉ, mặc định | — |
| Phiên đăng nhập, Mã một lần | Phụ thuộc User | hash token | hạn dùng, thu hồi | — |
| Danh mục | Mạnh (đệ quy) | slug | tên, cha | Đường dẫn danh mục (dẫn xuất bằng truy vấn đệ quy) |
| Thương hiệu | Mạnh | slug | tên, quốc gia | — |
| Chính sách bảo hành | Mạnh | code | bên bảo hành, số tháng, điều khoản | — |
| Sản phẩm | Mạnh | slug | tên, mô tả, thông số linh hoạt, trạng thái | Thông số (đa trị, linh hoạt → JSONB); Điểm đánh giá TB (dẫn xuất, không lưu) |
| Biến thể / SKU | Phụ thuộc Sản phẩm | sku | tên biến thể, thuộc tính, giá, giá vốn, mã vạch | Thuộc tính lựa chọn (JSONB); Giá combo (dẫn xuất) |
| Ảnh sản phẩm | Phụ thuộc Sản phẩm | (product, id) | URL, alt, thứ tự, ảnh chính | — |
| Loại thiết bị, Model thiết bị | Mạnh | code / (brand, name) | năm, thông số | — |
| Chuẩn tương thích | Mạnh | code | loại chuẩn | — |
| Kết luận tương thích | Liên kết SKU × Model | (sku, model) | trạng thái, điều kiện, nguồn, người/ngày xác minh | UNKNOWN = không tồn tại (dẫn xuất) |
| Thiết bị của khách | Liên kết User × Model | (user, model) | biệt danh | — |
| Kho | Mạnh | code | địa chỉ | — |
| Tồn kho | Liên kết Kho × SKU | (kho, sku) | on_hand, reserved | available = on_hand − reserved (dẫn xuất, cột sinh) |
| Biến động kho | Phụ thuộc Tồn | id | loại, số lượng ±, chứng từ gốc, lý do | on_hand_after (lưu để truy vết) |
| Phiếu nhập + Dòng nhập | Mạnh / phụ thuộc | receipt_code | nhà cung cấp, ngày nhận, giá nhập | — |
| Giữ hàng | Phụ thuộc Dòng đơn | order_item | số lượng, trạng thái | — |
| Giỏ hàng + Dòng giỏ | Phụ thuộc User | user | SKU, số lượng, thời điểm thêm | Tạm tính (dẫn xuất lúc xem, không lưu) |
| Yêu thích | Liên kết User × Sản phẩm | (user, product) | thời điểm | — |
| Đơn hàng | Mạnh | order_code | trạng thái, phương thức TT, các khoản tiền, địa chỉ snapshot, idempotency key | payment_status (dẫn xuất, lưu có kiểm soát) |
| Dòng đơn | Phụ thuộc Đơn | (order, sku) | snapshot tên/SKU/giá/giá vốn/bảo hành, giảm giá | line_subtotal, line_total (dẫn xuất, lưu + CHECK) |
| Lịch sử trạng thái đơn | Phụ thuộc Đơn | id | từ, đến, thời điểm, người | — |
| Voucher | Mạnh | code | loại, giá trị, trần, tối thiểu, thời hạn, giới hạn | used_count (dẫn xuất, lưu làm bộ đếm khóa) |
| Giảm giá đơn (lượt dùng voucher) | Liên kết Đơn × Voucher | (order, voucher) | số tiền, trả lượt | — |
| Thanh toán (attempt) | Phụ thuộc Đơn | payment_code; mã giao dịch ngoài | phương thức, số tiền, trạng thái | refunded_amount (bộ đếm) |
| Sự kiện thanh toán | Mạnh | (phương thức, event id) | payload đã làm sạch | — |
| Hoàn tiền | Phụ thuộc Thanh toán | refund_code | số tiền, lý do, trạng thái | — |
| Đơn vị vận chuyển, Vận đơn, Sự kiện vận đơn | Mạnh / phụ thuộc | code / shipment_code / id | mã vận đơn, phí, COD, trạng thái | — |
| Kịch bản sử dụng, Bộ sưu tập, Combo + món | Mạnh / liên kết | code / slug | ngân sách, món tùy chọn | Giá combo (dẫn xuất) |
| Ticket + Tin nhắn | Mạnh / phụ thuộc | ticket_code | loại, trạng thái, ưu tiên, người phụ trách | first_response_at (lưu để đo KPI) |
| Bảo hành (quyền) | Phụ thuộc Dòng đơn | warranty_code | ngày bắt đầu/kết thúc | "Hết hạn" (dẫn xuất từ ngày, không lưu) |
| Yêu cầu bảo hành | Phụ thuộc Bảo hành | claim_code | mô tả lỗi, kết quả | — |
| Yêu cầu đổi trả + Dòng trả | Phụ thuộc Đơn | return_code | lý do, tình trạng hàng, quyết định nhập kho | — |
| Đánh giá | Phụ thuộc Dòng đơn | order_item | điểm 1–5, nội dung, kiểm duyệt | — |
| Thông báo, Nhật ký kiểm toán | Mạnh | id | loại, nội dung, đã đọc / hành động, thay đổi | — |

## 2. Quan hệ chính

| Quan hệ | Cardinality | Optionality | Ghi chú |
|---|---|---|---|
| User — Địa chỉ | 1 : 0..N | Địa chỉ bắt buộc có User | Tối đa 1 mặc định |
| User — Vai trò | N : N | — | qua User_Role |
| Danh mục — Danh mục con | 1 : 0..N | Danh mục con có thể không có cha (gốc) | Đệ quy |
| Danh mục / Thương hiệu — Sản phẩm | 1 : 0..N | Sản phẩm bắt buộc có danh mục và thương hiệu | |
| Sản phẩm — Biến thể | 1 : 1..N | Biến thể bắt buộc có sản phẩm | Sản phẩm bán được phải có ≥ 1 biến thể (backend) |
| Chính sách bảo hành — Sản phẩm | 1 : 0..N | Tùy chọn | Snapshot sang dòng đơn |
| SKU — Model thiết bị | N : N | — | qua Kết luận tương thích (có thuộc tính riêng) |
| Kho — SKU | N : N | — | qua Tồn kho |
| Tồn kho — Biến động | 1 : 0..N | | Sổ kho |
| User — Giỏ hàng | 1 : 0..1 | | |
| User — Đơn hàng | 1 : 0..N | Đơn bắt buộc có User | Guest không đặt hàng |
| Đơn — Dòng đơn | 1 : 1..N | Bắt buộc | Kiểm tra ≥ 1 dòng lúc COMMIT |
| Dòng đơn — Giữ hàng | 1 : 0..1 | | |
| Đơn — Voucher | N : N | — | qua Giảm giá đơn (≤ 1 voucher/đối tượng) |
| Đơn — Thanh toán | 1 : 0..N | | ≤ 1 thành công, ≤ 1 đang mở |
| Thanh toán — Hoàn tiền | 1 : 0..N | | Σ hoàn ≤ đã trả |
| Đơn — Vận đơn | 1 : 0..N | | MVP: ≤ 1 vận đơn đang hoạt động |
| Combo — SKU | N : N | — | qua Món combo (số lượng, tùy chọn) |
| Dòng đơn — Bảo hành | 1 : 0..1 | | Chỉ khi có số tháng bảo hành > 0 |
| Bảo hành — Yêu cầu bảo hành | 1 : 0..N | | |
| Đơn — Yêu cầu đổi trả — Dòng đơn | 1 : 0..N ; N : N | | Σ số lượng trả ≤ số mua |
| Ticket — Yêu cầu đổi trả / bảo hành | 1 : 0..1 | Đổi trả/bảo hành bắt buộc có ticket | Ticket giữ lịch sử |
| Dòng đơn — Đánh giá | 1 : 0..1 | | Verified purchase |

## 3. Quy tắc nghiệp vụ

Danh sách đầy đủ có mã quy tắc, tầng thực thi và test tương ứng nằm ở [business-rules.md](business-rules.md) (71 quy tắc, 17 nhóm). Những quy tắc định hình mô hình nhiều nhất:

1. **SKU là đơn vị bán.** Giá, tồn, giữ hàng, tương thích, combo, dòng đơn đều tham chiếu biến thể, không tham chiếu sản phẩm.
2. **Lịch sử bất biến.** Đơn hàng chụp lại tên, giá, giá vốn, điều khoản bảo hành và địa chỉ (BR-ORD-001, BR-ORD-007, BR-CARE-004).
3. **Không suy đoán tương thích.** Không có kết luận thì là UNKNOWN (BR-FIT-001).
4. **Tồn kho có sổ.** Mọi thay đổi on_hand đều có một dòng biến động (BR-INV-001, BR-INV-005).
5. **Tách trạng thái.** Đơn, thanh toán, vận chuyển, đổi trả, bảo hành có vòng đời riêng.
