# Business Requirements — Nova v3.0 Curated Multi-Vendor Marketplace

> Nguồn: Blueprint v3.0 (tài liệu yêu cầu gốc, không bị ghi đè). Bản v2 single vendor: `archive/v2/business-requirements.md`.
> Truy vết yêu cầu → quy tắc → bảng → ràng buộc → test → backend: `requirements-traceability.md`.

## 1. Định vị

Nova là **sàn thương mại điện tử có tuyển chọn** (curated marketplace) cho phụ kiện công nghệ và góc làm việc: nhiều nhà bán được Nova duyệt cùng bán trên một catalog chuẩn. Giá trị khác biệt của Nova nằm ở **Nova Fit** (kiểm tra tương thích có nguồn), **Nova Picks** (combo theo nhu cầu) và **Nova Care** (hậu mãi theo đơn), không nằm ở số lượng nhà bán.

Nova **không** phải là nhà bán của các đơn marketplace: Nova thu hộ, thu hoa hồng, đối soát và chi trả cho nhà bán. Dữ liệu từ giai đoạn Nova tự bán (v2) được giữ dưới shop "Nova Legacy Store" do nền tảng vận hành.

## 2. Các bên liên quan

| Vai trò | Nhu cầu chính |
|---|---|
| Khách hàng | Tìm sản phẩm phù hợp thiết bị, so sánh offer giữa các shop, một giỏ – một lần thanh toán cho nhiều shop, theo dõi từng kiện, đổi trả/bảo hành |
| Nhà bán (owner) | Đăng ký, được duyệt, đăng listing, quản lý giá/tồn/đơn, xem công nợ và kỳ đối soát |
| Nhân viên shop | Làm đúng phần việc được giao (đơn, kho, listing, tài chính, thành viên) |
| Nhân sự Nova (PLATFORM_STAFF/ADMIN) | Duyệt nhà bán/shop/listing, quản lý catalog chuẩn và Nova Fit, cấu hình hoa hồng, đối soát, chi trả, xử lý khiếu nại |
| Kế toán / quản lý | Báo cáo GMV, doanh thu hoa hồng, công nợ phải trả, đối soát (GMV ≠ doanh thu Nova) |

## 3. Yêu cầu nghiệp vụ

| ID | Yêu cầu | Quy tắc |
|---|---|---|
| BRQ-01 | Nhà bán đăng ký, nộp hồ sơ xác minh (chỉ lưu tham chiếu kho bảo mật); Nova duyệt nhà bán rồi mới mở shop | BR-01.5 |
| BRQ-02 | Mỗi shop chỉ quản lý tài nguyên của mình; nhân viên shop có quyền theo cờ | BR-01.1…01.4 |
| BRQ-03 | Catalog chuẩn dùng chung; mỗi shop bán bằng listing và SKU riêng, giá riêng, tồn riêng | BR-02.1…02.3 |
| BRQ-04 | Listing phải được Nova kiểm duyệt trước khi công khai; có thể từ chối/đình chỉ với lý do | BR-02.4 |
| BRQ-05 | Một giỏ chứa hàng nhiều shop; một checkout tạo một đơn cha và một đơn con mỗi shop; MVP: một SKU lỗi → hủy cả checkout | BR-03 |
| BRQ-06 | Bấm lại/mạng chập chờn không tạo đơn trùng; cùng key khác nội dung bị từ chối | BR-04 |
| BRQ-07 | Không bán quá tồn của từng shop, tồn không âm, giữ hàng không giải phóng hai lần | BR-05 |
| BRQ-08 | Mỗi shop xác nhận, đóng gói, giao, hủy đơn con của mình độc lập; khách thấy trạng thái tổng hợp | BR-06 |
| BRQ-09 | Đơn lịch sử không đổi khi giá/tên/shop thay đổi | BR-07 |
| BRQ-10 | Một payment phân bổ cho từng đơn con; COD thu theo từng lần giao; không ghi nhận thanh toán trùng | BR-08.1, 08.2, 08.4 |
| BRQ-11 | Hoàn tiền theo đơn con, không vượt số đã thu | BR-08.3, BR-09.3 |
| BRQ-12 | Nova thu hoa hồng theo tỷ lệ (bps) trên giá hàng, ghi sổ công nợ nhà bán | BR-09.1, 09.2 |
| BRQ-13 | Đối soát định kỳ theo shop, thời gian giữ tiền, chi trả (mô phỏng) | BR-09.4, 09.5 |
| BRQ-14 | Nova Care: ticket, đổi trả, bảo hành theo đơn con của từng shop | BR-10 |
| BRQ-15 | Nova Fit: kết luận tương thích có nguồn, gắn với biến thể chuẩn, dùng chung cho mọi offer | BR-FIT-01, 02 |
| BRQ-16 | Nova Picks: combo theo kịch bản sử dụng, "giá từ" tính từ offer công khai hiện tại | BR-PCK-01 |
| BRQ-17 | Tài khoản an toàn, đánh giá từ người mua thật, nhật ký kiểm toán | BR-IAM-01, BR-REV-01, BR-SYS-09 |
| BRQ-18 | Vận hành an toàn: least privilege, migration có kiểm soát, nâng cấp bảo toàn dữ liệu, backup đã kiểm chứng | BR-SYS-01, 04, 05, 07 |

## 4. Phạm vi MVP và ngoài phạm vi

| Trong MVP (database v3.0) | Ngoài phạm vi / P1+ |
|---|---|
| 1 shop / nhà bán (cấu trúc cho phép nhiều) | Nhiều shop / nhà bán trong UI |
| Checkout nguyên tử nhiều shop | Checkout từng phần (bỏ qua SKU lỗi) |
| Phí giao cố định theo shop do backend tính | Tính phí theo đơn vị vận chuyển thật |
| Hoa hồng theo shop/mặc định nền tảng | Hoa hồng theo danh mục, phí cố định, phí thanh toán |
| Chi trả mô phỏng | Chi trả thật qua ngân hàng/trung gian thanh toán |
| Voucher v2 giữ cho lịch sử, đóng với checkout mới | Voucher marketplace (shop hoặc nền tảng chịu) |
| Phân quyền shop ở database (lưới an toàn) | API authorization (Spring Security) — Phase 02 |

## 5. Yêu cầu phi chức năng (database)

Tiền là số nguyên VND (`bigint`); thời gian `timestamptz` (UTC, hiển thị Asia/Ho_Chi_Minh); mọi bất biến tiền/tồn được database bảo đảm kể cả khi đồng thời; schema chỉ thay đổi qua Flyway; ứng dụng chạy bằng role không phải superuser; backup chỉ hợp lệ khi đã khôi phục thử; không lưu dữ liệu thẻ/CVV/OTP, không lưu file giấy tờ nhà bán.
