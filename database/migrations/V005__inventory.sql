-- =============================================================================
-- V005 — Domain D: Inventory.
-- Single source of truth:
--   on_hand  changes ONLY by inserting into inventory_movements (append-only ledger)
--   reserved changes ONLY through inventory_reservations (created in V008)
-- Both are applied to inventory_balances by SECURITY DEFINER triggers, so the
-- application role has no UPDATE right on balances at all (see V017).
-- =============================================================================

CREATE TABLE nova.warehouses (
    id           bigint GENERATED ALWAYS AS IDENTITY,
    code         varchar(32)  NOT NULL,
    name         varchar(120) NOT NULL,
    province     varchar(80)  NOT NULL,
    ward         varchar(80)  NOT NULL,
    address_line varchar(255) NOT NULL,
    status       varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT warehouses_pk PRIMARY KEY (id),
    CONSTRAINT warehouses_code_uk UNIQUE (code),
    CONSTRAINT warehouses_code_format_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]*$'),
    CONSTRAINT warehouses_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE'))
);
CREATE TRIGGER warehouses_set_updated_at BEFORE UPDATE ON nova.warehouses
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.warehouses IS 'Stock locations. MVP has one (HCM-01) but every stock row is keyed by warehouse so more can be added without schema change.';

CREATE TABLE nova.inventory_balances (
    warehouse_id bigint      NOT NULL,
    variant_id   bigint      NOT NULL,
    on_hand      integer     NOT NULL DEFAULT 0,
    reserved     integer     NOT NULL DEFAULT 0,
    available    integer     GENERATED ALWAYS AS (on_hand - reserved) STORED,
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT inventory_balances_pk PRIMARY KEY (warehouse_id, variant_id),
    CONSTRAINT inventory_balances_warehouse_fk FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses (id),
    CONSTRAINT inventory_balances_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT inventory_balances_on_hand_ck CHECK (on_hand >= 0),
    CONSTRAINT inventory_balances_reserved_ck CHECK (reserved >= 0),
    CONSTRAINT inventory_balances_reserved_le_on_hand_ck CHECK (reserved <= on_hand)
);
CREATE INDEX inventory_balances_variant_idx ON nova.inventory_balances (variant_id);
COMMENT ON TABLE nova.inventory_balances IS 'Current stock per (warehouse, SKU). Maintained only by triggers on inventory_movements and inventory_reservations. available = on_hand - reserved (never negative).';
COMMENT ON COLUMN nova.inventory_balances.on_hand IS 'Physical units in the warehouse (sum of movement deltas).';
COMMENT ON COLUMN nova.inventory_balances.reserved IS 'Units held for orders not yet handed to the carrier (sum of ACTIVE reservations).';
COMMENT ON COLUMN nova.inventory_balances.available IS 'Sellable units = on_hand - reserved. Generated column (read-only).';

CREATE SEQUENCE nova.purchase_receipt_code_seq;

CREATE TABLE nova.purchase_receipts (
    id                  bigint GENERATED ALWAYS AS IDENTITY,
    receipt_code        varchar(32)  NOT NULL DEFAULT nova.make_document_code('PR', nextval('nova.purchase_receipt_code_seq')),
    warehouse_id        bigint       NOT NULL,
    supplier_name       varchar(160) NOT NULL,
    supplier_invoice_no varchar(60),
    status              varchar(16)  NOT NULL DEFAULT 'DRAFT',
    received_at         timestamptz,
    posted_at           timestamptz,
    posted_by           bigint,
    note                text,
    created_by          bigint,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT purchase_receipts_pk PRIMARY KEY (id),
    CONSTRAINT purchase_receipts_code_uk UNIQUE (receipt_code),
    CONSTRAINT purchase_receipts_warehouse_fk FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses (id),
    CONSTRAINT purchase_receipts_posted_by_fk FOREIGN KEY (posted_by) REFERENCES nova.users (id),
    CONSTRAINT purchase_receipts_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT purchase_receipts_status_ck CHECK (status IN ('DRAFT', 'POSTED', 'CANCELLED')),
    CONSTRAINT purchase_receipts_posted_ck CHECK ((status = 'POSTED') = (posted_at IS NOT NULL AND received_at IS NOT NULL))
);
CREATE INDEX purchase_receipts_warehouse_idx ON nova.purchase_receipts (warehouse_id, received_at);
CREATE TRIGGER purchase_receipts_set_updated_at BEFORE UPDATE ON nova.purchase_receipts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.purchase_receipts IS 'Goods received from a supplier (phiếu nhập kho). DRAFT → POSTED (creates RECEIPT movements, then immutable) or CANCELLED. Never deleted once posted.';
COMMENT ON COLUMN nova.purchase_receipts.supplier_name IS 'Free text in MVP; a suppliers table is a FUTURE extension.';

