-- =============================================================================
-- V023 — Payment allocations (EXPAND).
-- A payment belongs to the parent order; payment_allocations split it per seller order.
--   Σ allocations = payment amount (checked at commit)
--   allocation amount = seller order total
--   allocation COLLECTED only with proof: online payment SUCCEEDED, or COD cash
--   collected at delivery of THAT seller order (never just because COD was chosen)
-- Refunds now target one allocation; Σ refunds of an allocation ≤ its collected amount.
-- =============================================================================

CREATE TABLE nova.payment_allocations (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    payment_id      bigint      NOT NULL,
    order_id        bigint      NOT NULL,
    seller_order_id bigint      NOT NULL,
    store_id        bigint      NOT NULL,
    amount          bigint      NOT NULL,
    status          varchar(12) NOT NULL DEFAULT 'PENDING',
    collected_at    timestamptz,
    refunded_amount bigint      NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT payment_allocations_pk PRIMARY KEY (id),
    -- allocation, payment and seller order must all belong to the same parent order
    CONSTRAINT payment_allocations_payment_fk FOREIGN KEY (payment_id, order_id) REFERENCES nova.payments (id, order_id),
    CONSTRAINT payment_allocations_seller_order_fk FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders (id, order_id),
    CONSTRAINT payment_allocations_seller_order_store_fk FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id),
    CONSTRAINT payment_allocations_payment_seller_order_uk UNIQUE (payment_id, seller_order_id),
    CONSTRAINT payment_allocations_id_seller_order_uk UNIQUE (id, seller_order_id),
    CONSTRAINT payment_allocations_amount_ck CHECK (amount > 0),
    CONSTRAINT payment_allocations_status_ck CHECK (status IN ('PENDING', 'COLLECTED', 'VOIDED')),
    CONSTRAINT payment_allocations_collected_ck CHECK ((status = 'COLLECTED') = (collected_at IS NOT NULL)),
    CONSTRAINT payment_allocations_refunded_ck CHECK (refunded_amount >= 0 AND refunded_amount <= amount),
    CONSTRAINT payment_allocations_refund_only_collected_ck CHECK (status = 'COLLECTED' OR refunded_amount = 0)
);
CREATE INDEX payment_allocations_seller_order_idx ON nova.payment_allocations (seller_order_id, order_id);
CREATE INDEX payment_allocations_seller_order_store_idx ON nova.payment_allocations (seller_order_id, store_id);
CREATE INDEX payment_allocations_store_collected_idx ON nova.payment_allocations (store_id, collected_at) WHERE status = 'COLLECTED';
CREATE TRIGGER payment_allocations_set_updated_at BEFORE UPDATE ON nova.payment_allocations
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.payment_allocations IS 'Share of a parent payment owed to one seller order. PENDING → COLLECTED (online payment succeeded, or COD collected at delivery of that seller order) | VOIDED (seller order cancelled before collection). Never deleted.';
COMMENT ON COLUMN nova.payment_allocations.amount IS 'Seller order total (merchandise - store discount + store shipping fee), VND.';
COMMENT ON COLUMN nova.payment_allocations.refunded_amount IS 'Σ refunds not FAILED/CANCELLED against this allocation (trigger counter, CHECK ≤ amount).';

ALTER TABLE nova.refunds
    ADD COLUMN payment_allocation_id bigint,
    ADD COLUMN seller_order_id bigint,
    ADD COLUMN merchandise_amount bigint;
ALTER TABLE nova.refunds ADD CONSTRAINT refunds_allocation_fk
    FOREIGN KEY (payment_allocation_id, seller_order_id) REFERENCES nova.payment_allocations (id, seller_order_id);
ALTER TABLE nova.refunds ADD CONSTRAINT refunds_merchandise_amount_ck
    CHECK (merchandise_amount IS NULL OR (merchandise_amount >= 0 AND merchandise_amount <= amount));
CREATE INDEX refunds_allocation_idx ON nova.refunds (payment_allocation_id, seller_order_id) WHERE payment_allocation_id IS NOT NULL;
CREATE INDEX refunds_seller_order_idx ON nova.refunds (seller_order_id) WHERE seller_order_id IS NOT NULL;
COMMENT ON COLUMN nova.refunds.payment_allocation_id IS 'v3: allocation (seller order share) being refunded. Required for v3 refunds.';
COMMENT ON COLUMN nova.refunds.merchandise_amount IS 'Part of the refund that is merchandise (commissionable base); the rest is shipping fee. Drives commission reversal.';
COMMENT ON COLUMN nova.refunds.idempotency_key IS 'Operation key of the refund (unique): replaying the same refund request never refunds twice.';
