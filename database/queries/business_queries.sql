-- =============================================================================
-- Nova — business queries (reference SQL for the Phase 02 repositories and reports).
-- Each query starts with "-- name: Qxx | description" and uses psql variables:
--   :user_id :device_id :category_id :brand_id :min_price :max_price :search :budget :days
-- Run one block with psql -v user_id=42 ... or let scripts/perf-db.ps1 EXPLAIN them all.
--
-- REPORTING DEFINITIONS (used by Q09–Q14):
--   * Đơn ghi nhận doanh thu = order with delivered_at IS NOT NULL (DELIVERED or COMPLETED,
--     or later returned). Cancelled-before-delivery orders never count.
--   * Doanh thu hàng hóa thuần (net merchandise revenue) = Σ order_items.line_total
--     (after voucher allocation), recognised on the delivery date (Asia/Ho_Chi_Minh),
--     MINUS successful refunds linked to returns, on the refund date.
--     Shipping fees paid by the customer are NOT merchandise revenue.
--   * Giá vốn (COGS) = Σ order_items.unit_cost × quantity (cost snapshot at checkout).
--   * Lãi gộp = revenue - COGS.
--   * Đơn hoàn thành = status COMPLETED.
--   * Tỷ lệ hủy = cancelled orders / placed orders, by placement month.
--   * Tỷ lệ trả hàng = units in COMPLETED return requests / units delivered, by delivery month.
-- =============================================================================

-- name: Q01 | Danh sách sản phẩm đang bán, mới nhất trước, phân trang (giá từ, ảnh đại diện)
SELECT p.id, p.slug, p.name, p.published_at,
       (SELECT min(v.price) FROM nova.product_variants v WHERE v.product_id = p.id AND v.status = 'ACTIVE') AS price_from,
       (SELECT im.url FROM nova.product_images im WHERE im.product_id = p.id AND im.is_primary) AS thumbnail
FROM nova.products p
WHERE p.status = 'ACTIVE'
ORDER BY p.published_at DESC, p.id DESC
LIMIT 20 OFFSET 0;

-- name: Q02 | Tìm kiếm theo tên, không phân biệt dấu ("ban phim" tìm được "Bàn phím")
SELECT p.id, p.name, p.slug
FROM nova.products p
WHERE p.status = 'ACTIVE'
  AND nova.f_search_key(p.name) LIKE '%' || nova.f_search_key(:'search') || '%'
ORDER BY p.published_at DESC
LIMIT 20;

-- name: Q03 | Lọc theo danh mục + thương hiệu + khoảng giá, sắp xếp theo giá
SELECT p.id, p.name, min(v.price) AS price_from
FROM nova.products p
JOIN nova.product_variants v ON v.product_id = p.id AND v.status = 'ACTIVE'
WHERE p.status = 'ACTIVE' AND p.category_id = :category_id AND p.brand_id = :brand_id
  AND v.price BETWEEN :min_price AND :max_price
GROUP BY p.id
ORDER BY price_from, p.id
LIMIT 20;

-- name: Q04 | Nova Fit: SKU tương thích với thiết bị của khách (đã xác minh hoặc có điều kiện)
SELECT v.sku, p.name, v.variant_name, v.price, vc.status, vc.conditions, vc.verified_at
FROM nova.variant_compatibilities vc
JOIN nova.product_variants v ON v.id = vc.variant_id AND v.status = 'ACTIVE'
JOIN nova.products p ON p.id = v.product_id AND p.status = 'ACTIVE'
WHERE vc.device_model_id = :device_id
  AND vc.status IN ('VERIFIED_COMPATIBLE', 'CONDITIONAL_COMPATIBLE')
ORDER BY vc.status DESC, v.price
LIMIT 50;

-- name: Q05 | Nova Picks: combo đang bán, đủ hàng, trong ngân sách
SELECT bp.bundle_id, bp.code, bp.required_price, bp.full_price
FROM nova.v_bundle_pricing bp
WHERE bp.status = 'ACTIVE' AND bp.all_items_active AND bp.all_items_in_stock
  AND bp.required_price <= :budget
ORDER BY bp.required_price DESC
LIMIT 20;

-- name: Q06 | Tồn kho khả dụng của các SKU trong giỏ (kiểm tra trước checkout)
SELECT v.sku, coalesce(sum(b.available), 0) AS available
FROM nova.product_variants v
LEFT JOIN nova.inventory_balances b ON b.variant_id = v.id
WHERE v.id IN (SELECT variant_id FROM nova.order_items WHERE order_id = (SELECT max(id) FROM nova.orders WHERE user_id = :user_id))
GROUP BY v.sku;

-- name: Q07 | Lịch sử đơn hàng của khách (mới nhất trước)
SELECT o.order_code, o.status, o.payment_status, o.total_amount, o.placed_at
FROM nova.orders o
WHERE o.user_id = :user_id
ORDER BY o.placed_at DESC
LIMIT 20;

-- name: Q08 | Hàng đợi xử lý cho nhân viên (cũ nhất trước)
SELECT o.order_code, o.status, o.placed_at, o.total_amount
FROM nova.orders o
WHERE o.status IN ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING')
ORDER BY o.status, o.placed_at
LIMIT 50;