CREATE TABLE nova.purchase_receipt_items (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    receipt_id  bigint  NOT NULL,
    variant_id  bigint  NOT NULL,
    quantity    integer NOT NULL,
    unit_cost   bigint  NOT NULL,
    CONSTRAINT purchase_receipt_items_pk PRIMARY KEY (id),
    CONSTRAINT purchase_receipt_items_receipt_fk FOREIGN KEY (receipt_id) REFERENCES nova.purchase_receipts (id),
    CONSTRAINT purchase_receipt_items_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT purchase_receipt_items_receipt_variant_uk UNIQUE (receipt_id, variant_id),
    CONSTRAINT purchase_receipt_items_quantity_ck CHECK (quantity > 0),
    CONSTRAINT purchase_receipt_items_unit_cost_ck CHECK (unit_cost >= 0)
);
CREATE INDEX purchase_receipt_items_variant_idx ON nova.purchase_receipt_items (variant_id);
COMMENT ON TABLE nova.purchase_receipt_items IS 'Lines of a purchase receipt: SKU, quantity, actual unit cost (VND). Immutable after the receipt is posted.';

CREATE TABLE nova.inventory_movements (
    id                     bigint GENERATED ALWAYS AS IDENTITY,
    warehouse_id           bigint      NOT NULL,
    variant_id             bigint      NOT NULL,
    movement_type          varchar(24) NOT NULL,
    quantity_delta         integer     NOT NULL,
    on_hand_after          integer     NOT NULL,
    unit_cost              bigint,
    purchase_receipt_id    bigint,
    reservation_id         bigint,
    return_request_item_id bigint,
    shipment_id            bigint,
    reason                 text,
    occurred_at            timestamptz NOT NULL DEFAULT now(),
    recorded_at            timestamptz NOT NULL DEFAULT now(),
    created_by             bigint,
    CONSTRAINT inventory_movements_pk PRIMARY KEY (id),
    CONSTRAINT inventory_movements_warehouse_fk FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses (id),
    CONSTRAINT inventory_movements_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT inventory_movements_receipt_fk FOREIGN KEY (purchase_receipt_id) REFERENCES nova.purchase_receipts (id),
    CONSTRAINT inventory_movements_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT inventory_movements_type_ck CHECK (movement_type IN
        ('RECEIPT', 'RETURN_RESTOCK', 'DELIVERY_RETURN', 'ADJUSTMENT_IN', 'SALE_SHIPMENT', 'ADJUSTMENT_OUT', 'WRITE_OFF')),
    CONSTRAINT inventory_movements_sign_ck CHECK (
        (movement_type IN ('RECEIPT', 'RETURN_RESTOCK', 'DELIVERY_RETURN', 'ADJUSTMENT_IN') AND quantity_delta > 0) OR
        (movement_type IN ('SALE_SHIPMENT', 'ADJUSTMENT_OUT', 'WRITE_OFF') AND quantity_delta < 0)),
    CONSTRAINT inventory_movements_on_hand_after_ck CHECK (on_hand_after >= 0),
    CONSTRAINT inventory_movements_unit_cost_ck CHECK (unit_cost IS NULL OR unit_cost >= 0),
    -- every movement must point at the document that caused it
    CONSTRAINT inventory_movements_reference_ck CHECK (
        (movement_type = 'RECEIPT'        AND purchase_receipt_id IS NOT NULL) OR
        (movement_type = 'SALE_SHIPMENT'  AND reservation_id IS NOT NULL) OR
        (movement_type = 'RETURN_RESTOCK' AND return_request_item_id IS NOT NULL) OR
        (movement_type = 'DELIVERY_RETURN' AND shipment_id IS NOT NULL) OR
        (movement_type IN ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'WRITE_OFF') AND coalesce(length(btrim(reason)), 0) > 0))
);
CREATE INDEX inventory_movements_variant_time_idx ON nova.inventory_movements (variant_id, occurred_at DESC);
CREATE INDEX inventory_movements_warehouse_idx ON nova.inventory_movements (warehouse_id);
CREATE INDEX inventory_movements_receipt_idx ON nova.inventory_movements (purchase_receipt_id) WHERE purchase_receipt_id IS NOT NULL;
CREATE UNIQUE INDEX inventory_movements_reservation_uk ON nova.inventory_movements (reservation_id) WHERE reservation_id IS NOT NULL;
CREATE INDEX inventory_movements_created_by_idx ON nova.inventory_movements (created_by) WHERE created_by IS NOT NULL;
COMMENT ON TABLE nova.inventory_movements IS 'Append-only stock ledger. Each row changes on_hand of one (warehouse, SKU) and records the resulting on_hand_after. Corrections are new ADJUSTMENT rows, never edits. Retained permanently.';
COMMENT ON COLUMN nova.inventory_movements.quantity_delta IS 'Signed change of on_hand: + for RECEIPT/RETURN_RESTOCK/DELIVERY_RETURN/ADJUSTMENT_IN, - for SALE_SHIPMENT/ADJUSTMENT_OUT/WRITE_OFF.';
COMMENT ON COLUMN nova.inventory_movements.on_hand_after IS 'on_hand right after this movement (filled by trigger) — makes audits and stock cards trivial.';
COMMENT ON COLUMN nova.inventory_movements.occurred_at IS 'Business time of the movement (may be earlier than recorded_at for back-dated paperwork).';
COMMENT ON COLUMN nova.inventory_movements.reservation_id IS 'SALE_SHIPMENT only: the reservation consumed when the order was handed to the carrier (unique → never shipped twice).';
COMMENT ON COLUMN nova.inventory_movements.return_request_item_id IS 'RETURN_RESTOCK only: the returned line put back on the shelf (defective goods are not restocked).';
COMMENT ON COLUMN nova.inventory_movements.shipment_id IS 'DELIVERY_RETURN only: parcel that came back after a failed delivery (FK added in V010).';

