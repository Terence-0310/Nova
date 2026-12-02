-- =============================================================================
-- Data consistency audit (v3 marketplace). Returns ONE ROW PER VIOLATION
-- (empty result = healthy). Used after seeding, by the test suite, after an
-- upgrade and after a restore.   psql -f database/queries/consistency_checks.sql
-- =============================================================================
WITH
ledger AS (SELECT inventory_id, sum(quantity_delta) AS qty FROM nova.inventory_movements GROUP BY inventory_id),
held   AS (SELECT inventory_id, sum(quantity) AS qty FROM nova.inventory_reservations WHERE status = 'ACTIVE' GROUP BY inventory_id),
paid   AS (SELECT order_id, sum(amount) FILTER (WHERE status = 'SUCCEEDED') AS paid FROM nova.payments GROUP BY order_id)
-- ------------------------------------------------------------ inventory
SELECT 'BR-05 on_hand != Σ movements' AS rule, format('inventory=%s on_hand=%s ledger=%s', i.id, i.on_hand, coalesce(l.qty, 0)) AS detail
FROM nova.inventories i LEFT JOIN ledger l ON l.inventory_id = i.id WHERE i.on_hand <> coalesce(l.qty, 0)
UNION ALL
SELECT 'BR-05 reserved != Σ active reservations', format('inventory=%s reserved=%s active=%s', i.id, i.reserved, coalesce(h.qty, 0))
FROM nova.inventories i LEFT JOIN held h ON h.inventory_id = i.id WHERE i.reserved <> coalesce(h.qty, 0)
UNION ALL
SELECT 'BR-05 negative stock', format('inventory=%s', id) FROM nova.inventories WHERE on_hand < 0 OR reserved < 0 OR reserved > on_hand
UNION ALL
SELECT 'BR-02 inventory of another store SKU/warehouse', format('inventory=%s', i.id)
FROM nova.inventories i JOIN nova.warehouses w ON w.id = i.warehouse_id JOIN nova.listing_variants lv ON lv.id = i.listing_variant_id
WHERE w.store_id <> i.store_id OR lv.store_id <> i.store_id
UNION ALL
SELECT 'BR-05 shipped line without consumed reservation', format('seller_order=%s item=%s', so.seller_order_code, i.id)
FROM nova.seller_orders so JOIN nova.order_items i ON i.seller_order_id = so.id
WHERE so.shipped_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM nova.inventory_reservations r WHERE r.order_item_id = i.id AND r.status = 'CONSUMED')
UNION ALL
SELECT 'BR-05 finished/cancelled seller order still holds stock', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so JOIN nova.order_items i ON i.seller_order_id = so.id
JOIN nova.inventory_reservations r ON r.order_item_id = i.id AND r.status = 'ACTIVE'
WHERE so.status IN ('CANCELLED', 'DELIVERED', 'COMPLETED', 'SHIPPING')
UNION ALL
SELECT 'BR-02 reservation on another store inventory', format('reservation=%s', r.id)
FROM nova.inventory_reservations r JOIN nova.order_items i ON i.id = r.order_item_id JOIN nova.inventories inv ON inv.id = r.inventory_id
WHERE inv.listing_variant_id <> i.listing_variant_id OR inv.store_id <> i.store_id
-- ------------------------------------------------------------ orders
UNION ALL
SELECT 'BR-03 seller order totals != Σ lines', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so
LEFT JOIN LATERAL (SELECT count(*) n, sum(line_subtotal) s, sum(discount_amount) d FROM nova.order_items WHERE seller_order_id = so.id) x ON true
WHERE x.n = 0 OR so.subtotal_amount <> x.s OR so.discount_amount <> x.d
   OR so.total_amount <> so.subtotal_amount - so.discount_amount + so.shipping_fee_amount
UNION ALL
SELECT 'BR-03 parent totals != Σ seller orders', format('order=%s', o.order_code)
FROM nova.orders o
LEFT JOIN LATERAL (SELECT count(*) n, sum(subtotal_amount) s, sum(discount_amount) d, sum(shipping_fee_amount) f, sum(total_amount) t
                   FROM nova.seller_orders WHERE order_id = o.id) x ON true
WHERE x.n = 0 OR o.subtotal_amount <> x.s OR o.merchandise_discount_amount <> x.d
   OR o.shipping_fee_amount - o.shipping_discount_amount <> x.f OR o.total_amount <> x.t
UNION ALL
SELECT 'BR-06 parent status is not derived from seller orders', format('order=%s status=%s', o.order_code, o.status)
FROM nova.orders o
WHERE o.status <> (SELECT CASE WHEN bool_and(status = 'CANCELLED') THEN 'CANCELLED'
                               ELSE (array_agg(status ORDER BY nova.order_status_rank(status)) FILTER (WHERE status <> 'CANCELLED'))[1] END
                   FROM nova.seller_orders WHERE order_id = o.id)