-- name: Q09 | Doanh thu hàng hóa thuần theo ngày (N ngày gần nhất, giờ Việt Nam)
WITH sales AS (
    SELECT (o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, sum(i.line_total) AS gross
    FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
    WHERE o.delivered_at >= now() - make_interval(days => :days)
    GROUP BY 1),
refunds AS (
    SELECT (r.processed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day, sum(r.amount) AS refunded
    FROM nova.refunds r
    WHERE r.status = 'SUCCEEDED' AND r.return_request_id IS NOT NULL AND r.processed_at >= now() - make_interval(days => :days)
    GROUP BY 1)
SELECT coalesce(s.day, r.day) AS day, coalesce(s.gross, 0) AS gross_revenue, coalesce(r.refunded, 0) AS return_refunds,
       coalesce(s.gross, 0) - coalesce(r.refunded, 0) AS net_revenue
FROM sales s FULL JOIN refunds r ON r.day = s.day
ORDER BY 1;

-- name: Q10 | Doanh thu, giá vốn, lãi gộp theo tháng
SELECT date_trunc('month', o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month,
       count(DISTINCT o.id) AS delivered_orders,
       sum(i.line_total) AS revenue,
       sum(i.unit_cost * i.quantity) AS cogs,
       sum(i.line_total) - sum(i.unit_cost * i.quantity) AS gross_profit
FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
WHERE o.delivered_at IS NOT NULL
GROUP BY 1 ORDER BY 1;

-- name: Q11 | Top 10 sản phẩm bán chạy N ngày gần nhất (đã giao, trừ đơn vị trả)
SELECT i.product_id, max(i.product_name) AS product_name,
       sum(i.quantity) - coalesce(sum(ret.qty), 0) AS units_sold
FROM nova.orders o
JOIN nova.order_items i ON i.order_id = o.id
LEFT JOIN LATERAL (SELECT sum(ri.quantity) AS qty FROM nova.return_request_items ri
                   JOIN nova.return_requests rr ON rr.id = ri.return_request_id AND rr.status = 'COMPLETED'
                   WHERE ri.order_item_id = i.id) ret ON true
WHERE o.delivered_at >= now() - make_interval(days => :days)
GROUP BY i.product_id
ORDER BY units_sold DESC
LIMIT 10;

-- name: Q12 | Lãi gộp theo sản phẩm (toàn thời gian, top 20)
SELECT i.product_id, max(i.product_name) AS product_name, sum(i.line_total) AS revenue,
       sum(i.unit_cost * i.quantity) AS cogs,
       round(100.0 * (sum(i.line_total) - sum(i.unit_cost * i.quantity)) / nullif(sum(i.line_total), 0), 1) AS margin_pct
FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
WHERE o.delivered_at IS NOT NULL
GROUP BY i.product_id
ORDER BY sum(i.line_total) - sum(i.unit_cost * i.quantity) DESC
LIMIT 20;

-- name: Q13 | Tỷ lệ hủy đơn theo tháng đặt hàng
SELECT date_trunc('month', placed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month,
       count(*) AS placed,
       count(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
       round(100.0 * count(*) FILTER (WHERE status = 'CANCELLED') / count(*), 2) AS cancel_rate_pct
FROM nova.orders
WHERE placed_at >= now() - interval '12 months'
GROUP BY 1 ORDER BY 1;

-- name: Q14 | Tỷ lệ trả hàng theo tháng giao (và riêng lý do sai tương thích)
WITH delivered AS (
    SELECT date_trunc('month', o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month, sum(i.quantity) AS units
    FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
    WHERE o.delivered_at IS NOT NULL GROUP BY 1),
returned AS (
    SELECT date_trunc('month', o.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month,
           sum(ri.quantity) AS units,
           sum(ri.quantity) FILTER (WHERE rr.reason_code = 'NOT_COMPATIBLE') AS not_compatible_units
    FROM nova.return_requests rr
    JOIN nova.return_request_items ri ON ri.return_request_id = rr.id
    JOIN nova.orders o ON o.id = rr.order_id
    WHERE rr.status = 'COMPLETED' GROUP BY 1)
SELECT d.month, d.units AS delivered_units, coalesce(r.units, 0) AS returned_units,
       round(100.0 * coalesce(r.units, 0) / d.units, 2) AS return_rate_pct,
       round(100.0 * coalesce(r.not_compatible_units, 0) / d.units, 2) AS not_compatible_rate_pct
FROM delivered d LEFT JOIN returned r USING (month)
ORDER BY d.month;

-- name: Q15 | Bảo hành còn hiệu lực của một khách hàng
SELECT w.warranty_code, i.product_name, i.variant_name, w.starts_on, w.ends_on, i.warranty_provider
FROM nova.orders o
JOIN nova.order_items i ON i.order_id = o.id
JOIN nova.warranty_records w ON w.order_item_id = i.id
WHERE o.user_id = :user_id AND w.status = 'ACTIVE'
  AND w.ends_on >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
ORDER BY w.ends_on;

-- name: Q16 | Voucher khách còn dùng được lúc này
SELECT v.code, v.name, v.target, v.discount_type, v.discount_value, v.max_discount_amount, v.min_order_amount, v.ends_at
FROM nova.vouchers v
WHERE v.status = 'ACTIVE' AND now() >= v.starts_at AND now() < v.ends_at
  AND (v.usage_limit_total IS NULL OR v.used_count < v.usage_limit_total)
  AND (SELECT count(*) FROM nova.order_discounts d JOIN nova.orders o ON o.id = d.order_id
       WHERE d.voucher_id = v.id AND d.voucher_released_at IS NULL AND o.user_id = :user_id) < v.usage_limit_per_user
ORDER BY v.ends_at;
