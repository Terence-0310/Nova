-- =============================================================================
-- Demo after-sales: verified-purchase reviews (marked is_sample), returns,
-- refunds, warranty claims and support tickets. All produced through the real
-- triggers (quantity counters, status history in ticket threads, refund caps).
-- =============================================================================
\set ON_ERROR_STOP on

-- ---------------------------------------------------------------- reviews (sample)
INSERT INTO nova.product_reviews (order_item_id, user_id, product_id, variant_id, rating, title, content, status,
                                  moderated_by, moderated_at, moderation_note, is_sample, created_at)
SELECT i.id, o.user_id, i.product_id, i.variant_id,
       (ARRAY[5, 5, 4, 5, 4, 3, 5, 4, 5, 2])[1 + (rn % 10)],
       (ARRAY['Rất đáng tiền', 'Đúng mô tả', 'Ổn trong tầm giá', 'Màu xinh', 'Giao nhanh',
              'Tạm được', 'Sẽ mua lại', 'Dùng tốt', 'Đóng gói cẩn thận', 'Chưa như kỳ vọng'])[1 + (rn % 10)],
       '[Đánh giá mẫu cho môi trường phát triển] ' ||
       (ARRAY['Sản phẩm dùng ổn định sau hai tuần.', 'Kích thước đúng như thông tin Nova Fit.',
              'Chất liệu ổn, giá hợp lý cho sinh viên.', 'Màu pastel đẹp hơn ảnh.', 'Nhận hàng sau 2 ngày.',
              'Dùng được nhưng dây hơi ngắn.', 'Mua thêm một cái tặng bạn.', 'Kết nối nhanh, không lỗi.',
              'Hộp còn nguyên, có hướng dẫn.', 'Hơi ồn hơn mình nghĩ.'])[1 + (rn % 10)],
       CASE WHEN rn IN (23, 24) THEN 'PENDING' WHEN rn = 22 THEN 'REJECTED' ELSE 'APPROVED' END,
       CASE WHEN rn NOT IN (23, 24) THEN (SELECT id FROM nova.users WHERE email = 'staff.cskh@nova.example.com') END,
       CASE WHEN rn NOT IN (23, 24) THEN o.completed_at + interval '2 days' END,
       CASE WHEN rn = 22 THEN 'Nội dung chứa thông tin liên hệ cá nhân' END,
       true,
       o.completed_at + interval '1 day'
FROM (SELECT i.*, row_number() OVER (ORDER BY i.id) AS rn
      FROM nova.order_items i JOIN nova.orders o ON o.id = i.order_id WHERE o.status = 'COMPLETED') i
JOIN nova.orders o ON o.id = i.order_id
WHERE i.rn <= 24;

-- ---------------------------------------------------------------- returns
DO $$
DECLARE
    c_cskh  bigint := nova_sim.user_id('staff.cskh@nova.example.com');
    c_kho   bigint := nova_sim.user_id('staff.kho@nova.example.com');
    r       record;
    v_ticket bigint;
    v_rr    bigint;
    v_rri   bigint;
    v_case  integer := 0;