UNION ALL
SELECT 'BR-06 status history does not end in current status', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so
WHERE so.status <> (SELECT h.to_status FROM nova.order_status_history h WHERE h.seller_order_id = so.id ORDER BY h.changed_at DESC, h.id DESC LIMIT 1)
UNION ALL
SELECT 'BR-07 v3 order without address snapshot', format('order=%s', o.order_code)
FROM nova.orders o WHERE o.checkout_request_hash IS NOT NULL AND NOT EXISTS (SELECT 1 FROM nova.order_address_snapshots a WHERE a.order_id = o.id)
-- ------------------------------------------------------------ payments
UNION ALL
SELECT 'BR-08 more than one successful payment', format('order=%s', order_id)
FROM nova.payments WHERE status = 'SUCCEEDED' GROUP BY order_id HAVING count(*) > 1
UNION ALL
SELECT 'BR-08 Σ allocations != payment', format('payment=%s', p.payment_code)
FROM nova.payments p WHERE p.amount <> (SELECT coalesce(sum(amount), 0) FROM nova.payment_allocations a WHERE a.payment_id = p.id)
UNION ALL
SELECT 'BR-08 refund counters inconsistent', format('allocation=%s', a.id)
FROM nova.payment_allocations a
WHERE a.refunded_amount <> coalesce((SELECT sum(amount) FROM nova.refunds r WHERE r.payment_allocation_id = a.id AND r.status IN ('PENDING', 'SUCCEEDED')), 0)
   OR a.refunded_amount > a.amount
