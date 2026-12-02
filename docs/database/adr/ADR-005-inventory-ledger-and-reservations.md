# ADR-005: Tồn kho = sổ kho (ledger) + số dư + giữ hàng

- Trạng thái: **Chấp nhận** (02.12.2026); **cập nhật v3.0**: số dư chuyển từ `inventory_balances` (theo biến thể chuẩn) sang `inventories` (theo shop × kho × listing variant). Nguyên tắc ledger + giữ hàng giữ nguyên; xem ADR-008.

## Phương án

1. Chỉ một cột `stock` trên SKU, trừ khi bán: không biết vì sao tồn thay đổi, không phân biệt hàng đã giữ/đã xuất, không mở rộng được nhiều kho.
2. Chỉ sổ kho, tính tồn bằng `SUM()` mỗi lần: đúng nhưng chậm, và không có dòng nào để khóa khi chống oversell.
3. **Sổ kho + số dư theo (kho, SKU) + bảng giữ hàng** (chọn).

## Quyết định

- `inventory_movements` (chỉ thêm): mọi thay đổi on_hand, kèm chứng từ gốc bắt buộc theo loại (CHECK).
- `inventory_balances (warehouse_id, variant_id)`: `on_hand`, `reserved`, `available` (cột sinh). CHECK `on_hand ≥ 0`, `reserved ≤ on_hand`.
- `inventory_reservations`: giữ hàng theo dòng đơn, chuyển một lần ACTIVE → RELEASED/CONSUMED.
- Giữ hàng khi checkout. Xuất kho khi bàn giao vận chuyển. Giải phóng khi hủy trước bàn giao.

## Hệ quả

- (+) Truy vết đầy đủ (thẻ kho có `on_hand_after`). Nhất quán được kiểm tra bằng `consistency_checks.sql`.
- (+) Chống oversell bằng khóa dòng số dư (TC-CON-001..003).
- (+) Nhiều kho: không đổi schema.
- (−) Đơn COD bị hủy vẫn chiếm hàng trong thời gian chờ xác nhận. Backend nên có job hủy đơn chờ quá hạn (ví dụ 24 h).
