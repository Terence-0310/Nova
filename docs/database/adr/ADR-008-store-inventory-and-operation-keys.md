# ADR-008: Tồn kho theo shop và khóa idempotent cho thao tác kho

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: v2 lưu tồn theo biến thể chuẩn (`inventory_balances`). Marketplace cần tồn riêng của từng shop cho cùng biến thể. Blueprint gợi ý `delta_reserved` trên movement.

## Quyết định

- Bảng mới `inventories (store_id, warehouse_id, listing_variant_id, on_hand, reserved, available generated)`, FK kép bảo đảm kho và SKU cùng shop.
- `inventory_movements` là nơi **duy nhất** thay đổi `on_hand`; `inventory_reservations` là nơi duy nhất thay đổi `reserved` (thay cho `delta_reserved`: giữ hàng có vòng đời riêng ACTIVE → CONSUMED/RELEASED, cần cho hủy từng đơn con).
- Mỗi movement có `operation_key` UNIQUE (`SHIP:<reservation>`, `RESTOCK:<return item>`, `DELIVERY_RETURN:<shipment>:<lv>`, `RECEIPT:<receipt>:<lv>`, `LEGACY:<id>`; thủ công bắt buộc khóa tường minh) → chạy lại một thao tác không trừ/cộng hai lần.
- `inventory_balances` đóng băng, giữ để đối chiếu (DEPRECATED).

## Hệ quả

TC-INV-001…006, TC-CON-001…003, TC-CON-029/030 PASS. Backend không UPDATE `inventories`.