BEGIN
    -- Pick 4 distinct lines from different completed/delivered orders.
    FOR r IN
        SELECT DISTINCT ON (o.id) o.id AS order_id, o.user_id, o.status, o.delivered_at, i.id AS item_id,
               i.quantity, i.line_total, i.variant_id, p.id AS payment_id
        FROM nova.orders o
        JOIN nova.order_items i ON i.order_id = o.id
        JOIN nova.payments p ON p.order_id = o.id AND p.status = 'SUCCEEDED'
        WHERE o.status IN ('COMPLETED', 'DELIVERED') AND o.delivered_at < '2026-11-28'
          AND NOT EXISTS (SELECT 1 FROM nova.product_reviews pr WHERE pr.order_item_id = i.id)
        ORDER BY o.id DESC, i.id
        LIMIT 4
    LOOP
        v_case := v_case + 1;
        PERFORM nova_sim.set_actor(r.user_id);
        INSERT INTO nova.support_tickets (customer_id, order_id, order_item_id, category, subject, priority, due_at, created_at)
        VALUES (r.user_id, r.order_id, r.item_id, 'RETURN',
                (ARRAY['Hub không xuất hình với laptop của tôi', 'Sản phẩm lỗi sau 3 ngày',
                       'Muốn đổi ý trả hàng', 'Hộp bị móp khi nhận'])[v_case],
                'NORMAL', r.delivered_at + interval '5 days', r.delivered_at + interval '1 day')
        RETURNING id INTO v_ticket;
        INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at)
        VALUES (v_ticket, r.user_id, 'CUSTOMER_MESSAGE', 'Mình muốn trả sản phẩm này, nhờ Nova hỗ trợ.', r.delivered_at + interval '1 day');

        INSERT INTO nova.return_requests (order_id, ticket_id, reason_code, customer_note, requested_at, created_at)
        VALUES (r.order_id, v_ticket,
                (ARRAY['NOT_COMPATIBLE', 'DEFECTIVE', 'CHANGED_MIND', 'DAMAGED_IN_TRANSIT'])[v_case],
                'Yêu cầu đổi trả mẫu', r.delivered_at + interval '1 day', r.delivered_at + interval '1 day')
        RETURNING id INTO v_rr;
        INSERT INTO nova.return_request_items (return_request_id, order_id, order_item_id, quantity)
        VALUES (v_rr, r.order_id, r.item_id, 1)
        RETURNING id INTO v_rri;

        PERFORM nova_sim.set_actor(c_cskh);
        INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at)
        VALUES (v_ticket, c_cskh, 'STAFF_REPLY', 'Nova đã nhận yêu cầu, bạn vui lòng giữ nguyên phụ kiện kèm theo nhé.',
                r.delivered_at + interval '1 day 2 hours');
        UPDATE nova.support_tickets SET status = 'IN_PROGRESS', assigned_to = c_cskh WHERE id = v_ticket;

        IF v_case IN (1, 2) THEN
            UPDATE nova.return_requests SET status = 'APPROVED', resolution = 'REFUND',
                   decided_at = r.delivered_at + interval '1 day 3 hours' WHERE id = v_rr;
            UPDATE nova.return_requests SET status = 'RECEIVED', received_at = r.delivered_at + interval '3 days' WHERE id = v_rr;
            UPDATE nova.return_request_items
               SET item_condition = CASE v_case WHEN 1 THEN 'OPENED_GOOD' ELSE 'DEFECTIVE' END,
                   restock_decision = CASE v_case WHEN 1 THEN 'RESTOCK' ELSE 'WRITE_OFF' END
             WHERE id = v_rri;
            IF v_case = 1 THEN   -- good item goes back on sale
                PERFORM nova_sim.set_actor(c_kho);
                INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after,
                                                      return_request_item_id, reason, occurred_at)
                SELECT w.id, r.variant_id, 'RETURN_RESTOCK', 1, 0, v_rri, 'Nhập lại hàng đổi trả còn tốt', r.delivered_at + interval '3 days'
                FROM nova.warehouses w WHERE w.code = 'HCM-01';
                PERFORM nova_sim.set_actor(c_cskh);
            END IF;
            -- refund = what the customer paid for one unit of this line
            INSERT INTO nova.refunds (payment_id, order_id, return_request_id, amount, reason, idempotency_key, requested_at, created_at)
            VALUES (r.payment_id, r.order_id, v_rr, r.line_total / r.quantity, 'Hoàn tiền đổi trả', gen_random_uuid(),
                    r.delivered_at + interval '3 days', r.delivered_at + interval '3 days');
            UPDATE nova.refunds SET status = 'SUCCEEDED', provider_reference = 'RFREF-RT' || v_rr,
                   processed_at = r.delivered_at + interval '4 days' WHERE return_request_id = v_rr;
            UPDATE nova.return_requests SET status = 'COMPLETED', completed_at = r.delivered_at + interval '4 days' WHERE id = v_rr;
            UPDATE nova.support_tickets SET status = 'RESOLVED', resolved_at = r.delivered_at + interval '4 days' WHERE id = v_ticket;
        ELSIF v_case = 3 THEN
            UPDATE nova.return_requests SET status = 'REJECTED', decided_at = r.delivered_at + interval '2 days',
                   staff_note = 'Sản phẩm đã qua sử dụng, không thuộc trường hợp đổi trả do đổi ý' WHERE id = v_rr;
            UPDATE nova.support_tickets SET status = 'RESOLVED', resolved_at = r.delivered_at + interval '2 days' WHERE id = v_ticket;
            UPDATE nova.support_tickets SET status = 'CLOSED', closed_at = r.delivered_at + interval '5 days' WHERE id = v_ticket;
        END IF;   -- case 4 stays REQUESTED / IN_PROGRESS
    END LOOP;
END $$;

-- ---------------------------------------------------------------- warranty claims
DO $$
DECLARE
    c_cskh bigint := nova_sim.user_id('staff.cskh@nova.example.com');
    r      record;
    v_ticket bigint;
    v_claim bigint;
    v_case integer := 0;
