# ADR-003: Bất biến quan trọng do database bảo vệ (trigger + bộ đếm + CHECK)

- Trạng thái: **Chấp nhận** (02.12.2026)

## Bối cảnh

Đặc tả yêu cầu: không oversell, không đơn trùng, không thanh toán trùng, không vượt giới hạn voucher, không hoàn/trả vượt mức, kể cả khi đồng thời. Đồng thời yêu cầu **không chuyển toàn bộ logic nghiệp vụ vào stored procedure**.

## Phương án

1. Chỉ kiểm tra ở backend (`SELECT` rồi `INSERT/UPDATE`): race condition giữa hai request, phải tự khóa đúng chỗ ở mọi nơi.
2. Stored procedure cho mọi nghiệp vụ: trái đặc tả, khó test/bảo trì với nhóm Java.
3. **Database giữ bất biến, backend điều phối** (chọn).

## Quyết định

- Ràng buộc một dòng → CHECK. Duy nhất → UNIQUE/partial unique.
- Giới hạn cộng dồn → **bộ đếm trên dòng cha** (`reserved`, `used_count`, `refunded_amount`, `return_claimed_quantity`), do trigger tăng/giảm trong cùng transaction. CHECK trên bộ đếm. Khóa dòng của UPDATE tự xếp hàng các giao dịch đồng thời.
- Sổ kho là nơi duy nhất thay đổi on_hand. Trigger `SECURITY DEFINER` cập nhật số dư. Role ứng dụng **không có quyền** ghi số dư.
- Trigger chỉ (a) từ chối trạng thái sai, (b) duy trì dữ liệu dẫn xuất, (c) áp hiệu ứng tất yếu của chuyển trạng thái (hủy → giải phóng giữ hàng và lượt voucher; bàn giao → xuất kho; giao → tạo bảo hành).
- Mọi vi phạm báo `23514` + tên constraint để backend ánh xạ thành lỗi API.

## Hệ quả

- (+) Đúng ở mọi mức cô lập; đã kiểm chứng bằng 23 test đa phiên.
- (+) Backend đơn giản hơn: không cần `SELECT … FOR UPDATE` thủ công.
- (−) Logic nằm ở hai nơi. Giảm thiểu bằng: tài liệu (business-rules.md liệt kê tầng thực thi), tên quy tắc BR-xxx trong thông báo lỗi và test pgTAP cho từng trigger.
- (−) Trigger khó debug hơn code Java. Giảm thiểu: trigger ngắn, một trách nhiệm, đặt tên `trg_<bảng>_<mục đích>`.