-- Applies a movement to the balance. SECURITY DEFINER: runs with owner rights so the
-- application role never needs UPDATE on inventory_balances.
CREATE FUNCTION nova.trg_inventory_movements_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_res record;
BEGIN
    IF NEW.movement_type = 'SALE_SHIPMENT' THEN
        -- Only the reservation-consume path may ship stock (see V008).
        SELECT r.status, r.quantity, r.variant_id, r.warehouse_id INTO v_res
        FROM nova.inventory_reservations r WHERE r.id = NEW.reservation_id;
        IF NOT FOUND OR v_res.status <> 'CONSUMED' OR v_res.variant_id <> NEW.variant_id
           OR v_res.warehouse_id <> NEW.warehouse_id OR NEW.quantity_delta <> -v_res.quantity THEN
            RAISE EXCEPTION 'BR-INV-005: SALE_SHIPMENT must come from consuming reservation %', NEW.reservation_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_sale_from_reservation';
        END IF;
    END IF;

    INSERT INTO nova.inventory_balances (warehouse_id, variant_id)
    VALUES (NEW.warehouse_id, NEW.variant_id)
    ON CONFLICT (warehouse_id, variant_id) DO NOTHING;

    UPDATE nova.inventory_balances
       SET on_hand = on_hand + NEW.quantity_delta, updated_at = now()
     WHERE warehouse_id = NEW.warehouse_id AND variant_id = NEW.variant_id
    RETURNING on_hand INTO NEW.on_hand_after;   -- CHECK constraints reject negative stock

    NEW.recorded_at := now();
    NEW.created_by  := coalesce(NEW.created_by, nova.current_actor_id());
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION nova.trg_inventory_movements_apply() IS 'BEFORE INSERT on inventory_movements: applies quantity_delta to inventory_balances.on_hand (row-locked, CHECK-protected) and fills on_hand_after.';

