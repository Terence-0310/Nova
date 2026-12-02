-- =============================================================================
-- Nova v3 marketplace — business queries (reference SQL for Phase 02 repositories/reports).
-- Each block starts with "-- name: Qxx | description"; psql variables:
--   :user_id :store_id :device_id :variant_id :search :days
-- REPORTING DEFINITIONS
--   * GMV (platform)            = Σ seller_orders.total_amount of seller orders DELIVERED/COMPLETED
--                                 (goods + store shipping fee, customer money). GMV is NOT Nova revenue.
--   * Nova commission revenue   = Σ COMMISSION_DEBIT − Σ COMMISSION_REVERSAL (ledger, by posting date).
--   * Store net sales           = Σ SALE_CREDIT − Σ REFUND_DEBIT of the store.
--   * Store payable balance     = Σ signed_amount of the store ledger;
--     outstanding payable       = Σ entries not yet in a PAID settlement.
--   * Cancelled seller orders never count; refunds are deducted on their posting date.
-- =============================================================================

-- name: Q01 | Catalog công khai: sản phẩm có ít nhất một offer, mới nhất trước, kèm giá thấp nhất
SELECT p.id, p.slug, p.name, o.price_from, o.stores
FROM nova.products p
CROSS JOIN LATERAL (SELECT min(pub.price_vnd) AS price_from, count(DISTINCT pub.store_id) AS stores
                    FROM nova.v_public_listing_variants pub WHERE pub.product_id = p.id) o
WHERE p.status = 'ACTIVE' AND o.stores > 0
ORDER BY p.published_at DESC, p.id DESC
LIMIT 20;

-- name: Q02 | Tìm kiếm không dấu trên catalog công khai
SELECT p.id, p.name, min(pub.price_vnd) AS price_from
FROM nova.products p
JOIN nova.v_public_listing_variants pub ON pub.product_id = p.id
WHERE p.status = 'ACTIVE' AND nova.f_search_key(p.name) LIKE '%' || nova.f_search_key(:'search') || '%'
GROUP BY p.id
ORDER BY price_from
LIMIT 20;

-- name: Q03 | So sánh offer của nhiều shop cho một biến thể chuẩn (giá, tồn, thời gian chuẩn bị)
SELECT pub.store_name, pub.seller_sku, pub.price_vnd, pub.handling_days,
       (SELECT coalesce(sum(i.available), 0) FROM nova.inventories i WHERE i.listing_variant_id = pub.listing_variant_id) AS available
FROM nova.v_public_listing_variants pub
WHERE pub.product_variant_id = :variant_id
ORDER BY pub.price_vnd, pub.handling_days
LIMIT 20;

-- name: Q04 | Nova Fit: offer công khai tương thích với thiết bị (kết luận dùng chung theo biến thể chuẩn)
SELECT pub.title, pub.store_name, pub.price_vnd, vc.status, vc.conditions
FROM nova.variant_compatibilities vc
JOIN nova.v_public_listing_variants pub ON pub.product_variant_id = vc.variant_id
WHERE vc.device_model_id = :device_id AND vc.status IN ('VERIFIED_COMPATIBLE', 'CONDITIONAL_COMPATIBLE')
ORDER BY vc.status DESC, pub.price_vnd
LIMIT 50;

-- name: Q05 | Quản lý sản phẩm của shop: listing, trạng thái duyệt, tồn khả dụng
SELECT pl.listing_code, coalesce(pl.title_override, p.name) AS title, pl.moderation_status, pl.listing_status,
       lv.seller_sku, lv.price_vnd, coalesce(i.on_hand, 0) AS on_hand, coalesce(i.available, 0) AS available
FROM nova.product_listings pl
JOIN nova.products p ON p.id = pl.product_id
JOIN nova.listing_variants lv ON lv.listing_id = pl.id
LEFT JOIN nova.inventories i ON i.listing_variant_id = lv.id
WHERE pl.store_id = :store_id
ORDER BY pl.updated_at DESC, lv.seller_sku
LIMIT 50;

-- name: Q06 | Tồn khả dụng của các SKU trong giỏ (kiểm tra trước checkout)
SELECT lv.id, lv.seller_sku, coalesce(sum(i.available), 0) AS available
FROM nova.listing_variants lv
LEFT JOIN nova.inventories i ON i.listing_variant_id = lv.id
WHERE lv.id IN (SELECT listing_variant_id FROM nova.cart_items ci JOIN nova.carts c ON c.id = ci.cart_id WHERE c.user_id = :user_id
                UNION SELECT listing_variant_id FROM nova.order_items WHERE order_id = (SELECT max(id) FROM nova.orders WHERE user_id = :user_id))
GROUP BY lv.id;

-- name: Q07 | Lịch sử đơn của khách: đơn cha + từng đơn con theo shop
SELECT o.order_code, o.status, o.payment_status, o.total_amount, o.placed_at,
       (SELECT jsonb_agg(jsonb_build_object('code', so.seller_order_code, 'store', so.store_name, 'status', so.status, 'total', so.total_amount)
                         ORDER BY so.seller_order_code) FROM nova.seller_orders so WHERE so.order_id = o.id) AS seller_orders
