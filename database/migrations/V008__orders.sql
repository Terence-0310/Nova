-- =============================================================================
-- V008 — Domain F: Orders & checkout (+ stock reservations and voucher redemptions,
-- which need order rows to exist).
--
-- Checkout = ONE transaction in the backend:
--   1. INSERT orders            (UNIQUE user_id + checkout_idempotency_key → no duplicates)
--   2. INSERT order_items       (price/name/SKU/warranty snapshot read from the catalog)
--   3. INSERT inventory_reservations, ordered by variant_id (trigger: reserved += qty,
--      CHECK reserved <= on_hand → no overselling, row lock serialises buyers)
--   4. INSERT order_discounts   (trigger: voucher used_count += 1, CHECK limit)
--   5. INSERT payments          (V009)
--   6. COMMIT                   (deferred trigger verifies totals = Σ lines)
-- =============================================================================

CREATE SEQUENCE nova.order_code_seq;

CREATE TABLE nova.orders (
    id                          bigint GENERATED ALWAYS AS IDENTITY,
    order_code                  varchar(32)  NOT NULL DEFAULT nova.make_document_code('ORD', nextval('nova.order_code_seq')),
    user_id                     bigint       NOT NULL,
    status                      varchar(24)  NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    payment_status              varchar(24)  NOT NULL DEFAULT 'UNPAID',
    payment_method              varchar(24)  NOT NULL,
    currency                    char(3)      NOT NULL DEFAULT 'VND',
    subtotal_amount             bigint       NOT NULL,
    merchandise_discount_amount bigint       NOT NULL DEFAULT 0,
    shipping_fee_amount         bigint       NOT NULL DEFAULT 0,
    shipping_discount_amount    bigint       NOT NULL DEFAULT 0,
    total_amount                bigint       NOT NULL,
    recipient_name              varchar(120) NOT NULL,
    recipient_phone             varchar(15)  NOT NULL,
    shipping_province           varchar(80)  NOT NULL,
    shipping_ward               varchar(80)  NOT NULL,
    shipping_address_line       varchar(255) NOT NULL,
    customer_note               varchar(500),
    checkout_idempotency_key    uuid         NOT NULL,
    checkout_request_hash       bytea,
    placed_at                   timestamptz  NOT NULL DEFAULT now(),
    status_changed_at           timestamptz  NOT NULL DEFAULT now(),
    confirmed_at                timestamptz,
    packing_at                  timestamptz,
    shipped_at                  timestamptz,
    delivered_at                timestamptz,
    completed_at                timestamptz,
    cancelled_at                timestamptz,
    cancelled_by                bigint,
    cancel_reason_code          varchar(32),
    cancel_note                 varchar(500),
    created_at                  timestamptz  NOT NULL DEFAULT now(),
    updated_at                  timestamptz  NOT NULL DEFAULT now(),
    version                     bigint       NOT NULL DEFAULT 0,
    CONSTRAINT orders_pk PRIMARY KEY (id),
    CONSTRAINT orders_code_uk UNIQUE (order_code),
    CONSTRAINT orders_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT orders_cancelled_by_fk FOREIGN KEY (cancelled_by) REFERENCES nova.users (id),
    CONSTRAINT orders_idempotency_uk UNIQUE (user_id, checkout_idempotency_key),
    CONSTRAINT orders_status_ck CHECK (status IN
        ('PENDING_CONFIRMATION', 'CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT orders_payment_status_ck CHECK (payment_status IN
        ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED')),
    CONSTRAINT orders_payment_method_ck CHECK (payment_method IN ('COD', 'BANK_TRANSFER', 'SANDBOX_GATEWAY')),
    CONSTRAINT orders_currency_ck CHECK (currency = 'VND'),
    CONSTRAINT orders_amounts_non_negative_ck CHECK (subtotal_amount > 0 AND merchandise_discount_amount >= 0
        AND shipping_fee_amount >= 0 AND shipping_discount_amount >= 0 AND total_amount >= 0),
    CONSTRAINT orders_merchandise_discount_ck CHECK (merchandise_discount_amount <= subtotal_amount),
    CONSTRAINT orders_shipping_discount_ck CHECK (shipping_discount_amount <= shipping_fee_amount),
    CONSTRAINT orders_total_formula_ck CHECK (total_amount =
        subtotal_amount - merchandise_discount_amount + shipping_fee_amount - shipping_discount_amount),
    CONSTRAINT orders_recipient_phone_ck CHECK (recipient_phone ~ '^\+?[0-9]{9,14}$'),
    CONSTRAINT orders_request_hash_len_ck CHECK (checkout_request_hash IS NULL OR octet_length(checkout_request_hash) = 32),
    CONSTRAINT orders_cancel_reason_ck CHECK (cancel_reason_code IS NULL OR cancel_reason_code IN
        ('CUSTOMER_REQUEST', 'OUT_OF_STOCK', 'PAYMENT_FAILED', 'PAYMENT_TIMEOUT', 'UNREACHABLE_CUSTOMER',
         'DELIVERY_FAILED', 'SUSPECTED_FRAUD', 'OTHER')),
    CONSTRAINT orders_cancelled_consistency_ck CHECK (
        (status = 'CANCELLED') = (cancelled_at IS NOT NULL AND cancel_reason_code IS NOT NULL)),
    CONSTRAINT orders_timeline_ck CHECK (status_changed_at >= placed_at)
);
CREATE INDEX orders_user_placed_idx ON nova.orders (user_id, placed_at DESC);
CREATE INDEX orders_cancelled_by_idx ON nova.orders (cancelled_by) WHERE cancelled_by IS NOT NULL;
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON nova.orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.orders IS 'Customer order header incl. money totals and delivery address snapshot. Never deleted (accounting/tax retention); cancelled orders stay with status CANCELLED.';
COMMENT ON COLUMN nova.orders.order_code IS 'Public order code shown to customers, e.g. ORD-261202-000042. The bigint id stays internal.';
COMMENT ON COLUMN nova.orders.status IS 'Order lifecycle (see order_status_transitions). Payment, shipment and returns have their own status columns/tables.';
COMMENT ON COLUMN nova.orders.payment_status IS 'Derived from payments/refunds by trigger (V009). Read-only for the application.';
COMMENT ON COLUMN nova.orders.subtotal_amount IS 'Σ order_items.line_subtotal (VND, before discounts).';
COMMENT ON COLUMN nova.orders.merchandise_discount_amount IS 'Σ order_items.discount_amount = Σ MERCHANDISE voucher discounts (VND).';
COMMENT ON COLUMN nova.orders.shipping_fee_amount IS 'Shipping fee charged to the customer (VND). Not merchandise revenue.';
COMMENT ON COLUMN nova.orders.total_amount IS 'Amount the customer pays = subtotal - merchandise discount + shipping fee - shipping discount.';
COMMENT ON COLUMN nova.orders.recipient_name IS 'Address snapshot copied at checkout; independent from the address book.';
COMMENT ON COLUMN nova.orders.checkout_idempotency_key IS 'UUID generated by the app per checkout attempt; retried requests reuse it → same order, never a duplicate.';
COMMENT ON COLUMN nova.orders.checkout_request_hash IS 'SHA-256 of the checkout payload; lets the backend reject a reused key with a different cart (HTTP 409/422).';
COMMENT ON COLUMN nova.orders.status_changed_at IS 'Business time of the latest status change (defaults to now(); back-office may record the real event time).';

CREATE TABLE nova.order_status_transitions (
    from_status varchar(24) NOT NULL,
    to_status   varchar(24) NOT NULL,
    actor_scope varchar(20) NOT NULL,
    description varchar(200) NOT NULL,
    CONSTRAINT order_status_transitions_pk PRIMARY KEY (from_status, to_status),
    CONSTRAINT order_status_transitions_actor_ck CHECK (actor_scope IN ('STAFF', 'CUSTOMER_OR_STAFF', 'SYSTEM_OR_STAFF'))
);
COMMENT ON TABLE nova.order_status_transitions IS 'Transition matrix of the order lifecycle. A status change not listed here is rejected by trigger.';
COMMENT ON COLUMN nova.order_status_transitions.actor_scope IS 'Who may trigger it (enforced by the backend; documentation for the DB).';

INSERT INTO nova.order_status_transitions (from_status, to_status, actor_scope, description) VALUES
    ('PENDING_CONFIRMATION', 'CONFIRMED', 'STAFF',             'Nhân viên xác nhận tồn kho và địa chỉ'),
    ('PENDING_CONFIRMATION', 'CANCELLED', 'CUSTOMER_OR_STAFF', 'Khách hoặc nhân viên hủy trước xác nhận'),
    ('CONFIRMED',            'PACKING',   'STAFF',             'Bắt đầu đóng gói'),
    ('CONFIRMED',            'CANCELLED', 'STAFF',             'Hủy sau xác nhận (khách yêu cầu, hết hàng...)'),
    ('PACKING',              'SHIPPING',  'STAFF',             'Bàn giao đơn vị vận chuyển (xuất kho)'),
    ('PACKING',              'CANCELLED', 'STAFF',             'Hủy khi đang đóng gói'),
    ('SHIPPING',             'DELIVERED', 'SYSTEM_OR_STAFF',   'Giao thành công'),
    ('SHIPPING',             'CANCELLED', 'SYSTEM_OR_STAFF',   'Giao thất bại / hoàn về kho'),
    ('DELIVERED',            'COMPLETED', 'SYSTEM_OR_STAFF',   'Hoàn tất sau khi đã thu tiền');

CREATE TABLE nova.order_status_history (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    order_id    bigint      NOT NULL,
    from_status varchar(24),
    to_status   varchar(24) NOT NULL,
    changed_at  timestamptz NOT NULL,
    changed_by  bigint,
    note        varchar(500),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_status_history_pk PRIMARY KEY (id),
    CONSTRAINT order_status_history_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT order_status_history_changed_by_fk FOREIGN KEY (changed_by) REFERENCES nova.users (id)
);
CREATE INDEX order_status_history_order_idx ON nova.order_status_history (order_id, changed_at);
CREATE INDEX order_status_history_changed_by_idx ON nova.order_status_history (changed_by) WHERE changed_by IS NOT NULL;
CREATE TRIGGER order_status_history_append_only BEFORE UPDATE OR DELETE ON nova.order_status_history
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.order_status_history IS 'Append-only timeline of every order status change, written by trigger (cannot be skipped or edited). Retained with the order.';
COMMENT ON COLUMN nova.order_status_history.changed_by IS 'Acting user from SET LOCAL nova.actor_user_id; NULL = system job.';

CREATE TABLE nova.order_items (
    id                       bigint GENERATED ALWAYS AS IDENTITY,
    order_id                 bigint       NOT NULL,
    variant_id               bigint       NOT NULL,
    product_id               bigint       NOT NULL,
    sku                      varchar(64)  NOT NULL,
    product_name             varchar(200) NOT NULL,
    variant_name             varchar(120) NOT NULL,
    option_values            jsonb        NOT NULL DEFAULT '{}'::jsonb,
    image_url                varchar(500),
    unit_price               bigint       NOT NULL,
    unit_cost                bigint       NOT NULL,
    quantity                 integer      NOT NULL,
    line_subtotal            bigint       NOT NULL,
    discount_amount          bigint       NOT NULL DEFAULT 0,
    line_total               bigint       NOT NULL,
    warranty_policy_id       bigint,
    warranty_provider        varchar(16),
    warranty_months          smallint     NOT NULL DEFAULT 0,
    warranty_terms           text,
    source_bundle_id         bigint,
    return_claimed_quantity  integer      NOT NULL DEFAULT 0,
    created_at               timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT order_items_pk PRIMARY KEY (id),
    CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT order_items_variant_product_fk FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants (id, product_id),
    CONSTRAINT order_items_warranty_policy_fk FOREIGN KEY (warranty_policy_id) REFERENCES nova.warranty_policies (id),
    CONSTRAINT order_items_order_variant_uk UNIQUE (order_id, variant_id),
    CONSTRAINT order_items_id_order_uk UNIQUE (id, order_id),
    CONSTRAINT order_items_id_variant_uk UNIQUE (id, variant_id),
    CONSTRAINT order_items_quantity_ck CHECK (quantity BETWEEN 1 AND 99),
    CONSTRAINT order_items_unit_price_ck CHECK (unit_price > 0),
    CONSTRAINT order_items_unit_cost_ck CHECK (unit_cost >= 0),
    CONSTRAINT order_items_line_subtotal_ck CHECK (line_subtotal = unit_price * quantity),
    CONSTRAINT order_items_discount_ck CHECK (discount_amount BETWEEN 0 AND line_subtotal),
    CONSTRAINT order_items_line_total_ck CHECK (line_total = line_subtotal - discount_amount),
    CONSTRAINT order_items_warranty_ck CHECK (warranty_months BETWEEN 0 AND 60
        AND (warranty_months = 0 OR (warranty_provider IS NOT NULL AND warranty_terms IS NOT NULL))),
    CONSTRAINT order_items_warranty_provider_ck CHECK (warranty_provider IS NULL OR warranty_provider IN ('NOVA', 'MANUFACTURER', 'DISTRIBUTOR')),
    CONSTRAINT order_items_return_claimed_ck CHECK (return_claimed_quantity BETWEEN 0 AND quantity),
    CONSTRAINT order_items_option_values_object_ck CHECK (jsonb_typeof(option_values) = 'object')
);
CREATE INDEX order_items_variant_idx ON nova.order_items (variant_id);
CREATE INDEX order_items_product_idx ON nova.order_items (product_id);
CREATE INDEX order_items_warranty_policy_idx ON nova.order_items (warranty_policy_id) WHERE warranty_policy_id IS NOT NULL;
COMMENT ON TABLE nova.order_items IS 'Order lines with a full snapshot (name, SKU, options, price, cost, warranty terms) so history never changes when the catalog changes. Immutable except return_claimed_quantity; never deleted.';
COMMENT ON COLUMN nova.order_items.unit_price IS 'Selling price per unit at checkout (VND), read from product_variants.price by the backend — never from the client.';
COMMENT ON COLUMN nova.order_items.unit_cost IS 'Unit cost at checkout (VND) for gross-margin reporting. Internal only.';
COMMENT ON COLUMN nova.order_items.discount_amount IS 'Share of MERCHANDISE voucher discounts allocated to this line (VND, pro-rata, remainder on the largest line). Used to compute refunds.';
COMMENT ON COLUMN nova.order_items.line_total IS 'line_subtotal - discount_amount: what the customer actually paid for this line.';
COMMENT ON COLUMN nova.order_items.warranty_months IS 'Warranty length promised at purchase (snapshot of warranty_policies.duration_months).';
COMMENT ON COLUMN nova.order_items.warranty_terms IS 'Warranty conditions text as shown at purchase (snapshot).';
COMMENT ON COLUMN nova.order_items.return_claimed_quantity IS 'Units already covered by open/completed return requests (trigger-maintained counter, CHECK ≤ quantity).';

CREATE TABLE nova.order_discounts (
    id                  bigint GENERATED ALWAYS AS IDENTITY,
    order_id            bigint      NOT NULL,
    voucher_id          bigint      NOT NULL,
    target              varchar(16) NOT NULL,
    voucher_code        varchar(32) NOT NULL,
    amount              bigint      NOT NULL,
    voucher_released_at timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_discounts_pk PRIMARY KEY (id),
    CONSTRAINT order_discounts_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT order_discounts_voucher_fk FOREIGN KEY (voucher_id) REFERENCES nova.vouchers (id),
    CONSTRAINT order_discounts_order_voucher_uk UNIQUE (order_id, voucher_id),
    CONSTRAINT order_discounts_order_target_uk UNIQUE (order_id, target),
    CONSTRAINT order_discounts_target_ck CHECK (target IN ('MERCHANDISE', 'SHIPPING')),
    CONSTRAINT order_discounts_amount_ck CHECK (amount > 0)
);
CREATE INDEX order_discounts_voucher_idx ON nova.order_discounts (voucher_id) WHERE voucher_released_at IS NULL;
COMMENT ON TABLE nova.order_discounts IS 'Voucher redemptions per order (= "voucher usage"). Max one voucher per target per order. The amount is history and never changes; voucher_released_at returns the usage slot when the order is cancelled.';
COMMENT ON COLUMN nova.order_discounts.voucher_code IS 'Snapshot of the code at checkout.';
COMMENT ON COLUMN nova.order_discounts.voucher_released_at IS 'Set when the order is cancelled; the voucher can then be used again (used_count decremented).';

CREATE TABLE nova.inventory_reservations (
    id             bigint GENERATED ALWAYS AS IDENTITY,
    order_item_id  bigint      NOT NULL,
    variant_id     bigint      NOT NULL,
    warehouse_id   bigint      NOT NULL,
    quantity       integer     NOT NULL,
    status         varchar(16) NOT NULL DEFAULT 'ACTIVE',
    reserved_at    timestamptz NOT NULL DEFAULT now(),
    released_at    timestamptz,
    consumed_at    timestamptz,
    release_reason varchar(32),
    CONSTRAINT inventory_reservations_pk PRIMARY KEY (id),
    CONSTRAINT inventory_reservations_order_item_fk FOREIGN KEY (order_item_id, variant_id) REFERENCES nova.order_items (id, variant_id),
    CONSTRAINT inventory_reservations_warehouse_fk FOREIGN KEY (warehouse_id) REFERENCES nova.warehouses (id),
    CONSTRAINT inventory_reservations_order_item_uk UNIQUE (order_item_id),
    CONSTRAINT inventory_reservations_quantity_ck CHECK (quantity > 0),
    CONSTRAINT inventory_reservations_status_ck CHECK (status IN ('ACTIVE', 'RELEASED', 'CONSUMED')),
    CONSTRAINT inventory_reservations_state_ck CHECK (
        (status = 'ACTIVE'   AND released_at IS NULL AND consumed_at IS NULL) OR
        (status = 'RELEASED' AND released_at IS NOT NULL AND consumed_at IS NULL AND release_reason IS NOT NULL) OR
        (status = 'CONSUMED' AND consumed_at IS NOT NULL AND released_at IS NULL))
);
CREATE INDEX inventory_reservations_active_idx ON nova.inventory_reservations (warehouse_id, variant_id) WHERE status = 'ACTIVE';
CREATE INDEX inventory_reservations_variant_idx ON nova.inventory_reservations (variant_id);
COMMENT ON TABLE nova.inventory_reservations IS 'Stock held for an order line (inventory domain). ACTIVE → RELEASED (order cancelled before shipping) or ACTIVE → CONSUMED (handed to carrier: on_hand decremented). Each transition happens at most once. Never deleted.';
COMMENT ON COLUMN nova.inventory_reservations.release_reason IS 'Why the hold ended without shipping, e.g. ORDER_CANCELLED.';

ALTER TABLE nova.inventory_movements
    ADD CONSTRAINT inventory_movements_reservation_fk FOREIGN KEY (reservation_id) REFERENCES nova.inventory_reservations (id);

-- ---------------------------------------------------------------------------
-- Orders: insert rules, immutable snapshot, status transition matrix, history.
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.trg_orders_before_write()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING_CONFIRMATION' OR NEW.payment_status <> 'UNPAID'
           OR NEW.confirmed_at IS NOT NULL OR NEW.packing_at IS NOT NULL OR NEW.shipped_at IS NOT NULL
           OR NEW.delivered_at IS NOT NULL OR NEW.completed_at IS NOT NULL OR NEW.cancelled_at IS NOT NULL THEN
            RAISE EXCEPTION 'BR-ORD-003: a new order must start as PENDING_CONFIRMATION / UNPAID'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_initial_state';
        END IF;
        NEW.status_changed_at := NEW.placed_at;
        RETURN NEW;
    END IF;

    -- Immutable snapshot (BR-ORD-001, BR-ORD-002)
    IF (NEW.order_code, NEW.user_id, NEW.payment_method, NEW.currency, NEW.subtotal_amount,
        NEW.merchandise_discount_amount, NEW.shipping_fee_amount, NEW.shipping_discount_amount,
        NEW.total_amount, NEW.checkout_idempotency_key, NEW.checkout_request_hash, NEW.placed_at)
       IS DISTINCT FROM
       (OLD.order_code, OLD.user_id, OLD.payment_method, OLD.currency, OLD.subtotal_amount,
        OLD.merchandise_discount_amount, OLD.shipping_fee_amount, OLD.shipping_discount_amount,
        OLD.total_amount, OLD.checkout_idempotency_key, OLD.checkout_request_hash, OLD.placed_at) THEN
        RAISE EXCEPTION 'BR-ORD-001: order % money/identity fields are immutable after checkout', OLD.order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_immutable_snapshot';
    END IF;

    -- Delivery address may be corrected only before packing starts.
    IF (NEW.recipient_name, NEW.recipient_phone, NEW.shipping_province, NEW.shipping_ward, NEW.shipping_address_line)
       IS DISTINCT FROM
       (OLD.recipient_name, OLD.recipient_phone, OLD.shipping_province, OLD.shipping_ward, OLD.shipping_address_line)
       AND OLD.status NOT IN ('PENDING_CONFIRMATION', 'CONFIRMED') THEN
        RAISE EXCEPTION 'BR-ORD-007: delivery address of order % cannot change in status %', OLD.order_code, OLD.status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_address_locked';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT EXISTS (SELECT 1 FROM nova.order_status_transitions t
                       WHERE t.from_status = OLD.status AND t.to_status = NEW.status) THEN
            RAISE EXCEPTION 'BR-ORD-004: invalid order status transition % → % (order %)', OLD.status, NEW.status, OLD.order_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_status_transition';
        END IF;
        -- Business time of the change: caller may supply it, otherwise now().
        IF NEW.status_changed_at IS NOT DISTINCT FROM OLD.status_changed_at THEN
            NEW.status_changed_at := now();
        ELSIF NEW.status_changed_at < OLD.status_changed_at THEN
            RAISE EXCEPTION 'BR-ORD-004: status_changed_at cannot go back in time'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_status_time_monotonic';
        END IF;
        CASE NEW.status
            WHEN 'CONFIRMED' THEN NEW.confirmed_at := NEW.status_changed_at;
            WHEN 'PACKING'   THEN NEW.packing_at   := NEW.status_changed_at;
            WHEN 'SHIPPING'  THEN NEW.shipped_at   := NEW.status_changed_at;
            WHEN 'DELIVERED' THEN NEW.delivered_at := NEW.status_changed_at;
            WHEN 'COMPLETED' THEN NEW.completed_at := NEW.status_changed_at;
            WHEN 'CANCELLED' THEN
                NEW.cancelled_at := NEW.status_changed_at;
                NEW.cancelled_by := coalesce(NEW.cancelled_by, nova.current_actor_id());
            ELSE NULL;
        END CASE;
    ELSIF NEW.status_changed_at IS DISTINCT FROM OLD.status_changed_at
       OR (NEW.confirmed_at, NEW.packing_at, NEW.shipped_at, NEW.delivered_at, NEW.completed_at, NEW.cancelled_at)
          IS DISTINCT FROM
          (OLD.confirmed_at, OLD.packing_at, OLD.shipped_at, OLD.delivered_at, OLD.completed_at, OLD.cancelled_at) THEN
        RAISE EXCEPTION 'BR-ORD-004: milestone timestamps change only together with a status change'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_milestones_managed';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER orders_before_write BEFORE INSERT OR UPDATE ON nova.orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_orders_before_write();

-- SECURITY DEFINER: the application role has no INSERT right on the history table,
-- so history can only be produced by real status changes.
CREATE FUNCTION nova.trg_orders_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    INSERT INTO nova.order_status_history (order_id, from_status, to_status, changed_at, changed_by, note)
    VALUES (NEW.id,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END,
            NEW.status,
            NEW.status_changed_at,
            nova.current_actor_id(),
            CASE WHEN NEW.status = 'CANCELLED'
                 THEN left(NEW.cancel_reason_code || coalesce(': ' || NEW.cancel_note, ''), 500) END);
    RETURN NULL;
END;
$$;
CREATE TRIGGER orders_history_insert AFTER INSERT ON nova.orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_orders_history();
CREATE TRIGGER orders_history_update AFTER UPDATE OF status ON nova.orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_orders_history();

CREATE TRIGGER orders_no_delete BEFORE DELETE ON nova.orders
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

-- ---------------------------------------------------------------------------
-- Order items: only while the order is new; snapshot immutable afterwards.
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.trg_order_items_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_status text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-ORD-002: order lines are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
    ELSIF TG_OP = 'INSERT' THEN
        SELECT status INTO v_status FROM nova.orders WHERE id = NEW.order_id;
        IF v_status <> 'PENDING_CONFIRMATION' THEN
            RAISE EXCEPTION 'BR-ORD-002: cannot add lines to an order in status %', v_status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
        END IF;
        RETURN NEW;
    END IF;
    -- UPDATE: only the trigger-maintained return counter may change.
    IF (NEW.order_id, NEW.variant_id, NEW.product_id, NEW.sku, NEW.product_name, NEW.variant_name,
        NEW.option_values, NEW.image_url, NEW.unit_price, NEW.unit_cost, NEW.quantity, NEW.line_subtotal,
        NEW.discount_amount, NEW.line_total, NEW.warranty_policy_id, NEW.warranty_provider,
        NEW.warranty_months, NEW.warranty_terms, NEW.source_bundle_id, NEW.created_at)
       IS DISTINCT FROM
       (OLD.order_id, OLD.variant_id, OLD.product_id, OLD.sku, OLD.product_name, OLD.variant_name,
        OLD.option_values, OLD.image_url, OLD.unit_price, OLD.unit_cost, OLD.quantity, OLD.line_subtotal,
        OLD.discount_amount, OLD.line_total, OLD.warranty_policy_id, OLD.warranty_provider,
        OLD.warranty_months, OLD.warranty_terms, OLD.source_bundle_id, OLD.created_at) THEN
        RAISE EXCEPTION 'BR-ORD-001: order line % is an immutable snapshot', OLD.id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_items_immutable';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_items_guard BEFORE INSERT OR UPDATE OR DELETE ON nova.order_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_order_items_guard();

-- ---------------------------------------------------------------------------
-- Totals consistency, checked at COMMIT (deferred): header = Σ lines = Σ discounts.
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.assert_order_totals(p_order_id bigint)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    o            record;
    v_lines      integer;
    v_subtotal   bigint;
    v_line_disc  bigint;
    v_merch_disc bigint;
    v_ship_disc  bigint;
BEGIN
    SELECT * INTO o FROM nova.orders WHERE id = p_order_id;
    SELECT count(*), coalesce(sum(line_subtotal), 0), coalesce(sum(discount_amount), 0)
      INTO v_lines, v_subtotal, v_line_disc
      FROM nova.order_items WHERE order_id = p_order_id;
    SELECT coalesce(sum(amount) FILTER (WHERE target = 'MERCHANDISE'), 0),
           coalesce(sum(amount) FILTER (WHERE target = 'SHIPPING'), 0)
      INTO v_merch_disc, v_ship_disc
      FROM nova.order_discounts WHERE order_id = p_order_id;

    IF v_lines = 0 OR o.subtotal_amount <> v_subtotal OR o.merchandise_discount_amount <> v_line_disc
       OR o.merchandise_discount_amount <> v_merch_disc OR o.shipping_discount_amount <> v_ship_disc THEN
        RAISE EXCEPTION 'BR-ORD-005: totals of order % do not match its lines/discounts (lines=%, subtotal %/%, item discount %/%, voucher %/%, shipping discount %/%)',
            o.order_code, v_lines, o.subtotal_amount, v_subtotal, o.merchandise_discount_amount, v_line_disc,
            o.merchandise_discount_amount, v_merch_disc, o.shipping_discount_amount, v_ship_disc
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_totals_match_lines';
    END IF;
END;
$$;
COMMENT ON FUNCTION nova.assert_order_totals(bigint) IS 'Raises BR-ORD-005 when order header totals differ from Σ order_items / Σ order_discounts.';

CREATE FUNCTION nova.trg_assert_order_totals()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_TABLE_NAME = 'orders' THEN
        PERFORM nova.assert_order_totals(NEW.id);
    ELSE
        PERFORM nova.assert_order_totals(NEW.order_id);
    END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER orders_totals_match_lines AFTER INSERT ON nova.orders
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_order_totals();
CREATE CONSTRAINT TRIGGER order_items_totals_match AFTER INSERT ON nova.order_items
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_order_totals();
CREATE CONSTRAINT TRIGGER order_discounts_totals_match AFTER INSERT ON nova.order_discounts
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION nova.trg_assert_order_totals();

-- ---------------------------------------------------------------------------
-- Voucher redemption (order_discounts) ⇄ vouchers.used_count.
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.trg_order_discounts_redeem()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v  record;
    o  record;
    v_user_uses integer;
    v_base bigint;
BEGIN
    IF NEW.voucher_released_at IS NOT NULL THEN
        RAISE EXCEPTION 'BR-PRM-004: a redemption cannot be created already released'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_redeem_rules';
    END IF;
    SELECT * INTO o FROM nova.orders WHERE id = NEW.order_id;
    IF o.status <> 'PENDING_CONFIRMATION' THEN
        RAISE EXCEPTION 'BR-PRM-004: vouchers can only be applied at checkout'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_redeem_rules';
    END IF;

    -- Atomic counter: locks the voucher row; CHECK vouchers_used_count_ck rejects the
    -- (limit+1)-th concurrent redemption (BR-PRM-002).
    UPDATE nova.vouchers SET used_count = used_count + 1
     WHERE id = NEW.voucher_id
    RETURNING * INTO v;

    IF v.status <> 'ACTIVE' OR o.placed_at < v.starts_at OR o.placed_at >= v.ends_at THEN
        RAISE EXCEPTION 'BR-PRM-001: voucher % is not active for this order', v.code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_voucher_active';
    END IF;
    IF v.target <> NEW.target THEN
        RAISE EXCEPTION 'BR-PRM-001: voucher % targets %, not %', v.code, v.target, NEW.target
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_voucher_target';
    END IF;
    IF o.subtotal_amount < v.min_order_amount THEN
        RAISE EXCEPTION 'BR-PRM-001: order subtotal % is below the voucher minimum %', o.subtotal_amount, v.min_order_amount
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_min_order';
    END IF;
    v_base := CASE NEW.target WHEN 'MERCHANDISE' THEN o.subtotal_amount ELSE o.shipping_fee_amount END;
    IF NEW.amount > nova.voucher_max_discount(v.discount_type, v.discount_value, v.max_discount_amount, v_base) THEN
        RAISE EXCEPTION 'BR-PRM-003: discount % exceeds the maximum % allowed by voucher %', NEW.amount,
            nova.voucher_max_discount(v.discount_type, v.discount_value, v.max_discount_amount, v_base), v.code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_amount_le_allowed';
    END IF;

    -- Per-customer limit; serialised by the voucher row lock taken above.
    SELECT count(*) INTO v_user_uses
      FROM nova.order_discounts d JOIN nova.orders x ON x.id = d.order_id
     WHERE d.voucher_id = NEW.voucher_id AND d.voucher_released_at IS NULL AND x.user_id = o.user_id;
    IF v_user_uses >= v.usage_limit_per_user THEN
        RAISE EXCEPTION 'BR-PRM-002: customer already used voucher % % time(s)', v.code, v_user_uses
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_per_user_limit';
    END IF;

    NEW.voucher_code := v.code;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_discounts_redeem BEFORE INSERT ON nova.order_discounts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_order_discounts_redeem();

CREATE FUNCTION nova.trg_order_discounts_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' OR (NEW.order_id, NEW.voucher_id, NEW.target, NEW.voucher_code, NEW.amount, NEW.created_at)
       IS DISTINCT FROM (OLD.order_id, OLD.voucher_id, OLD.target, OLD.voucher_code, OLD.amount, OLD.created_at)
       OR OLD.voucher_released_at IS NOT NULL THEN
        RAISE EXCEPTION 'BR-PRM-004: a voucher redemption can only be released once and is otherwise immutable'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_immutable';
    END IF;
    IF NEW.voucher_released_at IS NOT NULL THEN
        IF (SELECT status FROM nova.orders WHERE id = NEW.order_id) <> 'CANCELLED' THEN
            RAISE EXCEPTION 'BR-PRM-004: voucher usage is released only for cancelled orders'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'order_discounts_release_cancelled_only';
        END IF;
        UPDATE nova.vouchers SET used_count = used_count - 1 WHERE id = NEW.voucher_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER order_discounts_release BEFORE UPDATE OR DELETE ON nova.order_discounts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_order_discounts_release();

-- ---------------------------------------------------------------------------
-- Reservations ⇄ inventory_balances.reserved (BR-INV-001..004).
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.trg_inventory_reservations_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_item_qty integer;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT quantity INTO v_item_qty FROM nova.order_items WHERE id = NEW.order_item_id;
        IF NEW.status <> 'ACTIVE' OR NEW.quantity <> v_item_qty THEN
            RAISE EXCEPTION 'BR-INV-002: reservation must be ACTIVE and equal to the order line quantity (%)', v_item_qty
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_matches_line';
        END IF;
        -- Row-locked atomic increment. If the balance row does not exist, nothing is in stock.
        UPDATE nova.inventory_balances
           SET reserved = reserved + NEW.quantity, updated_at = now()
         WHERE warehouse_id = NEW.warehouse_id AND variant_id = NEW.variant_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'BR-INV-002: SKU % has no stock in warehouse %', NEW.variant_id, NEW.warehouse_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_balances_reserved_le_on_hand';
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-INV-004: reservations are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_transition';
    END IF;

    IF (NEW.order_item_id, NEW.variant_id, NEW.warehouse_id, NEW.quantity, NEW.reserved_at)
       IS DISTINCT FROM (OLD.order_item_id, OLD.variant_id, OLD.warehouse_id, OLD.quantity, OLD.reserved_at)
       OR OLD.status <> 'ACTIVE' OR NEW.status NOT IN ('RELEASED', 'CONSUMED') THEN
        RAISE EXCEPTION 'BR-INV-004: reservation % can only move once from ACTIVE to RELEASED or CONSUMED (was %, requested %)',
            OLD.id, OLD.status, NEW.status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_reservations_transition';
    END IF;

    IF NEW.status = 'RELEASED' THEN
        NEW.released_at := coalesce(NEW.released_at, now());
        NEW.release_reason := coalesce(NEW.release_reason, 'ORDER_CANCELLED');
    ELSE
        NEW.consumed_at := coalesce(NEW.consumed_at, now());
    END IF;

    UPDATE nova.inventory_balances
       SET reserved = reserved - OLD.quantity, updated_at = now()
     WHERE warehouse_id = OLD.warehouse_id AND variant_id = OLD.variant_id;
    RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_reservations_apply BEFORE INSERT OR UPDATE OR DELETE ON nova.inventory_reservations
    FOR EACH ROW EXECUTE FUNCTION nova.trg_inventory_reservations_apply();

-- CONSUMED → write the SALE_SHIPMENT ledger row (on_hand -= quantity).
CREATE FUNCTION nova.trg_inventory_reservations_consume()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_cost bigint;
BEGIN
    SELECT unit_cost INTO v_cost FROM nova.order_items WHERE id = NEW.order_item_id;
    INSERT INTO nova.inventory_movements
        (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, unit_cost, reservation_id, occurred_at)
    VALUES (NEW.warehouse_id, NEW.variant_id, 'SALE_SHIPMENT', -NEW.quantity, 0, v_cost, NEW.id, NEW.consumed_at);
    RETURN NULL;
END;
$$;
CREATE TRIGGER inventory_reservations_consume AFTER UPDATE OF status ON nova.inventory_reservations
    FOR EACH ROW WHEN (OLD.status = 'ACTIVE' AND NEW.status = 'CONSUMED')
    EXECUTE FUNCTION nova.trg_inventory_reservations_consume();
