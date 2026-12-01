-- =============================================================================
-- V013 — Domain K: Nova Care (after-sales).
-- Warranty ≠ return ≠ refund:
--   warranty_records / warranty_claims : repair/replace within the warranty period
--   return_requests / return_request_items : sending goods back (refund or exchange)
--   refunds (V009)                     : money movement, may be caused by a return
-- Every return and warranty claim owns a support ticket; the ticket thread is the
-- single place where its status history and conversation are kept.
-- =============================================================================

CREATE SEQUENCE nova.ticket_code_seq;
CREATE SEQUENCE nova.return_code_seq;
CREATE SEQUENCE nova.warranty_code_seq;
CREATE SEQUENCE nova.claim_code_seq;

CREATE TABLE nova.support_tickets (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    ticket_code       varchar(32)  NOT NULL DEFAULT nova.make_document_code('TKT', nextval('nova.ticket_code_seq')),
    customer_id       bigint       NOT NULL,
    order_id          bigint,
    order_item_id     bigint,
    category          varchar(16)  NOT NULL,
    subject           varchar(200) NOT NULL,
    status            varchar(20)  NOT NULL DEFAULT 'OPEN',
    priority          varchar(8)   NOT NULL DEFAULT 'NORMAL',
    assigned_to       bigint,
    due_at            timestamptz,
    first_response_at timestamptz,
    resolved_at       timestamptz,
    closed_at         timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),
    version           bigint       NOT NULL DEFAULT 0,
    CONSTRAINT support_tickets_pk PRIMARY KEY (id),
    CONSTRAINT support_tickets_code_uk UNIQUE (ticket_code),
    CONSTRAINT support_tickets_customer_fk FOREIGN KEY (customer_id) REFERENCES nova.users (id),
    CONSTRAINT support_tickets_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT support_tickets_order_item_fk FOREIGN KEY (order_item_id, order_id) REFERENCES nova.order_items (id, order_id),
    CONSTRAINT support_tickets_assigned_to_fk FOREIGN KEY (assigned_to) REFERENCES nova.users (id),
    CONSTRAINT support_tickets_category_ck CHECK (category IN
        ('GENERAL', 'ORDER', 'PAYMENT', 'SHIPPING', 'COMPATIBILITY', 'RETURN', 'WARRANTY')),
    CONSTRAINT support_tickets_status_ck CHECK (status IN ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED')),
    CONSTRAINT support_tickets_priority_ck CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    CONSTRAINT support_tickets_order_item_needs_order_ck CHECK (order_item_id IS NULL OR order_id IS NOT NULL),
    CONSTRAINT support_tickets_case_needs_order_ck CHECK (category NOT IN ('RETURN', 'WARRANTY') OR order_id IS NOT NULL),
    CONSTRAINT support_tickets_closed_ck CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL))
);
CREATE INDEX support_tickets_customer_idx ON nova.support_tickets (customer_id, created_at DESC);
CREATE INDEX support_tickets_order_idx ON nova.support_tickets (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX support_tickets_queue_idx ON nova.support_tickets (status, priority, due_at) WHERE status <> 'CLOSED';
CREATE INDEX support_tickets_assigned_idx ON nova.support_tickets (assigned_to) WHERE assigned_to IS NOT NULL;
CREATE TRIGGER support_tickets_set_updated_at BEFORE UPDATE ON nova.support_tickets
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.support_tickets IS 'Customer support cases (optionally tied to an order line). OPEN → IN_PROGRESS ↔ WAITING_CUSTOMER → RESOLVED → CLOSED. Kept with the order history.';
COMMENT ON COLUMN nova.support_tickets.first_response_at IS 'First STAFF_REPLY time (set by trigger) — KPI "phản hồi đầu tiên".';
COMMENT ON COLUMN nova.support_tickets.due_at IS 'SLA deadline promised to the customer.';

CREATE TABLE nova.support_ticket_messages (
    id           bigint GENERATED ALWAYS AS IDENTITY,
    ticket_id    bigint      NOT NULL,
    author_id    bigint,
    message_type varchar(20) NOT NULL,
    body         text        NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT support_ticket_messages_pk PRIMARY KEY (id),
    CONSTRAINT support_ticket_messages_ticket_fk FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets (id),
    CONSTRAINT support_ticket_messages_author_fk FOREIGN KEY (author_id) REFERENCES nova.users (id),
    CONSTRAINT support_ticket_messages_type_ck CHECK (message_type IN
        ('CUSTOMER_MESSAGE', 'STAFF_REPLY', 'INTERNAL_NOTE', 'STATUS_CHANGE', 'SYSTEM')),
    CONSTRAINT support_ticket_messages_body_ck CHECK (length(btrim(body)) > 0),
    CONSTRAINT support_ticket_messages_author_ck CHECK (message_type IN ('STATUS_CHANGE', 'SYSTEM') OR author_id IS NOT NULL)
);
CREATE INDEX support_ticket_messages_ticket_idx ON nova.support_ticket_messages (ticket_id, created_at);
CREATE INDEX support_ticket_messages_author_idx ON nova.support_ticket_messages (author_id) WHERE author_id IS NOT NULL;
CREATE TRIGGER support_ticket_messages_append_only BEFORE UPDATE OR DELETE ON nova.support_ticket_messages
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.support_ticket_messages IS 'Append-only ticket thread: customer/staff messages, internal notes and automatic STATUS_CHANGE entries for the ticket, its return request or warranty claim. INTERNAL_NOTE is never shown to customers.';

CREATE FUNCTION nova.trg_support_tickets_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner bigint;
    v_ok boolean;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.customer_id <> OLD.customer_id THEN
        IF NEW.order_id IS NOT NULL THEN
            SELECT user_id INTO v_owner FROM nova.orders WHERE id = NEW.order_id;
            IF v_owner <> NEW.customer_id THEN
                RAISE EXCEPTION 'BR-CARE-005: order % does not belong to customer %', NEW.order_id, NEW.customer_id
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_order_owner';
            END IF;
        END IF;
    END IF;
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'OPEN' THEN
            RAISE EXCEPTION 'BR-CARE-006: a ticket starts as OPEN'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'OPEN'             THEN NEW.status IN ('IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED')
            WHEN 'IN_PROGRESS'      THEN NEW.status IN ('WAITING_CUSTOMER', 'RESOLVED')
            WHEN 'WAITING_CUSTOMER' THEN NEW.status IN ('IN_PROGRESS', 'RESOLVED', 'CLOSED')
            WHEN 'RESOLVED'         THEN NEW.status IN ('IN_PROGRESS', 'CLOSED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-CARE-006: invalid ticket transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'support_tickets_status_transition';
        END IF;
        IF NEW.status = 'RESOLVED' THEN NEW.resolved_at := coalesce(NEW.resolved_at, now()); END IF;
        IF NEW.status = 'IN_PROGRESS' THEN NEW.resolved_at := NULL; END IF;
        IF NEW.status = 'CLOSED' THEN NEW.closed_at := coalesce(NEW.closed_at, now()); END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER support_tickets_guard BEFORE INSERT OR UPDATE ON nova.support_tickets
    FOR EACH ROW EXECUTE FUNCTION nova.trg_support_tickets_guard();
CREATE TRIGGER support_tickets_no_delete BEFORE DELETE ON nova.support_tickets
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

-- Writes a STATUS_CHANGE line into a ticket thread (used by tickets, returns, claims).
CREATE FUNCTION nova.log_ticket_status(p_ticket_id bigint, p_body text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
    INSERT INTO nova.support_ticket_messages (ticket_id, author_id, message_type, body)
    VALUES (p_ticket_id, nova.current_actor_id(), 'STATUS_CHANGE', p_body);
$$;

CREATE FUNCTION nova.trg_support_tickets_log()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM nova.log_ticket_status(NEW.id, 'Ticket: ' || OLD.status || ' → ' || NEW.status);
    RETURN NULL;
END;
$$;
CREATE TRIGGER support_tickets_log AFTER UPDATE OF status ON nova.support_tickets
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_support_tickets_log();

-- First staff reply → first_response_at (KPI).
CREATE FUNCTION nova.trg_support_ticket_messages_first_response()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
BEGIN
    UPDATE nova.support_tickets SET first_response_at = NEW.created_at
     WHERE id = NEW.ticket_id AND first_response_at IS NULL;
    RETURN NULL;
END;
$$;
CREATE TRIGGER support_ticket_messages_first_response AFTER INSERT ON nova.support_ticket_messages
    FOR EACH ROW WHEN (NEW.message_type = 'STAFF_REPLY')
    EXECUTE FUNCTION nova.trg_support_ticket_messages_first_response();

-- ---------------------------------------------------------------------------
-- Warranty records: created automatically when an order is DELIVERED, using the
-- terms snapshotted on the order line (not the current policy).
-- ---------------------------------------------------------------------------
CREATE TABLE nova.warranty_records (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    warranty_code   varchar(32) NOT NULL DEFAULT nova.make_document_code('WR', nextval('nova.warranty_code_seq')),
    order_item_id   bigint      NOT NULL,
    quantity        integer     NOT NULL,
    provider        varchar(16) NOT NULL,
    starts_on       date        NOT NULL,
    ends_on         date        NOT NULL,
    status          varchar(8)  NOT NULL DEFAULT 'ACTIVE',
    void_reason     varchar(200),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT warranty_records_pk PRIMARY KEY (id),
    CONSTRAINT warranty_records_code_uk UNIQUE (warranty_code),
    CONSTRAINT warranty_records_order_item_fk FOREIGN KEY (order_item_id) REFERENCES nova.order_items (id),
    CONSTRAINT warranty_records_order_item_uk UNIQUE (order_item_id),
    CONSTRAINT warranty_records_quantity_ck CHECK (quantity > 0),
    CONSTRAINT warranty_records_provider_ck CHECK (provider IN ('NOVA', 'MANUFACTURER', 'DISTRIBUTOR')),
    CONSTRAINT warranty_records_period_ck CHECK (ends_on >= starts_on),
    CONSTRAINT warranty_records_status_ck CHECK (status IN ('ACTIVE', 'VOID')),
    CONSTRAINT warranty_records_void_ck CHECK ((status = 'VOID') = (void_reason IS NOT NULL))
);
CREATE INDEX warranty_records_ends_on_idx ON nova.warranty_records (ends_on) WHERE status = 'ACTIVE';
COMMENT ON TABLE nova.warranty_records IS 'Warranty entitlement per delivered order line: period computed from delivery date + months snapshotted at purchase. "Expired" is derived (ends_on < today), not stored. VOID when the line is fully returned/refunded.';
COMMENT ON COLUMN nova.warranty_records.starts_on IS 'Delivery date in Asia/Ho_Chi_Minh.';
COMMENT ON COLUMN nova.warranty_records.ends_on IS 'Last covered day (inclusive) = starts_on + warranty_months - 1 day.';

CREATE FUNCTION nova.trg_orders_create_warranty()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_start date := (NEW.delivered_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
    INSERT INTO nova.warranty_records (order_item_id, quantity, provider, starts_on, ends_on, created_at)
    SELECT i.id, i.quantity, i.warranty_provider, v_start,
           (v_start + make_interval(months => i.warranty_months) - interval '1 day')::date,
           NEW.delivered_at
    FROM nova.order_items i
    WHERE i.order_id = NEW.id AND i.warranty_months > 0
    ON CONFLICT (order_item_id) DO NOTHING;
    RETURN NULL;
END;
$$;
CREATE TRIGGER orders_create_warranty AFTER UPDATE OF status ON nova.orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'DELIVERED')
    EXECUTE FUNCTION nova.trg_orders_create_warranty();

CREATE TABLE nova.warranty_claims (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    claim_code         varchar(32)  NOT NULL DEFAULT nova.make_document_code('WC', nextval('nova.claim_code_seq')),
    warranty_record_id bigint       NOT NULL,
    ticket_id          bigint       NOT NULL,
    quantity           integer      NOT NULL DEFAULT 1,
    issue_description  text         NOT NULL,
    status             varchar(16)  NOT NULL DEFAULT 'SUBMITTED',
    resolution         varchar(16),
    resolution_note    text,
    submitted_at       timestamptz  NOT NULL DEFAULT now(),
    decided_at         timestamptz,
    completed_at       timestamptz,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT warranty_claims_pk PRIMARY KEY (id),
    CONSTRAINT warranty_claims_code_uk UNIQUE (claim_code),
    CONSTRAINT warranty_claims_record_fk FOREIGN KEY (warranty_record_id) REFERENCES nova.warranty_records (id),
    CONSTRAINT warranty_claims_ticket_fk FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets (id),
    CONSTRAINT warranty_claims_ticket_uk UNIQUE (ticket_id),
    CONSTRAINT warranty_claims_quantity_ck CHECK (quantity > 0),
    CONSTRAINT warranty_claims_status_ck CHECK (status IN
        ('SUBMITTED', 'IN_REVIEW', 'APPROVED', 'IN_SERVICE', 'COMPLETED', 'REJECTED', 'CANCELLED')),
    CONSTRAINT warranty_claims_resolution_ck CHECK (resolution IS NULL OR resolution IN ('REPAIR', 'REPLACE', 'REFUND')),
    CONSTRAINT warranty_claims_resolution_required_ck CHECK (status NOT IN ('APPROVED', 'IN_SERVICE', 'COMPLETED') OR resolution IS NOT NULL),
    CONSTRAINT warranty_claims_rejection_note_ck CHECK (status <> 'REJECTED' OR coalesce(length(btrim(resolution_note)), 0) > 0)
);
CREATE INDEX warranty_claims_record_idx ON nova.warranty_claims (warranty_record_id);
CREATE INDEX warranty_claims_open_idx ON nova.warranty_claims (status) WHERE status IN ('SUBMITTED', 'IN_REVIEW', 'APPROVED', 'IN_SERVICE');
CREATE TRIGGER warranty_claims_set_updated_at BEFORE UPDATE ON nova.warranty_claims
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.warranty_claims IS 'Warranty service request (repair/replace/refund) against a warranty record, within its period. SUBMITTED → IN_REVIEW → APPROVED → IN_SERVICE → COMPLETED, or REJECTED/CANCELLED. Never deleted.';

CREATE FUNCTION nova.trg_warranty_claims_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    w record;
    t record;
    v_ok boolean;
    v_day date;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT wr.*, oi.order_id INTO w
          FROM nova.warranty_records wr JOIN nova.order_items oi ON oi.id = wr.order_item_id
         WHERE wr.id = NEW.warranty_record_id;
        v_day := (NEW.submitted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
        IF w.status <> 'ACTIVE' OR v_day NOT BETWEEN w.starts_on AND w.ends_on THEN
            RAISE EXCEPTION 'BR-CARE-003: warranty % is not valid on % (period % – %, status %)',
                w.warranty_code, v_day, w.starts_on, w.ends_on, w.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_within_period';
        END IF;
        IF NEW.quantity > w.quantity THEN
            RAISE EXCEPTION 'BR-CARE-003: claim quantity % exceeds warranted quantity %', NEW.quantity, w.quantity
                USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_quantity_le_record';
        END IF;
        SELECT * INTO t FROM nova.support_tickets WHERE id = NEW.ticket_id;
        IF t.category <> 'WARRANTY' OR t.order_id <> w.order_id OR t.order_item_id IS DISTINCT FROM w.order_item_id THEN
            RAISE EXCEPTION 'BR-CARE-005: ticket % must be a WARRANTY ticket for the same order line', t.ticket_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_ticket_matches';
        END IF;
        IF NEW.status <> 'SUBMITTED' THEN
            RAISE EXCEPTION 'BR-CARE-006: a warranty claim starts as SUBMITTED'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.warranty_record_id, NEW.ticket_id, NEW.quantity, NEW.submitted_at)
       IS DISTINCT FROM (OLD.warranty_record_id, OLD.ticket_id, OLD.quantity, OLD.submitted_at) THEN
        RAISE EXCEPTION 'BR-CARE-006: claim % identity fields are immutable', OLD.claim_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'SUBMITTED'  THEN NEW.status IN ('IN_REVIEW', 'REJECTED', 'CANCELLED')
            WHEN 'IN_REVIEW'  THEN NEW.status IN ('APPROVED', 'REJECTED')
            WHEN 'APPROVED'   THEN NEW.status IN ('IN_SERVICE', 'COMPLETED')
            WHEN 'IN_SERVICE' THEN NEW.status IN ('COMPLETED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-CARE-006: invalid warranty claim transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'warranty_claims_status_transition';
        END IF;
        IF NEW.status IN ('APPROVED', 'REJECTED') THEN NEW.decided_at := coalesce(NEW.decided_at, now()); END IF;
        IF NEW.status = 'COMPLETED' THEN NEW.completed_at := coalesce(NEW.completed_at, now()); END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER warranty_claims_guard BEFORE INSERT OR UPDATE ON nova.warranty_claims
    FOR EACH ROW EXECUTE FUNCTION nova.trg_warranty_claims_guard();
CREATE TRIGGER warranty_claims_no_delete BEFORE DELETE ON nova.warranty_claims
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_warranty_claims_log()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM nova.log_ticket_status(NEW.ticket_id,
        'Bảo hành ' || NEW.claim_code || ': ' || coalesce(OLD.status || ' → ', '') || NEW.status);
    RETURN NULL;
END;
$$;
CREATE TRIGGER warranty_claims_log_insert AFTER INSERT ON nova.warranty_claims
    FOR EACH ROW EXECUTE FUNCTION nova.trg_warranty_claims_log();
CREATE TRIGGER warranty_claims_log_update AFTER UPDATE OF status ON nova.warranty_claims
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_warranty_claims_log();

-- ---------------------------------------------------------------------------
-- Returns.
-- ---------------------------------------------------------------------------
CREATE TABLE nova.return_requests (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    return_code   varchar(32)  NOT NULL DEFAULT nova.make_document_code('RT', nextval('nova.return_code_seq')),
    order_id      bigint       NOT NULL,
    ticket_id     bigint       NOT NULL,
    reason_code   varchar(24)  NOT NULL,
    customer_note text,
    status        varchar(16)  NOT NULL DEFAULT 'REQUESTED',
    resolution    varchar(16),
    staff_note    text,
    requested_at  timestamptz  NOT NULL DEFAULT now(),
    decided_at    timestamptz,
    received_at   timestamptz,
    completed_at  timestamptz,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    version       bigint       NOT NULL DEFAULT 0,
    CONSTRAINT return_requests_pk PRIMARY KEY (id),
    CONSTRAINT return_requests_code_uk UNIQUE (return_code),
    CONSTRAINT return_requests_order_fk FOREIGN KEY (order_id) REFERENCES nova.orders (id),
    CONSTRAINT return_requests_ticket_fk FOREIGN KEY (ticket_id) REFERENCES nova.support_tickets (id),
    CONSTRAINT return_requests_ticket_uk UNIQUE (ticket_id),
    CONSTRAINT return_requests_id_order_uk UNIQUE (id, order_id),
    CONSTRAINT return_requests_reason_ck CHECK (reason_code IN
        ('DEFECTIVE', 'WRONG_ITEM', 'NOT_COMPATIBLE', 'NOT_AS_DESCRIBED', 'DAMAGED_IN_TRANSIT', 'CHANGED_MIND', 'OTHER')),
    CONSTRAINT return_requests_status_ck CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT return_requests_resolution_ck CHECK (resolution IS NULL OR resolution IN ('REFUND', 'EXCHANGE')),
    CONSTRAINT return_requests_resolution_required_ck CHECK (status NOT IN ('APPROVED', 'RECEIVED', 'COMPLETED') OR resolution IS NOT NULL)
);
CREATE INDEX return_requests_order_idx ON nova.return_requests (order_id);
CREATE INDEX return_requests_open_idx ON nova.return_requests (status, requested_at) WHERE status IN ('REQUESTED', 'APPROVED', 'RECEIVED');
CREATE TRIGGER return_requests_set_updated_at BEFORE UPDATE ON nova.return_requests
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.return_requests IS 'Customer request to send goods back. REQUESTED → APPROVED → RECEIVED → COMPLETED, or REJECTED/CANCELLED (claimed quantities are then released). Never deleted.';
COMMENT ON COLUMN nova.return_requests.reason_code IS 'NOT_COMPATIBLE feeds the KPI "tỷ lệ trả do sai tương thích".';

CREATE TABLE nova.return_request_items (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    return_request_id bigint      NOT NULL,
    order_id          bigint      NOT NULL,
    order_item_id     bigint      NOT NULL,
    quantity          integer     NOT NULL,
    item_condition    varchar(16),
    restock_decision  varchar(16) NOT NULL DEFAULT 'PENDING',
    CONSTRAINT return_request_items_pk PRIMARY KEY (id),
    -- both composite FKs share order_id → the line must belong to the request's order
    CONSTRAINT return_request_items_request_fk FOREIGN KEY (return_request_id, order_id) REFERENCES nova.return_requests (id, order_id),
    CONSTRAINT return_request_items_order_item_fk FOREIGN KEY (order_item_id, order_id) REFERENCES nova.order_items (id, order_id),
    CONSTRAINT return_request_items_request_line_uk UNIQUE (return_request_id, order_item_id),
    CONSTRAINT return_request_items_quantity_ck CHECK (quantity > 0),
    CONSTRAINT return_request_items_condition_ck CHECK (item_condition IS NULL OR item_condition IN ('UNOPENED', 'OPENED_GOOD', 'DEFECTIVE', 'DAMAGED')),
    CONSTRAINT return_request_items_restock_ck CHECK (restock_decision IN ('PENDING', 'RESTOCK', 'WRITE_OFF')),
    -- defective/damaged goods are never put back on sale (BR-INV-007)
    CONSTRAINT return_request_items_no_restock_defective_ck CHECK (
        restock_decision <> 'RESTOCK' OR item_condition IN ('UNOPENED', 'OPENED_GOOD'))
);
CREATE INDEX return_request_items_order_item_idx ON nova.return_request_items (order_item_id);
COMMENT ON TABLE nova.return_request_items IS 'Lines and quantities being returned. Σ quantity of open/completed requests per order line ≤ quantity bought (counter order_items.return_claimed_quantity + CHECK).';
COMMENT ON COLUMN nova.return_request_items.order_id IS 'Redundant copy of the order id, only to enforce with composite FKs that the line belongs to the same order as the request.';
COMMENT ON COLUMN nova.return_request_items.restock_decision IS 'After inspection: RESTOCK (back to sellable stock via RETURN_RESTOCK movement) or WRITE_OFF.';

ALTER TABLE nova.refunds ADD CONSTRAINT refunds_return_request_fk FOREIGN KEY (return_request_id) REFERENCES nova.return_requests (id);
CREATE INDEX refunds_return_request_idx ON nova.refunds (return_request_id) WHERE return_request_id IS NOT NULL;
ALTER TABLE nova.inventory_movements ADD CONSTRAINT inventory_movements_return_item_fk
    FOREIGN KEY (return_request_item_id) REFERENCES nova.return_request_items (id);
CREATE UNIQUE INDEX inventory_movements_return_item_uk ON nova.inventory_movements (return_request_item_id) WHERE return_request_item_id IS NOT NULL;

CREATE FUNCTION nova.trg_return_requests_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    o record;
    t record;
    v_ok boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO o FROM nova.orders WHERE id = NEW.order_id;
        IF o.status NOT IN ('DELIVERED', 'COMPLETED') THEN
            RAISE EXCEPTION 'BR-CARE-001: order % is % — only delivered orders can be returned', o.order_code, o.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_order_delivered';
        END IF;
        SELECT * INTO t FROM nova.support_tickets WHERE id = NEW.ticket_id;
        IF t.category <> 'RETURN' OR t.order_id <> NEW.order_id THEN
            RAISE EXCEPTION 'BR-CARE-005: ticket % must be a RETURN ticket of the same order', t.ticket_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_ticket_matches';
        END IF;
        IF NEW.status <> 'REQUESTED' THEN
            RAISE EXCEPTION 'BR-CARE-006: a return request starts as REQUESTED'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF (NEW.order_id, NEW.ticket_id, NEW.reason_code, NEW.requested_at)
       IS DISTINCT FROM (OLD.order_id, OLD.ticket_id, OLD.reason_code, OLD.requested_at) THEN
        RAISE EXCEPTION 'BR-CARE-006: return % identity fields are immutable', OLD.return_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'REQUESTED' THEN NEW.status IN ('APPROVED', 'REJECTED', 'CANCELLED')
            WHEN 'APPROVED'  THEN NEW.status IN ('RECEIVED', 'CANCELLED')
            WHEN 'RECEIVED'  THEN NEW.status IN ('COMPLETED')
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-CARE-006: invalid return transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_requests_status_transition';
        END IF;
        IF NEW.status IN ('APPROVED', 'REJECTED') THEN NEW.decided_at := coalesce(NEW.decided_at, now()); END IF;
        IF NEW.status = 'RECEIVED' THEN NEW.received_at := coalesce(NEW.received_at, now()); END IF;
        IF NEW.status = 'COMPLETED' THEN NEW.completed_at := coalesce(NEW.completed_at, now()); END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER return_requests_guard BEFORE INSERT OR UPDATE ON nova.return_requests
    FOR EACH ROW EXECUTE FUNCTION nova.trg_return_requests_guard();
CREATE TRIGGER return_requests_no_delete BEFORE DELETE ON nova.return_requests
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_return_requests_after_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_line record;
BEGIN
    PERFORM nova.log_ticket_status(NEW.ticket_id,
        'Đổi trả ' || NEW.return_code || ': ' || coalesce(OLD.status || ' → ', '') || NEW.status);
    -- Rejected/cancelled requests give their quantity back (BR-CARE-002).
    IF TG_OP = 'UPDATE' AND NEW.status IN ('REJECTED', 'CANCELLED') THEN
        FOR v_line IN SELECT order_item_id, quantity FROM nova.return_request_items
                 WHERE return_request_id = NEW.id ORDER BY order_item_id
        LOOP
            UPDATE nova.order_items SET return_claimed_quantity = return_claimed_quantity - v_line.quantity
             WHERE id = v_line.order_item_id;
        END LOOP;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER return_requests_after_insert AFTER INSERT ON nova.return_requests
    FOR EACH ROW EXECUTE FUNCTION nova.trg_return_requests_after_status();
CREATE TRIGGER return_requests_after_status AFTER UPDATE OF status ON nova.return_requests
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_return_requests_after_status();

CREATE FUNCTION nova.trg_return_request_items_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_status text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-CARE-002: return lines are never deleted (cancel the request instead)'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'return_request_items_immutable';
    END IF;
    IF TG_OP = 'INSERT' THEN
        SELECT status INTO v_status FROM nova.return_requests WHERE id = NEW.return_request_id;
        IF v_status <> 'REQUESTED' THEN
            RAISE EXCEPTION 'BR-CARE-002: lines can only be added while the request is REQUESTED'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'return_request_items_immutable';
        END IF;
        -- Row-locked atomic counter; CHECK order_items_return_claimed_ck rejects over-returns,
        -- including concurrent requests for the same line (BR-CARE-002).
        UPDATE nova.order_items SET return_claimed_quantity = return_claimed_quantity + NEW.quantity
         WHERE id = NEW.order_item_id;
        RETURN NEW;
    END IF;
    IF (NEW.return_request_id, NEW.order_id, NEW.order_item_id, NEW.quantity)
       IS DISTINCT FROM (OLD.return_request_id, OLD.order_id, OLD.order_item_id, OLD.quantity) THEN
        RAISE EXCEPTION 'BR-CARE-002: return line quantity/identity is immutable'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'return_request_items_immutable';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER return_request_items_guard BEFORE INSERT OR UPDATE OR DELETE ON nova.return_request_items
    FOR EACH ROW EXECUTE FUNCTION nova.trg_return_request_items_guard();

-- RETURN_RESTOCK movements must match an inspected, restockable return line.
CREATE FUNCTION nova.trg_inventory_movements_check_restock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    ri record;
BEGIN
    SELECT i.quantity, i.restock_decision, r.status, oi.variant_id INTO ri
      FROM nova.return_request_items i
      JOIN nova.return_requests r ON r.id = i.return_request_id
      JOIN nova.order_items oi ON oi.id = i.order_item_id
     WHERE i.id = NEW.return_request_item_id;
    IF ri.restock_decision <> 'RESTOCK' OR ri.status NOT IN ('RECEIVED', 'COMPLETED')
       OR ri.variant_id <> NEW.variant_id OR NEW.quantity_delta > ri.quantity THEN
        RAISE EXCEPTION 'BR-INV-007: restock must match a received return line marked RESTOCK (≤ % units of SKU %)', ri.quantity, ri.variant_id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'inventory_movements_restock_matches_return';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_movements_check_restock BEFORE INSERT ON nova.inventory_movements
    FOR EACH ROW WHEN (NEW.movement_type = 'RETURN_RESTOCK')
    EXECUTE FUNCTION nova.trg_inventory_movements_check_restock();