BEGIN
    FOR r IN
        SELECT wr.id AS record_id, wr.order_item_id, oi.order_id, o.user_id, o.delivered_at
        FROM nova.warranty_records wr
        JOIN nova.order_items oi ON oi.id = wr.order_item_id
        JOIN nova.orders o ON o.id = oi.order_id
        WHERE o.status = 'COMPLETED' AND o.delivered_at < '2026-11-01'
          AND oi.return_claimed_quantity = 0
        ORDER BY wr.id
        LIMIT 3
    LOOP
        v_case := v_case + 1;
        PERFORM nova_sim.set_actor(r.user_id);
        INSERT INTO nova.support_tickets (customer_id, order_id, order_item_id, category, subject, created_at)
        VALUES (r.user_id, r.order_id, r.order_item_id, 'WARRANTY',
                (ARRAY['Sản phẩm không lên nguồn', 'Phím bị liệt sau 1 tháng', 'Thiết bị bị nứt vỏ'])[v_case],
                r.delivered_at + interval '20 days')
        RETURNING id INTO v_ticket;
        INSERT INTO nova.warranty_claims (warranty_record_id, ticket_id, quantity, issue_description, submitted_at, created_at)
        VALUES (r.record_id, v_ticket, 1, 'Mô tả lỗi mẫu cho môi trường phát triển', r.delivered_at + interval '20 days',
                r.delivered_at + interval '20 days')
        RETURNING id INTO v_claim;

        PERFORM nova_sim.set_actor(c_cskh);
        IF v_case >= 2 THEN
            INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at)
            VALUES (v_ticket, c_cskh, 'STAFF_REPLY', 'Bạn gửi giúp Nova video lỗi để kiểm tra nhé.', r.delivered_at + interval '20 days 3 hours');
            UPDATE nova.support_tickets SET status = 'IN_PROGRESS', assigned_to = c_cskh WHERE id = v_ticket;
            UPDATE nova.warranty_claims SET status = 'IN_REVIEW' WHERE id = v_claim;
        END IF;
        IF v_case = 2 THEN
            UPDATE nova.warranty_claims SET status = 'APPROVED', resolution = 'REPLACE',
                   resolution_note = 'Đổi sản phẩm mới cùng mã', decided_at = r.delivered_at + interval '22 days' WHERE id = v_claim;
            UPDATE nova.warranty_claims SET status = 'COMPLETED', completed_at = r.delivered_at + interval '25 days' WHERE id = v_claim;
            UPDATE nova.support_tickets SET status = 'RESOLVED' WHERE id = v_ticket;
            UPDATE nova.support_tickets SET status = 'CLOSED' WHERE id = v_ticket;
        ELSIF v_case = 3 THEN
            UPDATE nova.warranty_claims SET status = 'REJECTED', decided_at = r.delivered_at + interval '22 days',
                   resolution_note = 'Hư hỏng do rơi vỡ, ngoài phạm vi bảo hành' WHERE id = v_claim;
            UPDATE nova.support_tickets SET status = 'RESOLVED' WHERE id = v_ticket;
        END IF;
    END LOOP;
END $$;

-- ---------------------------------------------------------------- general tickets
DO $$
DECLARE
    c_cskh bigint := nova_sim.user_id('staff.cskh@nova.example.com');
    v_user bigint := nova_sim.user_id('chi.le@example.com');
    v_ticket bigint;
    v_order bigint;
BEGIN
    PERFORM nova_sim.set_actor(v_user);
    INSERT INTO nova.support_tickets (customer_id, category, subject, created_at)
    VALUES (v_user, 'COMPATIBILITY', 'Hub 6-in-1 có dùng được với Dell Inspiron 15 không?', '2026-11-30 20:00+07')
    RETURNING id INTO v_ticket;
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at) VALUES
        (v_ticket, v_user, 'CUSTOMER_MESSAGE', 'Máy mình là Inspiron 15 3530, muốn xuất HDMI ra màn hình.', '2026-11-30 20:00+07');
    PERFORM nova_sim.set_actor(c_cskh);
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at) VALUES
        (v_ticket, c_cskh, 'INTERNAL_NOTE', 'Theo Nova Fit: CONDITIONAL, không xuất HDMI qua USB-C máy này.', '2026-11-30 21:00+07'),
        (v_ticket, c_cskh, 'STAFF_REPLY', 'Cổng USB-C của máy bạn chỉ truyền dữ liệu nên hub không xuất HDMI được. Bạn có thể dùng cáp HDMI trực tiếp nhé.', '2026-11-30 21:05+07');
    UPDATE nova.support_tickets SET status = 'WAITING_CUSTOMER', assigned_to = c_cskh WHERE id = v_ticket;

    SELECT id, user_id INTO v_order, v_user FROM nova.orders WHERE status = 'SHIPPING' ORDER BY id LIMIT 1;
    PERFORM nova_sim.set_actor(v_user);
    INSERT INTO nova.support_tickets (customer_id, order_id, category, subject, priority, created_at)
    VALUES (v_user, v_order, 'SHIPPING', 'Đơn hàng khi nào tới?', 'LOW', '2026-12-01 09:00+07')
    RETURNING id INTO v_ticket;
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body, created_at) VALUES
        (v_ticket, v_user, 'CUSTOMER_MESSAGE', 'Mình cần hàng trước thứ Sáu.', '2026-12-01 09:00+07');
END $$;