CREATE TRIGGER inventory_movements_apply BEFORE INSERT ON nova.inventory_movements
    FOR EACH ROW EXECUTE FUNCTION nova.trg_inventory_movements_apply();
CREATE TRIGGER inventory_movements_append_only BEFORE UPDATE OR DELETE ON nova.inventory_movements
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
CREATE TRIGGER inventory_movements_no_truncate BEFORE TRUNCATE ON nova.inventory_movements
    FOR EACH STATEMENT EXECUTE FUNCTION nova.trg_forbid_change();

-- Purchase receipt posting → RECEIPT movements. Posted receipts are frozen.
CREATE FUNCTION nova.trg_purchase_receipts_status()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'DRAFT' THEN
            RAISE EXCEPTION 'BR-INV-006: a purchase receipt must be created as DRAFT'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipts_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF OLD.status <> 'DRAFT' THEN
        RAISE EXCEPTION 'BR-INV-006: purchase receipt % is % and can no longer change', OLD.receipt_code, OLD.status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipts_status_transition';
    END IF;
    IF NEW.status = 'POSTED' THEN
        NEW.posted_at := coalesce(NEW.posted_at, now());
        NEW.received_at := coalesce(NEW.received_at, NEW.posted_at);
        NEW.posted_by := coalesce(NEW.posted_by, nova.current_actor_id());
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER purchase_receipts_status BEFORE INSERT OR UPDATE ON nova.purchase_receipts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_purchase_receipts_status();

CREATE FUNCTION nova.trg_purchase_receipts_post()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM nova.purchase_receipt_items WHERE receipt_id = NEW.id) THEN
        RAISE EXCEPTION 'BR-INV-006: purchase receipt % has no items', NEW.receipt_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipts_not_empty';
    END IF;
    INSERT INTO nova.inventory_movements
        (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, unit_cost,
         purchase_receipt_id, occurred_at, created_by)
    SELECT NEW.warehouse_id, i.variant_id, 'RECEIPT', i.quantity, 0, i.unit_cost,
           NEW.id, NEW.received_at, NEW.posted_by
    FROM nova.purchase_receipt_items i
    WHERE i.receipt_id = NEW.id
    ORDER BY i.variant_id;   -- deterministic lock order on balances
    RETURN NULL;
END;
$$;
CREATE TRIGGER purchase_receipts_post AFTER UPDATE OF status ON nova.purchase_receipts
    FOR EACH ROW WHEN (OLD.status = 'DRAFT' AND NEW.status = 'POSTED')
    EXECUTE FUNCTION nova.trg_purchase_receipts_post();

CREATE FUNCTION nova.trg_purchase_receipt_items_frozen()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_status text;
BEGIN
    SELECT status INTO v_status FROM nova.purchase_receipts
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.receipt_id ELSE NEW.receipt_id END;
    IF v_status <> 'DRAFT' THEN
        RAISE EXCEPTION 'BR-INV-006: items of a % purchase receipt are frozen', v_status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'purchase_receipt_items_frozen';
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER purchase_receipt_items_frozen BEFORE INSERT OR UPDATE OR DELETE ON nova.purchase_receipt_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_purchase_receipt_items_frozen();
