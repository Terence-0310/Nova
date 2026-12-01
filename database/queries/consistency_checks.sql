-- =============================================================================
-- Data consistency audit. Returns ONE ROW PER VIOLATION (empty result = healthy).
-- Used after seeding, by the test suite, and after a restore.
--   psql -f database/queries/consistency_checks.sql
-- =============================================================================
WITH
ledger AS (
    SELECT warehouse_id, variant_id, sum(quantity_delta) AS qty
    FROM nova.inventory_movements GROUP BY warehouse_id, variant_id),
held AS (
    SELECT warehouse_id, variant_id, sum(quantity) AS qty
    FROM nova.inventory_reservations WHERE status = 'ACTIVE' GROUP BY warehouse_id, variant_id),
paid AS (
    SELECT order_id, sum(amount) FILTER (WHERE status = 'SUCCEEDED') AS paid FROM nova.payments GROUP BY order_id)
SELECT 'BR-INV-001 on_hand != Σ movements' AS rule, format('wh=%s variant=%s on_hand=%s ledger=%s', b.warehouse_id, b.variant_id, b.on_hand, coalesce(l.qty, 0)) AS detail
FROM nova.inventory_balances b LEFT JOIN ledger l USING (warehouse_id, variant_id)
WHERE b.on_hand <> coalesce(l.qty, 0)
UNION ALL
SELECT 'BR-INV-002 reserved != Σ active reservations', format('wh=%s variant=%s reserved=%s active=%s', b.warehouse_id, b.variant_id, b.reserved, coalesce(h.qty, 0))
FROM nova.inventory_balances b LEFT JOIN held h USING (warehouse_id, variant_id)
WHERE b.reserved <> coalesce(h.qty, 0)
UNION ALL
SELECT 'BR-INV-001 negative stock', format('wh=%s variant=%s on_hand=%s reserved=%s', warehouse_id, variant_id, on_hand, reserved)
FROM nova.inventory_balances WHERE on_hand < 0 OR reserved < 0 OR reserved > on_hand
UNION ALL
SELECT 'BR-INV-003 shipped line without consumed reservation', format('order=%s item=%s', o.order_code, i.id)
FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
WHERE o.shipped_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM nova.inventory_reservations r WHERE r.order_item_id = i.id AND r.status = 'CONSUMED')
UNION ALL
SELECT 'BR-INV-004 cancelled-before-shipping order still holds stock', format('order=%s', o.order_code)
FROM nova.orders o JOIN nova.order_items i ON i.order_id = o.id
JOIN nova.inventory_reservations r ON r.order_item_id = i.id AND r.status = 'ACTIVE'
WHERE o.status IN ('CANCELLED', 'DELIVERED', 'COMPLETED', 'SHIPPING')
UNION ALL
SELECT 'BR-ORD-005 order totals mismatch', format('order=%s', o.order_code)
FROM nova.orders o
LEFT JOIN LATERAL (SELECT sum(line_subtotal) s, sum(discount_amount) d FROM nova.order_items WHERE order_id = o.id) i ON true
LEFT JOIN LATERAL (SELECT coalesce(sum(amount) FILTER (WHERE target = 'MERCHANDISE'), 0) m,
                          coalesce(sum(amount) FILTER (WHERE target = 'SHIPPING'), 0) sh
                   FROM nova.order_discounts WHERE order_id = o.id) d ON true
WHERE o.subtotal_amount IS DISTINCT FROM i.s OR o.merchandise_discount_amount IS DISTINCT FROM i.d
   OR o.merchandise_discount_amount <> d.m OR o.shipping_discount_amount <> d.sh
   OR o.total_amount <> o.subtotal_amount - o.merchandise_discount_amount + o.shipping_fee_amount - o.shipping_discount_amount
