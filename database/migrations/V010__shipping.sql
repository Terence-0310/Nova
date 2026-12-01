-- =============================================================================
-- V010 — Domain H: Shipping.
-- MVP: one active shipment per order (partial unique index). Multi-parcel is a
-- FUTURE extension (shipment_items) — dropping that index is the only change needed.
-- Nova does not compute routes or simulate GPS; status comes from staff/carrier.
-- =============================================================================

CREATE TABLE nova.shipping_providers (
    id                    bigint GENERATED ALWAYS AS IDENTITY,
    code                  varchar(32)  NOT NULL,
    name                  varchar(120) NOT NULL,
    tracking_url_template varchar(300),
    status                varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at            timestamptz  NOT NULL DEFAULT now(),
    updated_at            timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT shipping_providers_pk PRIMARY KEY (id),
    CONSTRAINT shipping_providers_code_uk UNIQUE (code),
    CONSTRAINT shipping_providers_code_format_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9_]*$'),
    CONSTRAINT shipping_providers_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT shipping_providers_tracking_url_ck CHECK (tracking_url_template IS NULL OR tracking_url_template ~ '^https://.*\{tracking_number\}')
);
CREATE TRIGGER shipping_providers_set_updated_at BEFORE UPDATE ON nova.shipping_providers
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.shipping_providers IS 'Carriers (and NOVA_SELF for own delivery in HCMC). Deactivated, not deleted.';
COMMENT ON COLUMN nova.shipping_providers.tracking_url_template IS 'Public tracking link with {tracking_number} placeholder.';

CREATE SEQUENCE nova.shipment_code_seq;

