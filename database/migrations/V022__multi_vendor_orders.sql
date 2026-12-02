-- =============================================================================
-- V022 — Multi-vendor cart and orders (EXPAND).
--   orders              = one customer checkout (parent; status/payment_status DERIVED)
--   seller_orders       = the part of the checkout that belongs to ONE store (own lifecycle)
--   order_items         = lines of a seller order (store SKU snapshot)
--   order_address_snapshots = delivery address at checkout (one per parent order)
-- Composite FKs tie every line to the store of its seller order and its SKU (BR-02).
-- =============================================================================

-- ---------------------------------------------------------------- cart
ALTER TABLE nova.cart_items ADD COLUMN listing_variant_id bigint;
ALTER TABLE nova.cart_items ADD CONSTRAINT cart_items_listing_variant_fk FOREIGN KEY (listing_variant_id) REFERENCES nova.listing_variants (id);
-- the same master variant may now be in the cart twice (from two stores)
ALTER TABLE nova.cart_items DROP CONSTRAINT cart_items_cart_variant_uk;
ALTER TABLE nova.cart_items ADD CONSTRAINT cart_items_cart_listing_variant_uk UNIQUE (cart_id, listing_variant_id);
CREATE INDEX cart_items_listing_variant_idx ON nova.cart_items (listing_variant_id);
COMMENT ON COLUMN nova.cart_items.listing_variant_id IS 'v3: the store SKU in the cart (cart is grouped by its store at display/checkout). Never a bare product/master variant.';
COMMENT ON COLUMN nova.cart_items.variant_id IS 'Master variant (v2 column), derived from listing_variant_id by trigger in v3.';
COMMENT ON TABLE nova.cart_items IS 'Lines of a cart, one per store SKU (listing variant); grouped by store for display and shipping. No price stored: price, stock, listing and store status are re-checked at checkout.';

-- ---------------------------------------------------------------- parent order
ALTER TABLE nova.orders ALTER COLUMN recipient_name DROP NOT NULL;
ALTER TABLE nova.orders ALTER COLUMN recipient_phone DROP NOT NULL;
ALTER TABLE nova.orders ALTER COLUMN shipping_province DROP NOT NULL;
ALTER TABLE nova.orders ALTER COLUMN shipping_ward DROP NOT NULL;
ALTER TABLE nova.orders ALTER COLUMN shipping_address_line DROP NOT NULL;
COMMENT ON TABLE nova.orders IS 'v3 parent order = one customer checkout across one or more stores. Money totals = Σ seller_orders (checked at commit). status is DERIVED from its seller orders (slowest non-cancelled progress; CANCELLED when all are) and payment_status from payments. Never deleted.';
COMMENT ON COLUMN nova.orders.status IS 'DERIVED: CANCELLED if every seller order is cancelled, otherwise the least advanced status among non-cancelled seller orders. Written only by nova.refresh_order_status().';
COMMENT ON COLUMN nova.orders.recipient_name IS 'DEPRECATED v3.0: address snapshot moved to order_address_snapshots (kept for v2 rows).';
COMMENT ON COLUMN nova.orders.checkout_request_hash IS 'SHA-256 of the canonical checkout payload. Required for v3 checkouts: same key + same hash → same order; same key + different hash → conflict (BR-04).';
COMMENT ON COLUMN nova.orders.confirmed_at IS 'DEPRECATED v3.0: milestones are tracked per seller order.';

CREATE TABLE nova.order_address_snapshots (
    order_id       bigint       NOT NULL,
    recipient_name varchar(120) NOT NULL,
    recipient_phone varchar(15) NOT NULL,
    province       varchar(80)  NOT NULL,
    ward           varchar(80)  NOT NULL,
    address_line   varchar(255) NOT NULL,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT order_address_snapshots_pk PRIMARY KEY (order_id),
    CONSTRAINT order_address_snapshots_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT order_address_snapshots_phone_ck CHECK (recipient_phone ~ '^\+?[0-9]{9,14}$')
);
CREATE TRIGGER order_address_snapshots_append_only BEFORE UPDATE OR DELETE ON nova.order_address_snapshots
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.order_address_snapshots IS 'Delivery address copied at checkout (1–1 with the parent order, shared by its seller orders). Immutable: never follows later address-book edits.';

