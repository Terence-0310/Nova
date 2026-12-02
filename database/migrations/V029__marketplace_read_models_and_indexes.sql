-- =============================================================================
-- V029 — Marketplace read models and access-pattern indexes.
-- =============================================================================

-- Nova Picks: a combo names MASTER variants; the customer picks a store per item.
-- Price "from" = cheapest current public offer; availability = some offer has stock.
CREATE OR REPLACE VIEW nova.v_bundle_pricing AS
WITH offers AS (
    SELECT pub.product_variant_id, min(pub.price_vnd) AS best_price,
           max(coalesce(st.available, 0)) AS best_available, count(*) AS offer_count
    FROM nova.v_public_listing_variants pub
    LEFT JOIN (SELECT listing_variant_id, sum(available) AS available FROM nova.inventories GROUP BY listing_variant_id) st
           ON st.listing_variant_id = pub.listing_variant_id
    GROUP BY pub.product_variant_id)
SELECT b.id                                                                   AS bundle_id,
       b.code,
       b.status,
       b.budget_max_amount,
       count(*)                                                               AS item_count,
       sum(o.best_price * bi.quantity)                                        AS full_price,
       sum(o.best_price * bi.quantity) FILTER (WHERE NOT bi.is_optional)      AS required_price,
       bool_and(o.offer_count IS NOT NULL)                                    AS all_items_active,
       bool_and(coalesce(o.best_available, 0) >= bi.quantity)                 AS all_items_in_stock
FROM nova.bundles b
JOIN nova.bundle_items bi ON bi.bundle_id = b.id
LEFT JOIN offers o ON o.product_variant_id = bi.variant_id
GROUP BY b.id;
COMMENT ON VIEW nova.v_bundle_pricing IS 'v3: combo "price from" = Σ cheapest CURRENT public offer per master variant × quantity (never a stored price). Real price depends on the stores the customer picks; shipping is charged per store.';

-- Public offers of a master variant, cheapest first (compare stores).
CREATE INDEX listing_variants_public_offer_idx ON nova.listing_variants (product_variant_id, price_vnd, store_id) WHERE status = 'ACTIVE';
DROP INDEX nova.listing_variants_product_variant_idx;   -- superseded by the index above

-- Platform reporting: GMV / commission by delivery date; outstanding payable by store.
CREATE INDEX commission_records_recognized_idx ON nova.commission_records (recognized_at) WHERE status = 'RECOGNIZED';
CREATE INDEX settlement_items_settlement_amount_idx ON nova.settlement_items (settlement_id) INCLUDE (amount);
CREATE INDEX refunds_processed_idx ON nova.refunds (processed_at) WHERE status = 'SUCCEEDED';
