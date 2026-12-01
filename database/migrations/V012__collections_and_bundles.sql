-- =============================================================================
-- V012 — Domain J: Nova Picks (curated collections and combos).
-- Hand-curated by staff; no AI/recommendation engine. A combo has no stored
-- price: its price is always Σ current SKU prices (view v_bundle_pricing).
-- =============================================================================

CREATE TABLE nova.usage_scenarios (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    code        varchar(32)  NOT NULL,
    name        varchar(120) NOT NULL,
    description text,
    sort_order  integer      NOT NULL DEFAULT 0,
    CONSTRAINT usage_scenarios_pk PRIMARY KEY (id),
    CONSTRAINT usage_scenarios_code_uk UNIQUE (code),
    CONSTRAINT usage_scenarios_code_format_ck CHECK (code ~ '^[A-Z][A-Z_]*$')
);
COMMENT ON TABLE nova.usage_scenarios IS 'Needs a customer shops for: STUDY_DESK, REMOTE_WORK, GIFT, ON_THE_GO... Reference data.';

CREATE TABLE nova.collections (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    slug              varchar(140) NOT NULL,
    name              varchar(160) NOT NULL,
    description       text,
    usage_scenario_id bigint,
    budget_max_amount bigint,
    status            varchar(16)  NOT NULL DEFAULT 'DRAFT',
    sort_order        integer      NOT NULL DEFAULT 0,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT collections_pk PRIMARY KEY (id),
    CONSTRAINT collections_slug_uk UNIQUE (slug),
    CONSTRAINT collections_scenario_fk FOREIGN KEY (usage_scenario_id) REFERENCES nova.usage_scenarios (id),
    CONSTRAINT collections_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT collections_budget_ck CHECK (budget_max_amount IS NULL OR budget_max_amount > 0),
    CONSTRAINT collections_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE'))
);
CREATE INDEX collections_scenario_idx ON nova.collections (usage_scenario_id);
CREATE TRIGGER collections_set_updated_at BEFORE UPDATE ON nova.collections
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.collections IS 'Curated product lists for browsing, e.g. "Quà tặng sinh viên dưới 300k". Can be hard-deleted (no transactional references).';
COMMENT ON COLUMN nova.collections.budget_max_amount IS 'Budget label used for filtering (VND), e.g. 300000.';

CREATE TABLE nova.collection_items (
    collection_id bigint      NOT NULL,
    product_id    bigint      NOT NULL,
    sort_order    integer     NOT NULL DEFAULT 0,
    note          varchar(200),
    CONSTRAINT collection_items_pk PRIMARY KEY (collection_id, product_id),
    CONSTRAINT collection_items_collection_fk FOREIGN KEY (collection_id) REFERENCES nova.collections (id) ON DELETE CASCADE,
    CONSTRAINT collection_items_product_fk FOREIGN KEY (product_id) REFERENCES nova.products (id)
);
CREATE INDEX collection_items_product_idx ON nova.collection_items (product_id);
COMMENT ON TABLE nova.collection_items IS 'N–N: products in a collection, with display order. Deleted together with the collection.';

CREATE TABLE nova.bundles (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    code              varchar(32)  NOT NULL,
    slug              varchar(140) NOT NULL,
    name              varchar(160) NOT NULL,
    description       text,
    usage_scenario_id bigint       NOT NULL,
    budget_max_amount bigint,
    status            varchar(16)  NOT NULL DEFAULT 'DRAFT',
    created_by        bigint,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT bundles_pk PRIMARY KEY (id),
    CONSTRAINT bundles_code_uk UNIQUE (code),
    CONSTRAINT bundles_slug_uk UNIQUE (slug),
    CONSTRAINT bundles_scenario_fk FOREIGN KEY (usage_scenario_id) REFERENCES nova.usage_scenarios (id),
    CONSTRAINT bundles_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT bundles_code_format_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9-]*$'),
    CONSTRAINT bundles_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT bundles_budget_ck CHECK (budget_max_amount IS NULL OR budget_max_amount > 0),
    CONSTRAINT bundles_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'))
);
CREATE INDEX bundles_scenario_budget_idx ON nova.bundles (usage_scenario_id, budget_max_amount) WHERE status = 'ACTIVE';
CREATE TRIGGER bundles_set_updated_at BEFORE UPDATE ON nova.bundles
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.bundles IS 'Nova Picks combos: 2–6 SKUs for one need and budget, configured by staff. Customers may drop optional items. Archived, not deleted, once referenced by orders.';
COMMENT ON COLUMN nova.bundles.budget_max_amount IS 'Target budget shown to the customer (VND). The real total is computed from current SKU prices.';

CREATE TABLE nova.bundle_items (
    bundle_id   bigint       NOT NULL,
    variant_id  bigint       NOT NULL,
    quantity    integer      NOT NULL DEFAULT 1,
    is_optional boolean      NOT NULL DEFAULT false,
    sort_order  integer      NOT NULL DEFAULT 0,
    note        varchar(200),
    CONSTRAINT bundle_items_pk PRIMARY KEY (bundle_id, variant_id),
    CONSTRAINT bundle_items_bundle_fk FOREIGN KEY (bundle_id) REFERENCES nova.bundles (id),
    CONSTRAINT bundle_items_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT bundle_items_quantity_ck CHECK (quantity BETWEEN 1 AND 10)
);
CREATE INDEX bundle_items_variant_idx ON nova.bundle_items (variant_id);
COMMENT ON TABLE nova.bundle_items IS 'SKUs of a combo with quantity; is_optional = customer can remove it and still buy the rest.';
COMMENT ON COLUMN nova.bundle_items.note IS 'Why this item is in the combo, e.g. "Giữ dây sạc gọn gàng".';

-- Attribution FKs announced in V006 / V008.
ALTER TABLE nova.cart_items  ADD CONSTRAINT cart_items_source_bundle_fk  FOREIGN KEY (source_bundle_id) REFERENCES nova.bundles (id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_source_bundle_fk FOREIGN KEY (source_bundle_id) REFERENCES nova.bundles (id);
CREATE INDEX cart_items_source_bundle_idx  ON nova.cart_items  (source_bundle_id) WHERE source_bundle_id IS NOT NULL;
CREATE INDEX order_items_source_bundle_idx ON nova.order_items (source_bundle_id) WHERE source_bundle_id IS NOT NULL;

-- Live combo price from current SKU prices and stock (all warehouses).
CREATE VIEW nova.v_bundle_pricing AS
SELECT b.id                                                               AS bundle_id,
       b.code,
       b.status,
       b.budget_max_amount,
       count(*)                                                           AS item_count,
       sum(v.price * bi.quantity)                                         AS full_price,
       sum(v.price * bi.quantity) FILTER (WHERE NOT bi.is_optional)       AS required_price,
       bool_and(v.status = 'ACTIVE' AND p.status = 'ACTIVE')              AS all_items_active,
       bool_and(coalesce(st.available, 0) >= bi.quantity)                 AS all_items_in_stock
FROM nova.bundles b
JOIN nova.bundle_items bi   ON bi.bundle_id = b.id
JOIN nova.product_variants v ON v.id = bi.variant_id
JOIN nova.products p         ON p.id = v.product_id
LEFT JOIN (SELECT variant_id, sum(available) AS available
           FROM nova.inventory_balances GROUP BY variant_id) st ON st.variant_id = v.id
GROUP BY b.id;
COMMENT ON VIEW nova.v_bundle_pricing IS 'Combo price = Σ current SKU price × quantity (no stored price, never stale). required_price excludes optional items.';