-- ---------------------------------------------------------------- seller orders
CREATE TABLE nova.seller_orders (
    id                  bigint GENERATED ALWAYS AS IDENTITY,
    seller_order_code   varchar(40)  NOT NULL,
    order_id            bigint       NOT NULL,
    store_id            bigint       NOT NULL,
    store_name          varchar(120) NOT NULL,
    status              varchar(24)  NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    subtotal_amount     bigint       NOT NULL,
    discount_amount     bigint       NOT NULL DEFAULT 0,
    shipping_fee_amount bigint       NOT NULL DEFAULT 0,
    total_amount        bigint       NOT NULL,
    placed_at           timestamptz  NOT NULL,
    status_changed_at   timestamptz  NOT NULL,
    confirmed_at        timestamptz,
    packing_at          timestamptz,
    shipped_at          timestamptz,
    delivered_at        timestamptz,
    completed_at        timestamptz,
    cancelled_at        timestamptz,
    cancelled_by        bigint,
    cancel_reason_code  varchar(32),
    cancel_note         varchar(500),
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    version             bigint       NOT NULL DEFAULT 0,
    CONSTRAINT seller_orders_pk PRIMARY KEY (id),
    CONSTRAINT seller_orders_code_uk UNIQUE (seller_order_code),
    CONSTRAINT seller_orders_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT seller_orders_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT seller_orders_cancelled_by_fk FOREIGN KEY (cancelled_by) REFERENCES nova.users (id),
    CONSTRAINT seller_orders_order_store_uk UNIQUE (order_id, store_id),
    CONSTRAINT seller_orders_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT seller_orders_id_order_uk UNIQUE (id, order_id),
    CONSTRAINT seller_orders_status_ck CHECK (status IN
        ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT seller_orders_amounts_ck CHECK (subtotal_amount > 0 AND discount_amount >= 0 AND shipping_fee_amount >= 0),
    CONSTRAINT seller_orders_discount_ck CHECK (discount_amount <= subtotal_amount),
    CONSTRAINT seller_orders_total_formula_ck CHECK (total_amount = subtotal_amount - discount_amount + shipping_fee_amount),
    CONSTRAINT seller_orders_cancel_reason_ck CHECK (cancel_reason_code IS NULL OR cancel_reason_code IN
        ('CUSTOMER_REQUEST', 'OUT_OF_STOCK', 'STORE_REJECTED', 'PAYMENT_FAILED', 'PAYMENT_TIMEOUT', 'UNREACHABLE_CUSTOMER',
         'DELIVERY_FAILED', 'SUSPECTED_FRAUD', 'STORE_SUSPENDED', 'OTHER')),
    CONSTRAINT seller_orders_cancelled_consistency_ck CHECK (
        (status = 'CANCELLED') = (cancelled_at IS NOT NULL AND cancel_reason_code IS NOT NULL)),
    CONSTRAINT seller_orders_timeline_ck CHECK (status_changed_at >= placed_at)
);
CREATE INDEX seller_orders_store_queue_idx ON nova.seller_orders (store_id, status, placed_at)
    WHERE status IN ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING');
CREATE INDEX seller_orders_store_placed_idx ON nova.seller_orders (store_id, placed_at DESC);
CREATE INDEX seller_orders_delivered_idx ON nova.seller_orders (delivered_at) WHERE delivered_at IS NOT NULL;
CREATE INDEX seller_orders_cancelled_by_idx ON nova.seller_orders (cancelled_by) WHERE cancelled_by IS NOT NULL;
CREATE TRIGGER seller_orders_set_updated_at BEFORE UPDATE ON nova.seller_orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.seller_orders IS 'Part of a checkout fulfilled by ONE store (e.g. NOVA001-A). Own lifecycle (order_status_transitions), own totals, own shipment, payment allocation, commission and ledger. Cancelling it never cancels other stores'' seller orders. Never deleted.';
COMMENT ON COLUMN nova.seller_orders.seller_order_code IS 'Public code = parent order code + "-" + letter (A, B, C...).';
COMMENT ON COLUMN nova.seller_orders.store_name IS 'Store name snapshot at checkout.';
COMMENT ON COLUMN nova.seller_orders.subtotal_amount IS 'Σ order_items.line_subtotal of this store (VND).';
COMMENT ON COLUMN nova.seller_orders.discount_amount IS 'Store-funded discount = Σ order_items.discount_amount (reduces the commission base).';
COMMENT ON COLUMN nova.seller_orders.shipping_fee_amount IS 'Shipping fee charged by this store to the customer (passed to the store in P0, not commissionable).';
COMMENT ON COLUMN nova.seller_orders.total_amount IS 'subtotal - discount + shipping fee: what the customer pays for this store; equals its payment allocation.';

-- ---------------------------------------------------------------- order lines
ALTER TABLE nova.order_items
    ADD COLUMN seller_order_id bigint,
    ADD COLUMN store_id bigint,
    ADD COLUMN listing_variant_id bigint,
    ADD COLUMN seller_sku varchar(64),
    ADD COLUMN store_name varchar(120);
ALTER TABLE nova.order_items ALTER COLUMN unit_cost DROP NOT NULL;
ALTER TABLE nova.order_items DROP CONSTRAINT order_items_order_variant_uk;   -- two stores may sell the same master variant
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_seller_order_fk
    FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_seller_order_parent_fk
    FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders (id, order_id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_listing_variant_fk
    FOREIGN KEY (listing_variant_id, store_id) REFERENCES nova.listing_variants (id, store_id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_seller_order_variant_uk UNIQUE (seller_order_id, listing_variant_id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_id_store_uk UNIQUE (id, store_id);
ALTER TABLE nova.order_items ADD CONSTRAINT order_items_id_seller_order_uk UNIQUE (id, seller_order_id);
CREATE INDEX order_items_order_idx ON nova.order_items (order_id);
CREATE INDEX order_items_seller_order_store_idx ON nova.order_items (seller_order_id, store_id);
CREATE INDEX order_items_seller_order_parent_idx ON nova.order_items (seller_order_id, order_id);
CREATE INDEX order_items_listing_variant_idx ON nova.order_items (listing_variant_id, store_id);
COMMENT ON TABLE nova.order_items IS 'Lines of a seller order with a full snapshot (product/variant name, master code, seller SKU, store name, unit price, discount, warranty terms). Immutable except return_claimed_quantity; never deleted.';
COMMENT ON COLUMN nova.order_items.seller_sku IS 'Snapshot of the store SKU code at checkout.';
COMMENT ON COLUMN nova.order_items.store_name IS 'Snapshot of the store name at checkout.';
COMMENT ON COLUMN nova.order_items.sku IS 'Snapshot of the Nova master variant code.';
COMMENT ON COLUMN nova.order_items.unit_price IS 'Unit price at checkout = listing_variants.price_vnd, set/verified by trigger (client prices are never trusted).';
COMMENT ON COLUMN nova.order_items.unit_cost IS 'Store cost snapshot if the store provided one (private), else NULL.';
COMMENT ON COLUMN nova.order_items.discount_amount IS 'Store-funded discount on this line (VND).';

ALTER TABLE nova.order_status_history ADD COLUMN seller_order_id bigint;
ALTER TABLE nova.order_status_history ADD CONSTRAINT order_status_history_seller_order_fk
    FOREIGN KEY (seller_order_id) REFERENCES nova.seller_orders (id);
CREATE INDEX order_status_history_seller_order_idx ON nova.order_status_history (seller_order_id, changed_at);
COMMENT ON TABLE nova.order_status_history IS 'Append-only timeline of seller order status changes (v2 rows were re-linked to their seller order). Written by trigger only.';

-- ---------------------------------------------------------------- shipments per seller order
ALTER TABLE nova.shipments ADD COLUMN seller_order_id bigint, ADD COLUMN store_id bigint;
ALTER TABLE nova.shipments ADD CONSTRAINT shipments_seller_order_fk
    FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id);
DROP INDEX nova.shipments_one_active_per_order_uk;
CREATE UNIQUE INDEX shipments_one_active_per_seller_order_uk ON nova.shipments (seller_order_id) WHERE status <> 'CANCELLED';
CREATE INDEX shipments_seller_order_store_idx ON nova.shipments (seller_order_id, store_id);
COMMENT ON TABLE nova.shipments IS 'Parcel of ONE seller order handed to a carrier (P0: one active shipment per seller order). PENDING → PICKED_UP → IN_TRANSIT → DELIVERED; FAILED → IN_TRANSIT | RETURNED. Never deleted.';
COMMENT ON COLUMN nova.shipments.order_id IS 'Parent order (derived from seller_order_id).';
