-- =============================================================================
-- V021 — Store-owned inventory (EXPAND).
--   warehouses.store_id           : a warehouse belongs to one store
--   inventories                   : stock per (warehouse, listing_variant) of the SAME store
--   inventory_movements (+cols)   : ledger now points at an inventory; operation_key makes
--                                   every stock operation idempotent
--   inventory_reservations (+cols): hold per order line on an inventory row
-- v2 inventory_balances (keyed by master variant) is DEPRECATED: frozen after backfill
-- (V027), no longer written by any trigger (V026).
-- =============================================================================

ALTER TABLE nova.warehouses ADD COLUMN store_id bigint;
ALTER TABLE nova.warehouses ADD CONSTRAINT warehouses_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id);
ALTER TABLE nova.warehouses ADD CONSTRAINT warehouses_id_store_uk UNIQUE (id, store_id);
ALTER TABLE nova.warehouses DROP CONSTRAINT warehouses_code_uk;
ALTER TABLE nova.warehouses ADD CONSTRAINT warehouses_store_code_uk UNIQUE (store_id, code);
COMMENT ON TABLE nova.warehouses IS 'Stock location owned by ONE store (MVP: one per store; several allowed without changing SKU identity). Deactivated, not deleted.';
COMMENT ON COLUMN nova.warehouses.store_id IS 'Owning store. Backfilled to the legacy store for v2 data; NOT NULL after V028.';

CREATE TABLE nova.inventories (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    store_id           bigint      NOT NULL,
    warehouse_id       bigint      NOT NULL,
    listing_variant_id bigint      NOT NULL,
    on_hand            integer     NOT NULL DEFAULT 0,
    reserved           integer     NOT NULL DEFAULT 0,
    available          integer     GENERATED ALWAYS AS (on_hand - reserved) STORED,
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT inventories_pk PRIMARY KEY (id),
    -- warehouse and SKU must belong to the inventory's store (BR-02 / BR-05)
    CONSTRAINT inventories_warehouse_fk FOREIGN KEY (warehouse_id, store_id) REFERENCES nova.warehouses (id, store_id),
    CONSTRAINT inventories_listing_variant_fk FOREIGN KEY (listing_variant_id, store_id) REFERENCES nova.listing_variants (id, store_id),
    CONSTRAINT inventories_warehouse_variant_uk UNIQUE (warehouse_id, listing_variant_id),
    CONSTRAINT inventories_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT inventories_id_variant_uk UNIQUE (id, listing_variant_id),
    CONSTRAINT inventories_on_hand_ck CHECK (on_hand >= 0),
    CONSTRAINT inventories_reserved_ck CHECK (reserved >= 0),
    CONSTRAINT inventories_reserved_le_on_hand_ck CHECK (reserved <= on_hand)
);
CREATE INDEX inventories_listing_variant_idx ON nova.inventories (listing_variant_id, store_id);
CREATE INDEX inventories_warehouse_idx ON nova.inventories (warehouse_id, store_id);
COMMENT ON TABLE nova.inventories IS 'Current stock of a store SKU in one of the store''s warehouses. Written ONLY by SECURITY DEFINER triggers (ledger + reservations). available = on_hand - reserved, never negative.';
COMMENT ON COLUMN nova.inventories.on_hand IS 'Physical units (Σ inventory_movements.quantity_delta of this inventory).';
COMMENT ON COLUMN nova.inventories.reserved IS 'Units held by ACTIVE reservations (checkout until hand-over to carrier).';

ALTER TABLE nova.inventory_movements
    ADD COLUMN store_id bigint,
    ADD COLUMN inventory_id bigint,
    ADD COLUMN listing_variant_id bigint,
    ADD COLUMN operation_key varchar(120);
ALTER TABLE nova.inventory_movements ADD CONSTRAINT inventory_movements_inventory_fk
    FOREIGN KEY (inventory_id, store_id) REFERENCES nova.inventories (id, store_id);
ALTER TABLE nova.inventory_movements ADD CONSTRAINT inventory_movements_inventory_variant_fk
    FOREIGN KEY (inventory_id, listing_variant_id) REFERENCES nova.inventories (id, listing_variant_id);
ALTER TABLE nova.inventory_movements ADD CONSTRAINT inventory_movements_operation_key_uk UNIQUE (operation_key);
CREATE INDEX inventory_movements_inventory_idx ON nova.inventory_movements (inventory_id, occurred_at DESC);
CREATE INDEX inventory_movements_inventory_store_idx ON nova.inventory_movements (inventory_id, store_id);
CREATE INDEX inventory_movements_inventory_variant_idx ON nova.inventory_movements (inventory_id, listing_variant_id);
COMMENT ON COLUMN nova.inventory_movements.inventory_id IS 'v3: the store inventory row this movement changes. variant_id/warehouse_id are kept for v2 history and filled by trigger.';
COMMENT ON COLUMN nova.inventory_movements.operation_key IS 'Idempotency key of the stock operation (e.g. SHIP:<reservation>, RECEIPT:<receipt>:<line>, LEGACY:<id>). A replay of the same operation is rejected by UNIQUE.';
COMMENT ON COLUMN nova.inventory_movements.variant_id IS 'Master variant of the moved SKU (v2 column, derived from the listing variant in v3).';

ALTER TABLE nova.inventory_reservations
    ADD COLUMN store_id bigint,
    ADD COLUMN inventory_id bigint;
ALTER TABLE nova.inventory_reservations ADD CONSTRAINT inventory_reservations_inventory_fk
    FOREIGN KEY (inventory_id, store_id) REFERENCES nova.inventories (id, store_id);
CREATE INDEX inventory_reservations_inventory_idx ON nova.inventory_reservations (inventory_id, store_id);
CREATE INDEX inventory_reservations_inventory_active_idx ON nova.inventory_reservations (inventory_id) WHERE status = 'ACTIVE';
COMMENT ON COLUMN nova.inventory_reservations.inventory_id IS 'v3: store inventory row the units are held on (same store as the order line, composite FK).';

ALTER TABLE nova.purchase_receipts ADD COLUMN store_id bigint;
ALTER TABLE nova.purchase_receipts ADD CONSTRAINT purchase_receipts_warehouse_store_fk
    FOREIGN KEY (warehouse_id, store_id) REFERENCES nova.warehouses (id, store_id);
CREATE INDEX purchase_receipts_warehouse_store_idx ON nova.purchase_receipts (warehouse_id, store_id);
COMMENT ON COLUMN nova.purchase_receipts.store_id IS 'Store receiving the goods (same as the warehouse''s store).';

ALTER TABLE nova.purchase_receipt_items ADD COLUMN listing_variant_id bigint;
ALTER TABLE nova.purchase_receipt_items ADD CONSTRAINT purchase_receipt_items_listing_variant_fk
    FOREIGN KEY (listing_variant_id) REFERENCES nova.listing_variants (id);
CREATE INDEX purchase_receipt_items_listing_variant_idx ON nova.purchase_receipt_items (listing_variant_id);
COMMENT ON COLUMN nova.purchase_receipt_items.listing_variant_id IS 'v3: store SKU received (must belong to the receipt''s store; checked on posting).';

COMMENT ON TABLE nova.inventory_balances IS 'DEPRECATED v3.0 (frozen): v2 stock per master variant. Migrated to inventories by V027 and no longer written. Kept read-only for audit until the contract migration is approved.';
