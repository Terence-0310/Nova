-- =============================================================================
-- V016 — Indexes for the main read paths (see docs/database/indexing-strategy.md).
-- FK/uniqueness indexes live with their tables; this file only adds indexes that
-- serve a documented query and were confirmed with EXPLAIN ANALYZE on nova_perf
-- (200k orders / 500k lines). A candidate price index was dropped because no
-- business query used it.
-- =============================================================================

-- Q02 product search by name, accent-insensitive "contains": f_search_key(name) LIKE '%...%'
-- (used for selective terms; for very common terms the planner prefers the listing index + LIMIT).
CREATE INDEX products_name_search_trgm_idx ON nova.products USING gin (nova.f_search_key(name) nova.gin_trgm_ops);

-- Q01/Q03 storefront listing: newest active products, optionally per category.
CREATE INDEX products_active_published_idx ON nova.products (published_at DESC, id DESC) WHERE status = 'ACTIVE';
CREATE INDEX products_active_category_idx ON nova.products (category_id, published_at DESC) WHERE status = 'ACTIVE';

-- Q08 back-office queue: orders waiting for staff action, oldest first.
CREATE INDEX orders_open_queue_idx ON nova.orders (status, placed_at)
    WHERE status IN ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING');

-- Q09/Q11 revenue reports are keyed on delivery date (revenue recognition point).
CREATE INDEX orders_delivered_at_idx ON nova.orders (delivered_at) WHERE delivered_at IS NOT NULL;

-- Short time windows on placement date (back-office "orders today / last 7 days").
-- Full-year reports (Q13) intentionally use a sequential scan.
CREATE INDEX orders_placed_at_idx ON nova.orders (placed_at);
