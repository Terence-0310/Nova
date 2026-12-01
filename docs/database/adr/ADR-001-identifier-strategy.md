# ADR-001: Chiến lược định danh — BIGINT identity + mã công khai riêng

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: cần khóa chính cho khoảng 56 bảng, dùng với Spring Data JPA, API REST công khai và app Flutter.

## Các phương án

| Tiêu chí | BIGINT IDENTITY | UUIDv4 | UUIDv7 |
|---|---|---|---|
| Kích thước khóa / index | 8 byte, nhỏ nhất | 16 byte | 16 byte |
| Hiệu năng chèn | Tuần tự, tốt | Ngẫu nhiên → phân mảnh B-tree | Gần tuần tự, tốt |
| JPA | `IDENTITY` đơn giản (mất batch insert) | `UUID` sinh phía app, batch được | Như v4 |
| Lộ thông tin qua API | Đoán được số lượng/thứ tự | Không | Lộ thời điểm tạo (chấp nhận) |
| Dễ đọc khi debug cho sinh viên | Rất dễ | Khó | Khó |

## Quyết định

- **Khóa chính nội bộ:** `bigint GENERATED ALWAYS AS IDENTITY` cho mọi bảng thực thể. `ALWAYS` chặn chèn id thủ công nhầm lẫn.
- **Định danh công khai tách riêng:**
  - Người dùng: `public_id uuid DEFAULT uuidv7()` (PostgreSQL 18 có sẵn).
  - Chứng từ: mã nghiệp vụ dễ đọc `ORD-YYMMDD-NNNNNN`, `PAY-…`, `RF-…`, `SHP-…`, `RT-…`, `WC-…`, `WR-…`, `TKT-…`, `PR-…` (sequence riêng, UNIQUE).
- API không nhận/trả id nội bộ của user/đơn/thanh toán.

## Hệ quả

- (+) Index nhỏ, JOIN nhanh, dễ học.
- (+) Mã đơn dễ đọc qua điện thoại với khách hàng.
- (−) Không batch insert với IDENTITY trong Hibernate. Chấp nhận được vì checkout chỉ có vài dòng/đơn.
- (−) Phần ngày trong mã là ngày tạo bản ghi (không phải `placed_at` khi nhập lùi ngày).
