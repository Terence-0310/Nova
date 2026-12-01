# ADR-002: Tiền tệ bằng BIGINT VND, trạng thái bằng VARCHAR + CHECK

- Trạng thái: **Chấp nhận** (02.12.2026)

## Tiền

**Quyết định:** mọi số tiền là `bigint` đơn vị **đồng**. Không dùng FLOAT/DOUBLE (sai số nhị phân), NUMERIC hay MONEY (phụ thuộc locale).

- VND không có đơn vị lẻ, nên số nguyên là chính xác tuyệt đối. Java `long` ánh xạ trực tiếp, nhanh, không cần BigDecimal.
- `orders.currency = 'VND'` (CHECK) để sau này mở rộng mà không đổi kiểu.
- Làm tròn: phép chia luôn **làm tròn xuống** (`floor`). Phần dư của phân bổ giảm giá đặt vào dòng lớn nhất (physical-model.md §3).
- Test TC-SCH-003, TC-SCH-005 bảo đảm không ai thêm cột tiền sai kiểu.

## Trạng thái (enum)

**Phương án:** (a) `CREATE TYPE … AS ENUM`, (b) bảng tra cứu + FK, (c) `varchar` + `CHECK`.

**Quyết định:** (c) cho trạng thái/loại cố định. Riêng ma trận chuyển trạng thái đơn là **bảng** `order_status_transitions`.

- (c) ánh xạ thẳng `@Enumerated(STRING)`. Thêm giá trị bằng migration DROP/ADD CONSTRAINT, chạy trong transaction (ENUM có hạn chế khi `ALTER TYPE … ADD VALUE` trong transaction và không xóa được giá trị).
- Bảng tra cứu (b) dùng khi người dùng quản trị được: `roles`, `permissions`, `device_types`, `usage_scenarios`, `compatibility_standards`, `shipping_providers`.
