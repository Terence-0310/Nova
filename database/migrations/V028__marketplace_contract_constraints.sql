-- =============================================================================
-- V028 — CONTRACT (safe part): make the v3 links mandatory now that V027 has
-- backfilled and validated them. No column or table is dropped here; the
-- destructive contract (v2 columns/inventory_balances) waits for explicit approval
-- (see marketplace-migration-report.md, "Blocker").
-- SET NOT NULL scans the table and fails if any row is still unlinked.
-- =============================================================================

ALTER TABLE nova.warehouses              ALTER COLUMN store_id SET NOT NULL;
ALTER TABLE nova.inventory_movements     ALTER COLUMN store_id SET NOT NULL,
                                         ALTER COLUMN inventory_id SET NOT NULL,
                                         ALTER COLUMN listing_variant_id SET NOT NULL,
                                         ALTER COLUMN operation_key SET NOT NULL;
ALTER TABLE nova.inventory_reservations  ALTER COLUMN store_id SET NOT NULL,
                                         ALTER COLUMN inventory_id SET NOT NULL;
ALTER TABLE nova.purchase_receipts       ALTER COLUMN store_id SET NOT NULL;
ALTER TABLE nova.purchase_receipt_items  ALTER COLUMN listing_variant_id SET NOT NULL;
ALTER TABLE nova.cart_items              ALTER COLUMN listing_variant_id SET NOT NULL;
ALTER TABLE nova.order_items             ALTER COLUMN seller_order_id SET NOT NULL,
                                         ALTER COLUMN store_id SET NOT NULL,
                                         ALTER COLUMN listing_variant_id SET NOT NULL,
                                         ALTER COLUMN seller_sku SET NOT NULL,
                                         ALTER COLUMN store_name SET NOT NULL;
ALTER TABLE nova.order_status_history    ALTER COLUMN seller_order_id SET NOT NULL;
ALTER TABLE nova.shipments               ALTER COLUMN seller_order_id SET NOT NULL,
                                         ALTER COLUMN store_id SET NOT NULL;
ALTER TABLE nova.return_requests         ALTER COLUMN seller_order_id SET NOT NULL,
                                         ALTER COLUMN store_id SET NOT NULL;
ALTER TABLE nova.return_request_items    ALTER COLUMN seller_order_id SET NOT NULL;
ALTER TABLE nova.refunds                 ALTER COLUMN payment_allocation_id SET NOT NULL,
                                         ALTER COLUMN seller_order_id SET NOT NULL;

-- A reservation must sit on an inventory of the SAME store SKU as its order line:
ALTER TABLE nova.inventory_reservations ADD CONSTRAINT inventory_reservations_order_item_store_fk
    FOREIGN KEY (order_item_id, store_id) REFERENCES nova.order_items (id, store_id);
CREATE INDEX inventory_reservations_order_item_store_idx ON nova.inventory_reservations (order_item_id, store_id);
