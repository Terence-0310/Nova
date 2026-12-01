-- =============================================================================
-- V006 — Domain E: Shopping cart & wishlist.
-- A cart never reserves stock and never stores prices: price and stock are
-- re-read from product_variants / inventory_balances at checkout.
-- Guest carts live on the device (SQLite) and are merged after login.
-- =============================================================================

CREATE TABLE nova.carts (
    id         bigint GENERATED ALWAYS AS IDENTITY,
    user_id    bigint      NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT carts_pk PRIMARY KEY (id),
    CONSTRAINT carts_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT carts_user_uk UNIQUE (user_id)
);
CREATE TRIGGER carts_set_updated_at BEFORE UPDATE ON nova.carts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.carts IS 'One server-side cart per signed-in customer (1–1 with users). Items are emptied after checkout; the cart row is reused.';

CREATE TABLE nova.cart_items (
    id               bigint GENERATED ALWAYS AS IDENTITY,
    cart_id          bigint      NOT NULL,
    variant_id       bigint      NOT NULL,
    quantity         integer     NOT NULL,
    source_bundle_id bigint,
    added_at         timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT cart_items_pk PRIMARY KEY (id),
    CONSTRAINT cart_items_cart_fk FOREIGN KEY (cart_id) REFERENCES nova.carts (id) ON DELETE CASCADE,
    CONSTRAINT cart_items_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT cart_items_cart_variant_uk UNIQUE (cart_id, variant_id),
    CONSTRAINT cart_items_quantity_ck CHECK (quantity BETWEEN 1 AND 99)
);
CREATE INDEX cart_items_variant_idx ON nova.cart_items (variant_id);
CREATE TRIGGER cart_items_set_updated_at BEFORE UPDATE ON nova.cart_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.cart_items IS 'Lines of a cart. One line per SKU (adding again increases quantity). No price column on purpose. Hard-deleted when removed or checked out.';
COMMENT ON COLUMN nova.cart_items.source_bundle_id IS 'Nova Picks attribution: the combo this line was added from (FK added in V011). Analytics only; never affects price.';

CREATE TABLE nova.wishlist_items (
    user_id    bigint      NOT NULL,
    product_id bigint      NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT wishlist_items_pk PRIMARY KEY (user_id, product_id),
    CONSTRAINT wishlist_items_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT wishlist_items_product_fk FOREIGN KEY (product_id) REFERENCES nova.products (id)
);
CREATE INDEX wishlist_items_product_idx ON nova.wishlist_items (product_id);
COMMENT ON TABLE nova.wishlist_items IS 'Products a customer saved for later (product level, not SKU). Hard delete on removal.';
