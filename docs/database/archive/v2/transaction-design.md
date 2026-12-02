> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Thiết kế giao dịch và xử lý đồng thời

## 1. Nguyên tắc

1. **Database bảo vệ bất biến, backend điều phối nghiệp vụ.** Trigger chỉ làm hai việc: (a) từ chối trạng thái sai, (b) cập nhật dữ liệu dẫn xuất (tồn, bộ đếm, lịch sử). Quyết định "khi nào xác nhận, gọi hãng vận chuyển nào, gửi email gì" thuộc backend.
2. **Mẫu "bộ đếm + CHECK + khóa dòng"** cho mọi giới hạn cộng dồn:
   `UPDATE parent SET counter = counter + n WHERE id = ?`. Lệnh này khóa dòng cha, các giao dịch khác phải xếp hàng. CHECK `counter <= limit` từ chối giao dịch vượt giới hạn.
   Dùng cho: tồn kho (`reserved ≤ on_hand`), voucher (`used_count ≤ usage_limit_total`), hoàn tiền (`refunded_amount ≤ amount`), số lượng trả (`return_claimed_quantity ≤ quantity`).
3. **Idempotency bằng UNIQUE**, không bằng "SELECT rồi INSERT": đơn hàng `(user_id, checkout_idempotency_key)`, webhook `(method, provider_event_id)`, thanh toán `idempotency_key`, `provider_reference`.
4. **Chuyển trạng thái chỉ một lần** nhờ điều kiện trên trạng thái nguồn (`WHERE status = 'ACTIVE'`) và trigger từ chối chuyển từ trạng thái cuối.

## 2. Mức cô lập (isolation)

Mặc định **READ COMMITTED**. Đánh giá:

| Mức | Hành vi với Nova | Kết luận |
|---|---|---|
| READ COMMITTED | UPDATE bị chặn bởi khóa dòng sẽ **đánh giá lại** WHERE/CHECK trên phiên bản mới nhất sau khi giao dịch kia commit. Bộ đếm luôn đúng. | **Dùng** (Spring mặc định) |
| REPEATABLE READ | Giao dịch thứ hai chạm dòng vừa bị sửa sẽ nhận lỗi `40001 serialization_failure`, vẫn an toàn nhưng phải retry. | Dùng cho báo cáo nhiều truy vấn cần snapshot nhất quán (read-only) |
| SERIALIZABLE | An toàn nhất, nhiều lỗi 40001 hơn | Không cần cho MVP |

Mọi bất biến quan trọng không phụ thuộc mức cô lập vì chúng nằm trong UPDATE nguyên tử + CHECK, không phải "đọc rồi quyết định".

## 3. Các thời điểm của tồn kho

| Sự kiện | on_hand | reserved | Cơ chế |
|---|---|---|---|
| Ghi sổ phiếu nhập (POSTED) | +n | | Trigger tạo movement RECEIPT |
| Checkout (đơn PENDING_CONFIRMATION) | | +n | INSERT `inventory_reservations` (ACTIVE) |
| Hủy trước khi bàn giao | | −n | Trigger đơn → reservation RELEASED (một lần) |
| Bàn giao vận chuyển (SHIPPING) | −n | −n | Trigger đơn → reservation CONSUMED → movement SALE_SHIPMENT |
| Giao thất bại, hàng hoàn về | +n | | movement DELIVERY_RETURN (shipment RETURNED) |
| Khách trả hàng còn tốt | +n | | movement RETURN_RESTOCK (dòng trả RESTOCK) |
| Kiểm kê / hàng hỏng | ±n | | ADJUSTMENT_IN/OUT, WRITE_OFF (có lý do) |

## 4. Checkout — một transaction

```
BEGIN;                                   -- READ COMMITTED
SET LOCAL nova.actor_user_id = '<customer id>';
INSERT INTO orders (..., checkout_idempotency_key) ON CONFLICT (user_id, checkout_idempotency_key) DO NOTHING RETURNING id;
   └─ không trả về id? → SELECT đơn đã có, trả kết quả cũ (HTTP 200, không tạo mới)
INSERT INTO order_items  ...   -- giá/tên đọc từ product_variants (server-side), snapshot
INSERT INTO inventory_reservations ... ORDER BY variant_id   -- khóa tồn theo thứ tự cố định
INSERT INTO order_discounts ...          -- khóa dòng voucher, tăng used_count
INSERT INTO payments ...                 -- COD: PENDING
DELETE FROM cart_items WHERE cart_id = ...
COMMIT;                                  -- deferred trigger kiểm tra tổng tiền = Σ dòng
```