CREATE TABLE nova.shipments (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    shipment_code   varchar(32) NOT NULL DEFAULT nova.make_document_code('SHP', nextval('nova.shipment_code_seq')),
    order_id        bigint      NOT NULL,
    provider_id     bigint      NOT NULL,
    tracking_number varchar(60),
    status          varchar(16) NOT NULL DEFAULT 'PENDING',
    carrier_fee     bigint      NOT NULL DEFAULT 0,
    cod_amount      bigint      NOT NULL DEFAULT 0,
    picked_up_at    timestamptz,
    delivered_at    timestamptz,
    failed_at       timestamptz,
    returned_at     timestamptz,
    failure_reason  varchar(300),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         bigint      NOT NULL DEFAULT 0,
    CONSTRAINT shipments_pk PRIMARY KEY (id),
    CONSTRAINT shipments_code_uk UNIQUE (shipment_code),
    CONSTRAINT shipments_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT shipments_provider_fk FOREIGN KEY (provider_id) REFERENCES nova.shipping_providers (id),
    CONSTRAINT shipments_tracking_uk UNIQUE (provider_id, tracking_number),
    CONSTRAINT shipments_status_ck CHECK (status IN ('PENDING', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED')),
    CONSTRAINT shipments_carrier_fee_ck CHECK (carrier_fee >= 0),
    CONSTRAINT shipments_cod_amount_ck CHECK (cod_amount >= 0),
    CONSTRAINT shipments_delivered_ck CHECK ((status = 'DELIVERED') = (delivered_at IS NOT NULL)),
    CONSTRAINT shipments_picked_up_ck CHECK (status IN ('PENDING', 'CANCELLED') OR picked_up_at IS NOT NULL)
);
CREATE UNIQUE INDEX shipments_one_active_per_order_uk ON nova.shipments (order_id) WHERE status <> 'CANCELLED';
CREATE INDEX shipments_order_idx ON nova.shipments (order_id);
CREATE INDEX shipments_open_idx ON nova.shipments (provider_id, status) WHERE status IN ('PENDING', 'PICKED_UP', 'IN_TRANSIT', 'FAILED');
CREATE TRIGGER shipments_set_updated_at BEFORE UPDATE ON nova.shipments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.shipments IS 'Parcel handed to a carrier. PENDING → PICKED_UP → IN_TRANSIT → DELIVERED; FAILED → IN_TRANSIT (retry) | RETURNED. Never deleted.';
COMMENT ON COLUMN nova.shipments.carrier_fee IS 'What the carrier charges Nova (VND) — a cost, not the fee the customer pays (orders.shipping_fee_amount).';
COMMENT ON COLUMN nova.shipments.cod_amount IS 'Cash the carrier must collect (VND): order total for COD, 0 otherwise.';

CREATE TABLE nova.shipment_events (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    shipment_id       bigint       NOT NULL,
    status            varchar(16)  NOT NULL,
    description       varchar(300) NOT NULL,
    location          varchar(160),
    source            varchar(16)  NOT NULL,
    external_event_id varchar(100),
    occurred_at       timestamptz  NOT NULL,
    recorded_at       timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT shipment_events_pk PRIMARY KEY (id),
    CONSTRAINT shipment_events_shipment_fk FOREIGN KEY (shipment_id) REFERENCES nova.shipments (id),
    CONSTRAINT shipment_events_external_uk UNIQUE (shipment_id, external_event_id),
    CONSTRAINT shipment_events_status_ck CHECK (status IN ('PENDING', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED')),
    CONSTRAINT shipment_events_source_ck CHECK (source IN ('STATUS_CHANGE', 'CARRIER', 'STAFF'))
);
CREATE INDEX shipment_events_shipment_idx ON nova.shipment_events (shipment_id, occurred_at);
CREATE TRIGGER shipment_events_append_only BEFORE UPDATE OR DELETE ON nova.shipment_events
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.shipment_events IS 'Append-only tracking timeline (status changes + carrier scan events). external_event_id deduplicates carrier webhooks.';

CREATE FUNCTION nova.trg_shipments_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_ok boolean;
    v_order_status text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT status INTO v_order_status FROM nova.orders WHERE id = NEW.order_id;
        IF v_order_status NOT IN ('CONFIRMED', 'PACKING') OR NEW.status <> 'PENDING' THEN
            RAISE EXCEPTION 'BR-SHP-001: a shipment is created as PENDING for a CONFIRMED/PACKING order (order is %)', v_order_status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.order_id <> OLD.order_id OR NEW.provider_id <> OLD.provider_id
       OR (OLD.tracking_number IS NOT NULL AND NEW.tracking_number IS DISTINCT FROM OLD.tracking_number) THEN
        RAISE EXCEPTION 'BR-SHP-001: shipment % order/carrier/tracking number cannot be changed', OLD.shipment_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'PENDING'    THEN NEW.status IN ('PICKED_UP', 'CANCELLED')
            WHEN 'PICKED_UP'  THEN NEW.status IN ('IN_TRANSIT', 'DELIVERED', 'FAILED')
            WHEN 'IN_TRANSIT' THEN NEW.status IN ('DELIVERED', 'FAILED')
            WHEN 'FAILED'     THEN NEW.status IN ('IN_TRANSIT', 'RETURNED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-SHP-002: invalid shipment transition % → % (%)', OLD.status, NEW.status, OLD.shipment_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_status_transition';
        END IF;
        CASE NEW.status
            WHEN 'PICKED_UP' THEN NEW.picked_up_at := coalesce(NEW.picked_up_at, now());
            WHEN 'DELIVERED' THEN NEW.delivered_at := coalesce(NEW.delivered_at, now());
            WHEN 'FAILED'    THEN NEW.failed_at    := coalesce(NEW.failed_at, now());
            WHEN 'RETURNED'  THEN NEW.returned_at  := coalesce(NEW.returned_at, now());
            ELSE NULL;
        END CASE;
        IF NEW.status IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED') AND NEW.tracking_number IS NULL
           AND (SELECT code FROM nova.shipping_providers WHERE id = NEW.provider_id) <> 'NOVA_SELF' THEN
            RAISE EXCEPTION 'BR-SHP-003: a carrier shipment needs a tracking number once picked up'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'shipments_tracking_required';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER shipments_guard BEFORE INSERT OR UPDATE ON nova.shipments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_shipments_guard();
CREATE TRIGGER shipments_no_delete BEFORE DELETE ON nova.shipments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_shipments_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO nova.shipment_events (shipment_id, status, description, source, occurred_at)
    VALUES (NEW.id, NEW.status,
            CASE WHEN TG_OP = 'INSERT' THEN 'Tạo vận đơn' ELSE 'Trạng thái: ' || OLD.status || ' → ' || NEW.status END,
            'STATUS_CHANGE',
            CASE NEW.status
                WHEN 'PICKED_UP' THEN NEW.picked_up_at
                WHEN 'IN_TRANSIT' THEN greatest(NEW.picked_up_at, coalesce(NEW.failed_at, NEW.picked_up_at))
                WHEN 'DELIVERED' THEN NEW.delivered_at
                WHEN 'FAILED'    THEN NEW.failed_at
                WHEN 'RETURNED'  THEN NEW.returned_at
                WHEN 'PENDING'   THEN NEW.created_at
                ELSE now() END);
    RETURN NULL;
END;
$$;
CREATE TRIGGER shipments_event_insert AFTER INSERT ON nova.shipments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_shipments_event();
CREATE TRIGGER shipments_event_update AFTER UPDATE OF status ON nova.shipments
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_shipments_event();

-- ---------------------------------------------------------------------------
-- Failed delivery: goods that come back are put on hand again via DELIVERY_RETURN,
-- at most the shipped quantity, once per (shipment, SKU) (BR-INV-008).
-- ---------------------------------------------------------------------------
ALTER TABLE nova.inventory_movements ADD CONSTRAINT inventory_movements_shipment_fk
    FOREIGN KEY (shipment_id) REFERENCES nova.shipments (id);
CREATE UNIQUE INDEX inventory_movements_delivery_return_uk ON nova.inventory_movements (shipment_id, variant_id)
    WHERE movement_type = 'DELIVERY_RETURN';

CREATE FUNCTION nova.trg_inventory_movements_check_delivery_return()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_status  text;
    v_shipped integer;
BEGIN
    SELECT s.status, (SELECT sum(i.quantity) FROM nova.order_items i
                      WHERE i.order_id = s.order_id AND i.variant_id = NEW.variant_id)
      INTO v_status, v_shipped
      FROM nova.shipments s WHERE s.id = NEW.shipment_id;
    IF v_status <> 'RETURNED' OR v_shipped IS NULL OR NEW.quantity_delta > v_shipped THEN
        RAISE EXCEPTION 'BR-INV-008: delivery return must reference a RETURNED shipment and ≤ % shipped unit(s) of this SKU', coalesce(v_shipped, 0)
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_delivery_return_matches';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_movements_check_delivery_return BEFORE INSERT ON nova.inventory_movements
    FOR EACH ROW WHEN (NEW.movement_type = 'DELIVERY_RETURN')
    EXECUTE FUNCTION nova.trg_inventory_movements_check_delivery_return();