UNION ALL
SELECT 'BR-08 payment refund counter inconsistent', format('payment=%s', p.payment_code)
FROM nova.payments p
WHERE p.refunded_amount <> coalesce((SELECT sum(amount) FROM nova.refunds r WHERE r.payment_id = p.id AND r.status IN ('PENDING', 'SUCCEEDED')), 0)
UNION ALL
SELECT 'BR-08 COD allocation collected without delivery', format('allocation=%s', a.id)
FROM nova.payment_allocations a JOIN nova.payments p ON p.id = a.payment_id JOIN nova.seller_orders so ON so.id = a.seller_order_id
WHERE p.method = 'COD' AND a.status = 'COLLECTED' AND so.delivered_at IS NULL
UNION ALL
SELECT 'BR-08 payment_status inconsistent', format('order=%s status=%s', o.order_code, o.payment_status)
FROM nova.orders o LEFT JOIN paid ON paid.order_id = o.id
WHERE (o.payment_status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED')) <> (paid.paid IS NOT NULL)
UNION ALL
SELECT 'BR-08 completed seller order not collected', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so WHERE so.status = 'COMPLETED'
  AND NOT EXISTS (SELECT 1 FROM nova.payment_allocations a WHERE a.seller_order_id = so.id AND a.status = 'COLLECTED')
-- ------------------------------------------------------------ commission / ledger / settlement
UNION ALL
SELECT 'BR-09 marketplace seller order without commission snapshot', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so JOIN nova.stores s ON s.id = so.store_id JOIN nova.sellers se ON se.id = s.seller_id
WHERE NOT se.is_platform_operated AND NOT EXISTS (SELECT 1 FROM nova.commission_records c WHERE c.seller_order_id = so.id)
UNION ALL
SELECT 'BR-09 delivered+collected sale not credited exactly once', format('seller_order=%s', so.seller_order_code)
FROM nova.seller_orders so JOIN nova.stores s ON s.id = so.store_id JOIN nova.sellers se ON se.id = s.seller_id
WHERE NOT se.is_platform_operated AND so.status IN ('DELIVERED', 'COMPLETED')
  AND EXISTS (SELECT 1 FROM nova.payment_allocations a WHERE a.seller_order_id = so.id AND a.status = 'COLLECTED')
  AND (SELECT count(*) FROM nova.seller_ledger_entries e WHERE e.seller_order_id = so.id AND e.entry_type = 'SALE_CREDIT') <> 1
UNION ALL
SELECT 'BR-09 sale credited for an undelivered/uncollected seller order', format('entry=%s', e.id)
FROM nova.seller_ledger_entries e JOIN nova.seller_orders so ON so.id = e.seller_order_id
WHERE e.entry_type = 'SALE_CREDIT' AND (so.delivered_at IS NULL
   OR e.signed_amount <> (SELECT a.amount FROM nova.payment_allocations a WHERE a.seller_order_id = so.id AND a.status = 'COLLECTED' LIMIT 1))
UNION ALL
SELECT 'BR-09 commission status vs ledger', format('commission=%s', c.id)
FROM nova.commission_records c
WHERE (c.status = 'RECOGNIZED') <> EXISTS (SELECT 1 FROM nova.seller_ledger_entries e WHERE e.event_key = 'SO:' || c.seller_order_id || ':SALE')
   OR c.reversed_amount <> coalesce((SELECT sum(signed_amount) FROM nova.seller_ledger_entries e
                                     WHERE e.commission_record_id = c.id AND e.entry_type = 'COMMISSION_REVERSAL'), 0)
UNION ALL
SELECT 'BR-09 ledger entry for the platform-operated store', format('entry=%s', e.id)
FROM nova.seller_ledger_entries e JOIN nova.stores s ON s.id = e.store_id JOIN nova.sellers se ON se.id = s.seller_id
WHERE se.is_platform_operated
UNION ALL
SELECT 'BR-09 settlement total != Σ items', format('settlement=%s', st.settlement_code)
FROM nova.settlements st
WHERE st.status <> 'CANCELLED' AND st.total_amount <> (SELECT coalesce(sum(amount), 0) FROM nova.settlement_items si WHERE si.settlement_id = st.id)
UNION ALL
SELECT 'BR-09 settlement item amount != ledger entry', format('item=%s', si.id)
FROM nova.settlement_items si JOIN nova.seller_ledger_entries e ON e.id = si.ledger_entry_id WHERE si.amount <> e.signed_amount
UNION ALL
SELECT 'BR-09 settlement paid counter inconsistent', format('settlement=%s', st.settlement_code)
FROM nova.settlements st
WHERE st.paid_amount <> (SELECT coalesce(sum(amount), 0) FROM nova.payouts p WHERE p.settlement_id = st.id AND p.status IN ('PENDING', 'SUCCEEDED'))
   OR (st.status = 'PAID' AND st.paid_amount <> st.approved_amount)
-- ------------------------------------------------------------ care, reviews, misc
UNION ALL
SELECT 'BR-10 return_claimed_quantity mismatch', format('item=%s', i.id)
FROM nova.order_items i
WHERE i.return_claimed_quantity <> coalesce((SELECT sum(ri.quantity) FROM nova.return_request_items ri
                                             JOIN nova.return_requests rr ON rr.id = ri.return_request_id
                                             WHERE ri.order_item_id = i.id AND rr.status NOT IN ('REJECTED', 'CANCELLED')), 0)
UNION ALL
SELECT 'BR-10 ticket store differs from its seller order', format('ticket=%s', t.ticket_code)
FROM nova.support_tickets t JOIN nova.seller_orders so ON so.id = t.seller_order_id WHERE so.store_id <> t.store_id
UNION ALL
SELECT 'BR-07 delivered warranty line without warranty record', format('item=%s', i.id)
FROM nova.order_items i JOIN nova.seller_orders so ON so.id = i.seller_order_id
WHERE so.delivered_at IS NOT NULL AND i.warranty_months > 0
  AND NOT EXISTS (SELECT 1 FROM nova.warranty_records w WHERE w.order_item_id = i.id)
UNION ALL
SELECT 'BR-06 shipment state inconsistent with seller order', format('seller_order=%s status=%s', so.seller_order_code, so.status)
FROM nova.seller_orders so
WHERE (so.status IN ('SHIPPING', 'DELIVERED', 'COMPLETED')
       AND NOT EXISTS (SELECT 1 FROM nova.shipments s WHERE s.seller_order_id = so.id AND s.status IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED')))
   OR (so.status IN ('DELIVERED', 'COMPLETED')
       AND NOT EXISTS (SELECT 1 FROM nova.shipments s WHERE s.seller_order_id = so.id AND s.status = 'DELIVERED'))
UNION ALL
SELECT 'LEGACY voucher used_count mismatch', format('voucher=%s', v.code)
FROM nova.vouchers v LEFT JOIN nova.order_discounts d ON d.voucher_id = v.id AND d.voucher_released_at IS NULL
GROUP BY v.id HAVING v.used_count <> count(d.id)
UNION ALL
SELECT 'BR-SYS notification references unknown order', format('notification=%s', n.id)
FROM nova.notifications n
WHERE n.reference_type = 'ORDER' AND NOT EXISTS (SELECT 1 FROM nova.orders o WHERE o.order_code = n.reference_code)
UNION ALL
SELECT 'BR-REV review not from a delivered purchase', format('review=%s', r.id)
FROM nova.product_reviews r JOIN nova.order_items i ON i.id = r.order_item_id JOIN nova.orders o ON o.id = i.order_id
JOIN nova.seller_orders so ON so.id = i.seller_order_id
WHERE o.user_id <> r.user_id OR so.delivered_at IS NULL;
