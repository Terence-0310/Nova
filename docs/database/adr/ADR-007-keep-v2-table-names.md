# ADR-007: Giữ tên bảng v2 khi blueprint v3 dùng tên khác

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: blueprint v3.0 gọi `compatibility_rules`, `saved_devices`, `warranty_snapshots`, `ticket_events`; schema v2 đã có `variant_compatibilities`, `customer_devices`, `warranty_records` (+ snapshot bảo hành trên `order_items`), `support_ticket_messages` với dữ liệu, test và tài liệu.

## Quyết định

Giữ tên v2. Ý nghĩa nghiệp vụ trùng khớp; đổi tên chỉ tạo rủi ro migration (khóa, view, grant, code backend) mà không thêm giá trị. Ánh xạ được ghi ở `assumptions.md` §2 và `marketplace-blueprint-v3.md`.

## Hệ quả

Backend và tài liệu dùng tên thực tế. Nếu muốn đổi tên sau này: migration `ALTER TABLE … RENAME` + view tương thích trong một release.