UNION ALL
SELECT 'BR-ORD-006 status history does not end in current status', format('order=%s', o.order_code)
FROM nova.orders o
WHERE o.status <> (SELECT h.to_status FROM nova.order_status_history h WHERE h.order_id = o.id ORDER BY h.id DESC LIMIT 1)
UNION ALL
SELECT 'BR-PAY-002 more than one successful payment', format('order=%s', order_id)
FROM nova.payments WHERE status = 'SUCCEEDED' GROUP BY order_id HAVING count(*) > 1
UNION ALL
SELECT 'BR-PAY-003 refunds exceed payment', format('payment=%s', p.payment_code)
FROM nova.payments p
WHERE p.refunded_amount <> coalesce((SELECT sum(amount) FROM nova.refunds r WHERE r.payment_id = p.id AND r.status IN ('PENDING', 'SUCCEEDED')), 0)
   OR p.refunded_amount > p.amount
UNION ALL
SELECT 'BR-PAY-006 payment_status inconsistent', format('order=%s status=%s', o.order_code, o.payment_status)
FROM nova.orders o LEFT JOIN paid ON paid.order_id = o.id
WHERE (o.payment_status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')) <> (paid.paid IS NOT NULL)
UNION ALL
SELECT 'BR-ORD-009 completed order not paid', format('order=%s', order_code)
FROM nova.orders WHERE status = 'COMPLETED' AND total_amount > 0 AND payment_status NOT IN ('PAID', 'PARTIALLY_REFUNDED')
UNION ALL
SELECT 'BR-PRM-002 voucher used_count mismatch', format('voucher=%s used=%s actual=%s', v.code, v.used_count, count(d.id))
FROM nova.vouchers v LEFT JOIN nova.order_discounts d ON d.voucher_id = v.id AND d.voucher_released_at IS NULL
GROUP BY v.id HAVING v.used_count <> count(d.id)
UNION ALL
SELECT 'BR-PRM-004 cancelled order still consumes a voucher', format('order=%s', o.order_code)
FROM nova.orders o JOIN nova.order_discounts d ON d.order_id = o.id
WHERE o.status = 'CANCELLED' AND d.voucher_released_at IS NULL
UNION ALL
SELECT 'BR-CARE-002 return_claimed_quantity mismatch', format('item=%s', i.id)
FROM nova.order_items i
WHERE i.return_claimed_quantity <> coalesce((SELECT sum(ri.quantity) FROM nova.return_request_items ri
                                             JOIN nova.return_requests rr ON rr.id = ri.return_request_id
                                             WHERE ri.order_item_id = i.id AND rr.status NOT IN ('REJECTED', 'CANCELLED')), 0)
UNION ALL
SELECT 'BR-CARE-004 delivered warranty line without warranty record', format('item=%s', i.id)
FROM nova.order_items i JOIN nova.orders o ON o.id = i.order_id
WHERE o.delivered_at IS NOT NULL AND i.warranty_months > 0
  AND NOT EXISTS (SELECT 1 FROM nova.warranty_records w WHERE w.order_item_id = i.id)
UNION ALL
SELECT 'BR-SHP-004 shipment state inconsistent with order', format('order=%s order_status=%s', o.order_code, o.status)
FROM nova.orders o
WHERE (o.status IN ('SHIPPING', 'DELIVERED', 'COMPLETED')
       AND NOT EXISTS (SELECT 1 FROM nova.shipments s WHERE s.order_id = o.id AND s.status IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED')))
   OR (o.status IN ('DELIVERED', 'COMPLETED')
       AND NOT EXISTS (SELECT 1 FROM nova.shipments s WHERE s.order_id = o.id AND s.status = 'DELIVERED'))
UNION ALL
SELECT 'BR-SYS-007 notification references unknown order', format('notification=%s code=%s', n.id, n.reference_code)
FROM nova.notifications n
WHERE n.reference_type = 'ORDER' AND NOT EXISTS (SELECT 1 FROM nova.orders o WHERE o.order_code = n.reference_code)
UNION ALL
SELECT 'BR-REV-001 review not from a delivered purchase', format('review=%s', r.id)
FROM nova.product_reviews r JOIN nova.order_items i ON i.id = r.order_item_id JOIN nova.orders o ON o.id = i.order_id
WHERE o.user_id <> r.user_id OR o.delivered_at IS NULL;
