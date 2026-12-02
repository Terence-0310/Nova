# ADR-009: Đơn cha + đơn con theo shop; trạng thái đơn cha là dữ liệu dẫn xuất

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: một checkout nhiều shop; mỗi shop xử lý, giao, hủy riêng; khách cần một mã đơn và một lần thanh toán.

## Phương án

1. Tách thành nhiều đơn độc lập: mất "một lần thanh toán", hoàn tiền/đối soát phức tạp.
2. Một đơn duy nhất có dòng của nhiều shop: không hủy/giao từng shop được.
3. **Đơn cha + đơn con** (chọn).

## Quyết định

- `orders` = đơn cha (payment, địa chỉ snapshot, idempotency); `seller_orders` = đơn con (vòng đời, vận đơn, hủy, hoa hồng, ledger, đổi trả). Mã đơn con = mã cha + `-A/-B`.
- Trạng thái đơn cha = trạng thái của đơn con **kém tiến độ nhất** trong các đơn chưa hủy (`nova.order_status_rank`), CANCELLED khi mọi đơn con hủy; tính bằng `nova.refresh_order_status`, ứng dụng không có quyền UPDATE.
- Tiền: tổng cha = Σ đơn con = Σ dòng, kiểm tra lúc COMMIT; payment phân bổ theo đơn con (`payment_allocations`).

## Hệ quả

TC-CHK-*, TC-FUL-*, TC-PAY-* PASS. Báo cáo theo shop luôn đi từ `seller_orders`.
