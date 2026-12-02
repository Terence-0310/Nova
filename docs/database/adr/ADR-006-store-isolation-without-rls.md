# ADR-006: Cô lập shop bằng FK kép + trigger, chưa bật Row Level Security

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: v3.0 có nhiều nhà bán dùng chung database; một shop không được đọc/sửa dữ liệu riêng của shop khác (BR-01).

## Phương án

1. **RLS** trên ~25 bảng theo `store_id` và biến phiên: lọc tự động cả SELECT; nhưng một role `nova_app` dùng chung qua pool, mọi job hệ thống phải bypass, policy phức tạp ảnh hưởng planner và khó debug.
2. **Chỉ backend lọc**: đơn giản nhưng một lỗi backend làm hỏng dữ liệu chéo shop.
3. **FK kép + trigger kiểm tra quyền + backend lọc** (chọn).

## Quyết định

- Mọi bảng con thuộc shop mang `store_id` và FK kép `(parent_id, store_id)` → liên kết chéo shop không thể tồn tại.
- Trigger gọi `nova.assert_store_access(store, permission)` dựa trên `nova.actor_user_id` → ghi chéo shop bị từ chối (`42501 store_access_denied`).
- Backend lọc mọi truy vấn theo store (lớp chính cho việc đọc).

## Hệ quả

- Đọc chéo shop chỉ được ngăn ở backend (rủi ro còn lại, ghi trong completion report).
- Thiếu actor = tác vụ hệ thống: backend bắt buộc đặt actor cho request người dùng.
- Xem lại khi mở API cho bên thứ ba hoặc audit bảo mật yêu cầu RLS.