FROM nova.orders o
WHERE o.user_id = :user_id
ORDER BY o.placed_at DESC
LIMIT 20;

-- name: Q08 | Dashboard đơn của shop: đơn con cần xử lý, cũ nhất trước
SELECT so.seller_order_code, so.status, so.placed_at, so.total_amount
FROM nova.seller_orders so
WHERE so.store_id = :store_id AND so.status IN ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING')
ORDER BY so.status, so.placed_at
LIMIT 50;

-- name: Q09 | Doanh thu thuần của shop theo tháng (ledger)
SELECT date_trunc('month', e.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month,
       sum(e.signed_amount) FILTER (WHERE e.entry_type = 'SALE_CREDIT') AS sales,
       -sum(e.signed_amount) FILTER (WHERE e.entry_type = 'REFUND_DEBIT') AS refunds,
       -sum(e.signed_amount) FILTER (WHERE e.entry_type IN ('COMMISSION_DEBIT', 'COMMISSION_REVERSAL')) AS commission,
       sum(e.signed_amount) AS payable
FROM nova.seller_ledger_entries e
WHERE e.store_id = :store_id
GROUP BY 1 ORDER BY 1;

-- name: Q10 | GMV nền tảng theo ngày (N ngày gần nhất) — không phải doanh thu Nova
SELECT (so.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, count(*) AS seller_orders, sum(so.total_amount) AS gmv
FROM nova.seller_orders so
WHERE so.delivered_at >= now() - make_interval(days => :days) AND so.status IN ('DELIVERED', 'COMPLETED')
GROUP BY 1 ORDER BY 1;

-- name: Q11 | Doanh thu hoa hồng của Nova theo tháng, 3 tháng gần nhất (sau đảo hoa hồng do hoàn tiền)
SELECT date_trunc('month', e.occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month,
       -sum(e.signed_amount) AS net_commission
FROM nova.seller_ledger_entries e
WHERE e.occurred_at >= date_trunc('month', now()) - interval '2 months'
  AND e.entry_type IN ('COMMISSION_DEBIT', 'COMMISSION_REVERSAL')
GROUP BY 1 ORDER BY 1;

-- name: Q12 | Công nợ phải trả nhà bán, top 20 shop
--   outstanding = Σ ledger − Σ kỳ PAID (settlement.total_amount = Σ settlement_items, DB-enforced);
--   eligible_now = phần đã qua thời gian giữ tiền (kỳ PAID chỉ chứa bút toán đã đủ điều kiện).
WITH bal AS (SELECT store_id, sum(signed_amount) AS total, sum(signed_amount) FILTER (WHERE available_at <= now()) AS eligible
             FROM nova.seller_ledger_entries GROUP BY store_id),
     paid AS (SELECT store_id, sum(total_amount) AS total FROM nova.settlements WHERE status = 'PAID' GROUP BY store_id)
SELECT s.id AS store_id, s.name,
       bal.total - coalesce(paid.total, 0) AS outstanding,
       coalesce(bal.eligible, 0) - coalesce(paid.total, 0) AS eligible_now
FROM bal
JOIN nova.stores s ON s.id = bal.store_id
LEFT JOIN paid ON paid.store_id = bal.store_id
ORDER BY outstanding DESC
LIMIT 20;

-- name: Q13 | Đối soát kỳ: tổng kỳ = Σ bút toán = Σ chi trả thành công
SELECT st.settlement_code, st.status, st.total_amount, st.approved_amount, st.paid_amount,
       (SELECT sum(amount) FROM nova.settlement_items si WHERE si.settlement_id = st.id) AS items_total,
       (SELECT coalesce(sum(amount), 0) FROM nova.payouts p WHERE p.settlement_id = st.id AND p.status = 'SUCCEEDED') AS paid_out
FROM nova.settlements st
WHERE st.store_id = :store_id
ORDER BY st.period_start DESC;

-- name: Q14 | Báo cáo hoàn tiền và đổi trả theo shop (N ngày)
SELECT so.store_id, count(DISTINCT rf.id) AS refunds, coalesce(sum(rf.amount), 0) AS refunded,
       count(DISTINCT rr.id) AS returns, count(DISTINCT rr.id) FILTER (WHERE rr.reason_code = 'NOT_COMPATIBLE') AS not_compatible
FROM nova.seller_orders so
LEFT JOIN nova.refunds rf ON rf.seller_order_id = so.id AND rf.status = 'SUCCEEDED' AND rf.processed_at >= now() - make_interval(days => :days)
LEFT JOIN nova.return_requests rr ON rr.seller_order_id = so.id AND rr.requested_at >= now() - make_interval(days => :days)
WHERE so.delivered_at >= now() - make_interval(days => :days)
GROUP BY so.store_id
ORDER BY refunded DESC
LIMIT 20;

-- name: Q15 | Nova Picks: combo còn đủ hàng, "giá từ" theo offer hiện tại
SELECT bundle_id, code, required_price, full_price
FROM nova.v_bundle_pricing
WHERE status = 'ACTIVE' AND all_items_active AND all_items_in_stock
ORDER BY required_price
LIMIT 20;
