# Transaction Design — Nova v3.0 Marketplace

Isolation mặc định **READ COMMITTED**. Tính đúng đắn dưới đồng thời dựa trên **khóa dòng + bộ đếm có CHECK + UNIQUE**, không dựa vào SERIALIZABLE. Mọi kịch bản dưới đây được kiểm bằng **2 kết nối dblink thật** (TC-CON-001…030), mỗi kịch bản xác nhận phiên B **đang chờ khóa** trước khi phiên A commit.

## 1. Ranh giới transaction

| Use case | Một transaction gồm | Commit-time check |
|---|---|---|
| Checkout nhiều shop | đơn cha + address snapshot + đơn con mỗi shop + dòng đơn + giữ hàng + payment + allocation + commission snapshot | Tổng đơn cha = Σ đơn con = Σ dòng; Σ allocation = payment |
| Shop xác nhận/đóng gói/giao | UPDATE đơn con (+ vận đơn); trigger cập nhật đơn cha, lịch sử | — |
| Giao thành công | đơn con DELIVERED → COD allocation COLLECTED → payment/đơn cha cập nhật → ghi SALE_CREDIT + COMMISSION_DEBIT → bảo hành | — |
| Hủy đơn con | trạng thái CANCELLED → giải phóng giữ hàng của shop đó → allocation VOIDED (COD) → commission CANCELLED → đơn cha tính lại | — |
| Hoàn tiền | refund SUCCEEDED → bộ đếm allocation/payment → REFUND_DEBIT + COMMISSION_REVERSAL | — |
| Đối soát | tạo kỳ DRAFT, thêm bút toán, duyệt | tổng kỳ = Σ items |
| Chi trả (mô phỏng) | payout → bộ đếm `paid_amount` → kỳ PAID khi đủ | — |

Backend: một `@Transactional` cho mỗi use case trên; không gọi dịch vụ ngoài (cổng thanh toán, vận chuyển) bên trong transaction giữ khóa — gọi trước/sau và dùng idempotency key.

## 2. Cơ chế chống lỗi đồng thời

| Rủi ro | Cơ chế | Kịch bản test |
|---|---|---|
| Bán vượt đơn vị cuối | UPDATE `inventories` (row lock) + CHECK `reserved ≤ on_hand` | S01 — TC-CON-001…003 |
| Bấm đặt hàng hai lần | UNIQUE (user, idempotency key) + `find_checkout` so request hash; lần 2 chờ rồi trả đúng đơn cũ | S02 — TC-CON-004…006; TC-IDM-001…003 |
| Webhook gửi lại đồng thời | UNIQUE inbox key `payment_events` | S03 — TC-CON-007…009 |
| Hai lần hoàn tiền cùng lúc vượt số đã thu | row lock allocation + CHECK `refunded_amount ≤ amount` | S04 — TC-CON-010…012 |
| Ghi ledger trùng một sự kiện | UNIQUE `event_key` | S05 — TC-CON-013…015 |
| Một bút toán vào hai kỳ | UNIQUE `settlement_items.ledger_entry_id` | S06 — TC-CON-016, 017 |
| Chi trả vượt số duyệt | row lock settlement + CHECK `paid_amount ≤ approved_amount` | S07 — TC-CON-018…020 |
| Hủy cùng một đơn con hai lần | row lock đơn con; lần 2 thấy CANCELLED, không giải phóng kho lần nữa; đơn con shop khác không bị ảnh hưởng | S08 — TC-CON-021…023 |
| Hai nhân viên sửa cùng đơn con | optimistic lock `version` → UPDATE 0 dòng → HTTP 409 | S09 — TC-CON-024…026 |
| Deadlock | PostgreSQL phát hiện, hủy đúng một transaction (SQLSTATE `40P01`), dữ liệu nhất quán; backend retry | S10 — TC-CON-027, 028 |
| Checkout chéo (A mua X rồi Y, B mua Y rồi X) | **Thứ tự khóa ổn định**: giữ hàng theo `listing_variant_id` tăng dần; giải phóng theo `inventory_id` tăng dần → không deadlock | S11 — TC-CON-029, 030 |

## 3. Trách nhiệm của backend

1. Sắp xếp dòng giỏ theo `listing_variant_id` trước khi INSERT dòng đơn/giữ hàng (database không tự sắp thứ tự INSERT của ứng dụng).
2. Tính `checkout_request_hash` = SHA-256 của nội dung chuẩn hóa (danh sách listing variant × số lượng, địa chỉ, phương thức); gửi lại cùng key + cùng hash → trả đơn cũ; khác hash → lỗi `orders_idempotency_conflict` → HTTP 409.
3. Retry tối đa 3 lần với backoff cho `40P01` (deadlock) và `40001` (serialization, nếu sau này dùng); **không** retry lỗi ràng buộc nghiệp vụ (23xxx, 42501).
4. Đặt `SET LOCAL nova.actor_user_id` đầu mỗi transaction người dùng.
5. Giữ transaction ngắn; không chờ I/O bên ngoài khi đang giữ khóa.

## 4. Trạng thái dẫn xuất

| Dẫn xuất | Hàm | Khi nào chạy |
|---|---|---|
| `orders.status` | `nova.refresh_order_status` | Sau mỗi thay đổi trạng thái đơn con |
| `payments.status` từ allocation | `nova.refresh_payment_from_allocations` | Sau khi allocation COLLECTED/VOIDED |
| `orders.payment_status` | `nova.refresh_order_payment_status` | Sau payment/refund |
| Doanh thu shop | `nova.post_seller_order_revenue` | Đơn con DELIVERED/COMPLETED và allocation COLLECTED |
| Hoàn tiền | `nova.post_refund_ledger` | Refund SUCCEEDED |

Tất cả là SECURITY DEFINER, idempotent (ledger chặn trùng bằng `event_key`), nên gọi lại không tạo dữ liệu kép (TC-FIN-006).