Kịch bản này được hiện thực trong `nova_sim.place_order()` (chỉ dùng cho seed/test) để kiểm chứng toàn bộ trigger.

## 5. Các kịch bản tranh chấp — đã kiểm chứng bằng 2 phiên thật (dblink)

Mỗi test xác nhận phiên B **đang chờ khóa** (`pg_stat_activity.wait_event_type = 'Lock'`) trước khi phiên A commit.

| # | Kịch bản | Cơ chế | Kết quả đã kiểm chứng | Test |
|---|---|---|---|---|
| 01 | Hai khách mua món cuối cùng | UPDATE `reserved = reserved + 1` khóa dòng tồn; CHECK `reserved ≤ on_hand` | B chờ A → B lỗi `inventory_balances_reserved_le_on_hand_ck`; on_hand 1, reserved 1, chỉ 1 đơn | TC-CON-001..003 |
| 02 | Bấm đặt hàng nhiều lần (cùng key) | UNIQUE `(user_id, key)` + `ON CONFLICT DO NOTHING` | B chờ A → B trả **cùng id đơn**; 1 đơn, 1 giữ hàng | TC-CON-004..006 |
| 03 | Webhook gửi lại đồng thời | UNIQUE inbox `(method, provider_event_id)` | B chờ A → B nhận DUPLICATE; 1 event, 1 thanh toán thành công | TC-CON-007..010 |
| 04 | Voucher còn 1 lượt | UPDATE `used_count + 1`; CHECK ≤ limit | B chờ A → B lỗi `vouchers_used_count_ck`; used_count = 1 | TC-CON-011..013 |
| 05 | Hủy cùng một đơn hai lần | Khóa dòng đơn; hiệu ứng chỉ áp cho reservation ACTIVE | Giải phóng đúng 1 lần, lượt voucher trả 1 lần, 1 dòng lịch sử | TC-CON-014..016 |
| 06 | Hai nhân viên cập nhật cùng đơn | Optimistic lock `WHERE version = :v` + ma trận trạng thái | B cập nhật 0 dòng → backend trả 409; lịch sử chỉ có thay đổi của A | TC-CON-017..019 |
| 07 | Nhiều yêu cầu hoàn tiền / trả hàng đồng thời | UPDATE bộ đếm trên payments / order_items + CHECK | Yêu cầu vượt bị từ chối (`payments_refunded_ck`, `order_items_return_claimed_ck`) | TC-CON-020..023 |

## 6. Deadlock và thứ tự khóa

Deadlock xảy ra khi hai giao dịch khóa cùng tập dòng theo thứ tự ngược nhau. Quy ước bắt buộc cho backend:

1. **Giữ hàng / tiêu thụ / giải phóng theo `variant_id` tăng dần.** Trigger đơn hàng và `nova_sim` đều sắp xếp như vậy.
2. Thứ tự khóa giữa các bảng trong checkout: `orders` → `order_items` → `inventory_balances` (qua reservations) → `vouchers` → `payments`. Không đảo thứ tự ở chỗ khác.
3. Giữ transaction **ngắn**: không gọi API bên ngoài (cổng thanh toán, hãng vận chuyển) khi đang mở transaction. Gọi trước hoặc sau, kết nối bằng idempotency key.
4. `lock_timeout = 5s` cho `nova_app`: thà lỗi sớm còn hơn treo pool.

PostgreSQL tự phát hiện deadlock sau `deadlock_timeout = 1s` và hủy một giao dịch (`40P01`). `log_lock_waits = on` ghi log để điều tra.

## 7. Chính sách retry ở backend (Phase 02)

| SQLSTATE | Ý nghĩa | Hành động |
|---|---|---|
| `40001` serialization_failure, `40P01` deadlock_detected | Xung đột tạm thời | Retry toàn bộ transaction, tối đa 3 lần, backoff 50–200 ms có jitter |
| `55P03` lock_not_available (lock_timeout) | Chờ khóa quá lâu | Retry 1 lần, sau đó báo bận (HTTP 503) |
| `23505` unique_violation | Trùng | Không retry. Ánh xạ theo tên constraint (ví dụ `orders_idempotency_uk` → trả đơn cũ) |
| `23514` check_violation | Vi phạm quy tắc | Không retry. Ánh xạ tên constraint → lỗi nghiệp vụ (backend-handoff.md) |
| Optimistic lock (0 dòng cập nhật) | Dữ liệu đã đổi | Không tự retry. HTTP 409, client tải lại |

Retry chỉ an toàn khi thao tác có **idempotency key**. Checkout và thanh toán đều có.
