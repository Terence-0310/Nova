-- =============================================================================
-- V009 — Domain G: Payments & refunds.
-- payments          = one row per payment ATTEMPT (an order may have several).
-- payment_events    = raw provider/webhook events, deduplicated by provider event id.
-- refunds           = money returned; Σ(non-failed refunds) ≤ amount paid (counter + CHECK).
-- orders.payment_status is DERIVED here and never written by the application.
-- No card numbers, CVV or OTP are ever stored.
-- =============================================================================

ALTER TABLE nova.orders ADD CONSTRAINT orders_id_payment_method_uk UNIQUE (id, payment_method);

CREATE SEQUENCE nova.payment_code_seq;
CREATE SEQUENCE nova.refund_code_seq;

CREATE TABLE nova.payments (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    payment_code       varchar(32)  NOT NULL DEFAULT nova.make_document_code('PAY', nextval('nova.payment_code_seq')),
    order_id           bigint       NOT NULL,
    method             varchar(24)  NOT NULL,
    amount             bigint       NOT NULL,
    status             varchar(16)  NOT NULL DEFAULT 'INITIATED',
    idempotency_key    uuid         NOT NULL,
    provider_reference varchar(100),
    refunded_amount    bigint       NOT NULL DEFAULT 0,
    failure_code       varchar(60),
    failure_message    varchar(500),
    initiated_at       timestamptz  NOT NULL DEFAULT now(),
    succeeded_at       timestamptz,
    failed_at          timestamptz,
    expires_at         timestamptz,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT payments_pk PRIMARY KEY (id),
    CONSTRAINT payments_code_uk UNIQUE (payment_code),
    -- composite FK: the attempt uses the payment method chosen on the order
    CONSTRAINT payments_order_method_fk FOREIGN KEY (order_id, method) REFERENCES nova.orders (id, payment_method),
    CONSTRAINT payments_idempotency_uk UNIQUE (idempotency_key),
    CONSTRAINT payments_provider_reference_uk UNIQUE (method, provider_reference),
    CONSTRAINT payments_id_order_uk UNIQUE (id, order_id),
    CONSTRAINT payments_method_ck CHECK (method IN ('COD', 'BANK_TRANSFER', 'SANDBOX_GATEWAY')),
    CONSTRAINT payments_amount_ck CHECK (amount > 0),
    CONSTRAINT payments_status_ck CHECK (status IN ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED')),
    CONSTRAINT payments_refunded_ck CHECK (refunded_amount >= 0 AND refunded_amount <= amount),
    CONSTRAINT payments_refund_only_succeeded_ck CHECK (status = 'SUCCEEDED' OR refunded_amount = 0),
    CONSTRAINT payments_succeeded_ck CHECK ((status = 'SUCCEEDED') = (succeeded_at IS NOT NULL)),
    CONSTRAINT payments_succeeded_reference_ck CHECK (status <> 'SUCCEEDED' OR method = 'COD' OR provider_reference IS NOT NULL)
);
-- At most one successful payment per order → money can never be recorded twice (BR-PAY-002).
CREATE UNIQUE INDEX payments_one_succeeded_per_order_uk ON nova.payments (order_id) WHERE status = 'SUCCEEDED';
-- At most one in-flight attempt per order.
CREATE UNIQUE INDEX payments_one_open_attempt_per_order_uk ON nova.payments (order_id) WHERE status IN ('INITIATED', 'PENDING');
CREATE INDEX payments_order_idx ON nova.payments (order_id);
CREATE INDEX payments_succeeded_at_idx ON nova.payments (succeeded_at) WHERE status = 'SUCCEEDED';
CREATE TRIGGER payments_set_updated_at BEFORE UPDATE ON nova.payments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.payments IS 'Payment attempts. INITIATED → PENDING → SUCCEEDED | FAILED | CANCELLED | EXPIRED. COD: PENDING until cash is collected. Never deleted (financial record).';
COMMENT ON COLUMN nova.payments.amount IS 'Amount to collect (VND) = orders.total_amount at the time of the attempt.';
COMMENT ON COLUMN nova.payments.idempotency_key IS 'Key sent to the provider / used by the backend so a retried "pay" request never creates a second attempt.';
COMMENT ON COLUMN nova.payments.provider_reference IS 'Transaction id from the bank/gateway; UNIQUE per method so one external transaction is recorded once (BR-PAY-001).';
COMMENT ON COLUMN nova.payments.refunded_amount IS 'Σ refunds not FAILED/CANCELLED (trigger-maintained). CHECK ≤ amount (BR-PAY-003).';

CREATE TABLE nova.payment_events (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    method             varchar(24)  NOT NULL,
    provider_event_id  varchar(100) NOT NULL,
    payment_id         bigint,
    event_type         varchar(60)  NOT NULL,
    payload            jsonb        NOT NULL,
    signature_valid    boolean      NOT NULL,
    processing_status  varchar(16)  NOT NULL DEFAULT 'RECEIVED',
    processing_error   varchar(500),
    received_at        timestamptz  NOT NULL DEFAULT now(),
    processed_at       timestamptz,
    CONSTRAINT payment_events_pk PRIMARY KEY (id),
    CONSTRAINT payment_events_payment_fk FOREIGN KEY (payment_id) REFERENCES nova.payments (id),
    CONSTRAINT payment_events_provider_event_uk UNIQUE (method, provider_event_id),
    CONSTRAINT payment_events_method_ck CHECK (method IN ('BANK_TRANSFER', 'SANDBOX_GATEWAY')),
    CONSTRAINT payment_events_processing_status_ck CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED')),
    CONSTRAINT payment_events_payload_object_ck CHECK (jsonb_typeof(payload) = 'object'),
    -- defence in depth: refuse obviously sensitive card data at top level of the payload
    CONSTRAINT payment_events_no_card_data_ck CHECK (NOT (payload ?| ARRAY['card_number', 'pan', 'cvv', 'cvc', 'otp', 'pin', 'password']))
);
CREATE INDEX payment_events_payment_idx ON nova.payment_events (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX payment_events_unprocessed_idx ON nova.payment_events (received_at) WHERE processing_status = 'RECEIVED';
COMMENT ON TABLE nova.payment_events IS 'Inbox of provider webhooks/IPN. INSERT ... ON CONFLICT (method, provider_event_id) DO NOTHING makes re-delivered webhooks harmless (BR-PAY-004). Kept 2 years then purged.';
COMMENT ON COLUMN nova.payment_events.payload IS 'Sanitised provider payload (no card/OTP data).';

CREATE TABLE nova.refunds (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    refund_code        varchar(32)  NOT NULL DEFAULT nova.make_document_code('RF', nextval('nova.refund_code_seq')),
    payment_id         bigint       NOT NULL,
    order_id           bigint       NOT NULL,
    return_request_id  bigint,
    amount             bigint       NOT NULL,
    status             varchar(16)  NOT NULL DEFAULT 'PENDING',
    reason             varchar(500) NOT NULL,
    idempotency_key    uuid         NOT NULL,
    provider_reference varchar(100),
    requested_by       bigint,
    requested_at       timestamptz  NOT NULL DEFAULT now(),
    processed_at       timestamptz,
    failure_message    varchar(500),
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT refunds_pk PRIMARY KEY (id),
    CONSTRAINT refunds_code_uk UNIQUE (refund_code),
    CONSTRAINT refunds_payment_order_fk FOREIGN KEY (payment_id, order_id) REFERENCES nova.payments (id, order_id),
    CONSTRAINT refunds_requested_by_fk FOREIGN KEY (requested_by) REFERENCES nova.users (id),
    CONSTRAINT refunds_idempotency_uk UNIQUE (idempotency_key),
    CONSTRAINT refunds_amount_ck CHECK (amount > 0),
    CONSTRAINT refunds_status_ck CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
    CONSTRAINT refunds_processed_ck CHECK ((status = 'PENDING') = (processed_at IS NULL))
);
CREATE INDEX refunds_payment_idx ON nova.refunds (payment_id);
CREATE INDEX refunds_order_idx ON nova.refunds (order_id);
CREATE UNIQUE INDEX refunds_provider_reference_uk ON nova.refunds (provider_reference) WHERE provider_reference IS NOT NULL;
CREATE INDEX refunds_requested_by_idx ON nova.refunds (requested_by) WHERE requested_by IS NOT NULL;
CREATE TRIGGER refunds_set_updated_at BEFORE UPDATE ON nova.refunds
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.refunds IS 'Money returned to the customer for a successful payment (cancellation after payment, return). PENDING → SUCCEEDED | FAILED | CANCELLED. Never deleted.';
COMMENT ON COLUMN nova.refunds.return_request_id IS 'The return that caused this refund, if any (FK added in V013).';

-- ---------------------------------------------------------------------------
-- Derived order.payment_status (single writer, SECURITY DEFINER).
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.refresh_order_payment_status(p_order_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_paid      bigint;
    v_refunded  bigint;
    v_open      boolean;
    v_failed    boolean;
    v_new       text;
BEGIN
    SELECT p.amount,
           coalesce((SELECT sum(r.amount) FROM nova.refunds r WHERE r.payment_id = p.id AND r.status = 'SUCCEEDED'), 0)
      INTO v_paid, v_refunded
      FROM nova.payments p WHERE p.order_id = p_order_id AND p.status = 'SUCCEEDED';
    SELECT bool_or(status IN ('INITIATED', 'PENDING')), bool_or(status = 'FAILED')
      INTO v_open, v_failed
      FROM nova.payments WHERE order_id = p_order_id;

    v_new := CASE
        WHEN v_paid IS NOT NULL AND v_refunded >= v_paid THEN 'REFUNDED'
        WHEN v_paid IS NOT NULL AND v_refunded > 0       THEN 'PARTIALLY_REFUNDED'
        WHEN v_paid IS NOT NULL                          THEN 'PAID'
        WHEN v_open                                      THEN 'PENDING'
        WHEN v_failed                                    THEN 'FAILED'
        ELSE 'UNPAID' END;

    UPDATE nova.orders
       SET payment_status = v_new, version = version + 1
     WHERE id = p_order_id AND payment_status IS DISTINCT FROM v_new;
END;
$$;
COMMENT ON FUNCTION nova.refresh_order_payment_status(bigint) IS 'Recomputes orders.payment_status from payments/refunds and bumps orders.version (stale JPA entities then fail optimistic locking).';

CREATE FUNCTION nova.trg_payments_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    o record;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT * INTO o FROM nova.orders WHERE id = NEW.order_id;
        IF o.status IN ('CANCELLED', 'COMPLETED') THEN
            RAISE EXCEPTION 'BR-PAY-005: cannot start a payment for a % order', o.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_order_payable';
        END IF;
        IF NEW.amount <> o.total_amount THEN
            RAISE EXCEPTION 'BR-PAY-005: payment amount % must equal order total %', NEW.amount, o.total_amount
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_amount_equals_order_total';
        END IF;
        IF NEW.status NOT IN ('INITIATED', 'PENDING') OR NEW.refunded_amount <> 0 THEN
            RAISE EXCEPTION 'BR-PAY-005: a payment attempt starts as INITIATED or PENDING'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_status_transition';
        END IF;
        RETURN NEW;
    END IF;

    IF (NEW.order_id, NEW.method, NEW.amount, NEW.idempotency_key, NEW.initiated_at)
       IS DISTINCT FROM (OLD.order_id, OLD.method, OLD.amount, OLD.idempotency_key, OLD.initiated_at)
       OR (OLD.provider_reference IS NOT NULL AND NEW.provider_reference IS DISTINCT FROM OLD.provider_reference) THEN
        RAISE EXCEPTION 'BR-PAY-005: payment % identity/amount fields are immutable', OLD.payment_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_immutable';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT ((OLD.status = 'INITIATED' AND NEW.status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED')) OR
                (OLD.status = 'PENDING'   AND NEW.status IN ('SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'))) THEN
            RAISE EXCEPTION 'BR-PAY-005: invalid payment transition % → % (%)', OLD.status, NEW.status, OLD.payment_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_status_transition';
        END IF;
        IF NEW.status = 'SUCCEEDED' THEN
            NEW.succeeded_at := coalesce(NEW.succeeded_at, now());
        ELSIF NEW.status IN ('FAILED', 'EXPIRED', 'CANCELLED') THEN
            NEW.failed_at := coalesce(NEW.failed_at, now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER payments_guard BEFORE INSERT OR UPDATE ON nova.payments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_payments_guard();
CREATE TRIGGER payments_no_delete BEFORE DELETE ON nova.payments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_payments_refresh_order()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM nova.refresh_order_payment_status(NEW.order_id);
    RETURN NULL;
END;
$$;
CREATE TRIGGER payments_refresh_order AFTER INSERT OR UPDATE OF status ON nova.payments
    FOR EACH ROW EXECUTE FUNCTION nova.trg_payments_refresh_order();

-- ---------------------------------------------------------------------------
-- Refunds ⇄ payments.refunded_amount (BR-PAY-003).
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova.trg_refunds_apply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_payment_status text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING' THEN
            RAISE EXCEPTION 'BR-PAY-003: a refund starts as PENDING'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
        END IF;
        -- Locks the payment row; concurrent refunds are serialised and the CHECK
        -- payments_refunded_ck rejects any refund that would exceed the paid amount.
        UPDATE nova.payments SET refunded_amount = refunded_amount + NEW.amount
         WHERE id = NEW.payment_id
        RETURNING status INTO v_payment_status;
        IF v_payment_status <> 'SUCCEEDED' THEN
            RAISE EXCEPTION 'BR-PAY-003: only a SUCCEEDED payment can be refunded'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_payment_succeeded';
        END IF;
        NEW.requested_by := coalesce(NEW.requested_by, nova.current_actor_id());
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-PAY-003: refunds are never deleted'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
    END IF;

    IF (NEW.payment_id, NEW.order_id, NEW.amount, NEW.idempotency_key, NEW.requested_at, NEW.return_request_id)
       IS DISTINCT FROM (OLD.payment_id, OLD.order_id, OLD.amount, OLD.idempotency_key, OLD.requested_at, OLD.return_request_id) THEN
        RAISE EXCEPTION 'BR-PAY-003: refund % amount/identity fields are immutable', OLD.refund_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('SUCCEEDED', 'FAILED', 'CANCELLED') THEN
            RAISE EXCEPTION 'BR-PAY-003: invalid refund transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'refunds_status_transition';
        END IF;
        NEW.processed_at := coalesce(NEW.processed_at, now());
        IF NEW.status IN ('FAILED', 'CANCELLED') THEN
            UPDATE nova.payments SET refunded_amount = refunded_amount - OLD.amount WHERE id = OLD.payment_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER refunds_apply BEFORE INSERT OR UPDATE OR DELETE ON nova.refunds
    FOR EACH ROW EXECUTE FUNCTION nova.trg_refunds_apply();

CREATE TRIGGER refunds_refresh_order AFTER INSERT OR UPDATE OF status ON nova.refunds
    FOR EACH ROW EXECUTE FUNCTION nova.trg_payments_refresh_order();
