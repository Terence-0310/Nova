-- =============================================================================
-- V024 — Commission, seller financial ledger, settlement and (simulated) payout.
-- This is NOT a wallet: the ledger records what Nova owes each store.
--   sign convention: signed_amount > 0 increases Nova's payable to the store,
--                    signed_amount < 0 decreases it.
--   store payable balance = Σ signed_amount (by store)
--   outstanding payable   = Σ signed_amount of entries not in a PAID settlement
-- Money: bigint VND. Commission rate: integer basis points (100 bps = 1%).
-- =============================================================================

CREATE EXTENSION btree_gist WITH SCHEMA nova;   -- trusted extension: needed for non-overlap EXCLUDE constraints

CREATE TABLE nova.commission_rules (
    id             bigint GENERATED ALWAYS AS IDENTITY,
    rule_code      varchar(40) NOT NULL,
    scope          varchar(16) NOT NULL,
    store_id       bigint,
    rate_bps       integer     NOT NULL,
    effective_from timestamptz NOT NULL,
    effective_to   timestamptz,
    status         varchar(12) NOT NULL DEFAULT 'DRAFT',
    note           varchar(300),
    created_by     bigint,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT commission_rules_pk PRIMARY KEY (id),
    CONSTRAINT commission_rules_code_uk UNIQUE (rule_code),
    CONSTRAINT commission_rules_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT commission_rules_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT commission_rules_scope_ck CHECK ((scope = 'PLATFORM_DEFAULT' AND store_id IS NULL) OR (scope = 'STORE' AND store_id IS NOT NULL)),
    CONSTRAINT commission_rules_rate_ck CHECK (rate_bps BETWEEN 0 AND 10000),
    CONSTRAINT commission_rules_period_ck CHECK (effective_to IS NULL OR effective_to > effective_from),
    CONSTRAINT commission_rules_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'RETIRED')),
    -- two ACTIVE rules of the same scope/store may never overlap in time
    CONSTRAINT commission_rules_no_overlap_ck EXCLUDE USING gist (
        scope WITH =, (coalesce(store_id, 0)) WITH =, tstzrange(effective_from, effective_to, '[)') WITH &&)
        WHERE (status = 'ACTIVE')
);
CREATE INDEX commission_rules_store_idx ON nova.commission_rules (store_id) WHERE store_id IS NOT NULL;
CREATE INDEX commission_rules_created_by_idx ON nova.commission_rules (created_by) WHERE created_by IS NOT NULL;
CREATE TRIGGER commission_rules_set_updated_at BEFORE UPDATE ON nova.commission_rules
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.commission_rules IS 'Commission policy (configuration, not code). P0 scopes: PLATFORM_DEFAULT, STORE (a store-specific rule wins). ACTIVE rules never overlap in time per scope (EXCLUDE). Rules are retired, not deleted; past orders keep their snapshot.';
COMMENT ON COLUMN nova.commission_rules.rate_bps IS 'Rate in basis points: 600 = 6%. Range 0–10000.';

CREATE TABLE nova.commission_records (
    id                bigint GENERATED ALWAYS AS IDENTITY,
    seller_order_id   bigint      NOT NULL,
    store_id          bigint      NOT NULL,
    rule_id           bigint      NOT NULL,
    rate_bps_snapshot integer     NOT NULL,
    base_amount       bigint      NOT NULL,
    fee_amount        bigint      NOT NULL,
    reversed_amount   bigint      NOT NULL DEFAULT 0,
    status            varchar(12) NOT NULL DEFAULT 'PENDING',
    recognized_at     timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT commission_records_pk PRIMARY KEY (id),
    CONSTRAINT commission_records_seller_order_fk FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id),
    CONSTRAINT commission_records_rule_fk FOREIGN KEY (rule_id) REFERENCES nova.commission_rules (id),
    CONSTRAINT commission_records_seller_order_uk UNIQUE (seller_order_id),
    CONSTRAINT commission_records_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT commission_records_rate_ck CHECK (rate_bps_snapshot BETWEEN 0 AND 10000),
    CONSTRAINT commission_records_base_ck CHECK (base_amount >= 0),
    -- fee = floor(base × rate / 10000): exact integer arithmetic, rounded down (seller-favourable)
    CONSTRAINT commission_records_fee_formula_ck CHECK (fee_amount = (base_amount * rate_bps_snapshot) / 10000),
    CONSTRAINT commission_records_reversed_ck CHECK (reversed_amount BETWEEN 0 AND fee_amount),
    CONSTRAINT commission_records_status_ck CHECK (status IN ('PENDING', 'RECOGNIZED', 'CANCELLED')),
    CONSTRAINT commission_records_recognized_ck CHECK ((status = 'RECOGNIZED') = (recognized_at IS NOT NULL))
);
CREATE INDEX commission_records_rule_idx ON nova.commission_records (rule_id);
CREATE INDEX commission_records_seller_order_store_idx ON nova.commission_records (seller_order_id, store_id);
COMMENT ON TABLE nova.commission_records IS 'Commission snapshot of one seller order: rule, rate and base frozen at checkout. PENDING → RECOGNIZED (posted to the ledger on delivery+collection) | CANCELLED (seller order cancelled before recognition). Later rule changes never touch it; refunds reverse it through ledger entries (reversed_amount).';
COMMENT ON COLUMN nova.commission_records.base_amount IS 'Commissionable base = merchandise subtotal - store-funded discount. Shipping fee is NOT included.';

CREATE TABLE nova.seller_ledger_entries (
    id                   bigint GENERATED ALWAYS AS IDENTITY,
    store_id             bigint       NOT NULL,
    seller_order_id      bigint,
    entry_type           varchar(24)  NOT NULL,
    signed_amount        bigint       NOT NULL,
    event_key            varchar(120) NOT NULL,
    commission_record_id bigint,
    refund_id            bigint,
    description          varchar(300) NOT NULL,
    occurred_at          timestamptz  NOT NULL DEFAULT now(),
    available_at         timestamptz  NOT NULL,
    created_by           bigint,
    created_at           timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT seller_ledger_entries_pk PRIMARY KEY (id),
    CONSTRAINT seller_ledger_entries_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT seller_ledger_entries_seller_order_fk FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id),
    CONSTRAINT seller_ledger_entries_commission_fk FOREIGN KEY (commission_record_id, store_id) REFERENCES nova.commission_records (id, store_id),
    CONSTRAINT seller_ledger_entries_refund_fk FOREIGN KEY (refund_id) REFERENCES nova.refunds (id),
    CONSTRAINT seller_ledger_entries_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT seller_ledger_entries_event_key_uk UNIQUE (event_key),
    CONSTRAINT seller_ledger_entries_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT seller_ledger_entries_type_ck CHECK (entry_type IN
        ('SALE_CREDIT', 'COMMISSION_DEBIT', 'REFUND_DEBIT', 'COMMISSION_REVERSAL', 'ADJUSTMENT')),
    CONSTRAINT seller_ledger_entries_sign_ck CHECK (
        (entry_type IN ('SALE_CREDIT', 'COMMISSION_REVERSAL') AND signed_amount > 0) OR
        (entry_type IN ('COMMISSION_DEBIT', 'REFUND_DEBIT') AND signed_amount < 0) OR
        (entry_type = 'ADJUSTMENT' AND signed_amount <> 0)),
    CONSTRAINT seller_ledger_entries_reference_ck CHECK (
        (entry_type = 'SALE_CREDIT' AND seller_order_id IS NOT NULL) OR
        (entry_type IN ('COMMISSION_DEBIT') AND commission_record_id IS NOT NULL) OR
        (entry_type IN ('REFUND_DEBIT', 'COMMISSION_REVERSAL') AND refund_id IS NOT NULL) OR
        (entry_type = 'ADJUSTMENT' AND created_by IS NOT NULL)),
    CONSTRAINT seller_ledger_entries_available_ck CHECK (available_at >= occurred_at)
);
CREATE INDEX seller_ledger_entries_store_idx ON nova.seller_ledger_entries (store_id, available_at);
CREATE INDEX seller_ledger_entries_seller_order_idx ON nova.seller_ledger_entries (seller_order_id, store_id) WHERE seller_order_id IS NOT NULL;
CREATE INDEX seller_ledger_entries_commission_idx ON nova.seller_ledger_entries (commission_record_id, store_id) WHERE commission_record_id IS NOT NULL;
CREATE INDEX seller_ledger_entries_refund_idx ON nova.seller_ledger_entries (refund_id) WHERE refund_id IS NOT NULL;
CREATE INDEX seller_ledger_entries_created_by_idx ON nova.seller_ledger_entries (created_by) WHERE created_by IS NOT NULL;
CREATE TRIGGER seller_ledger_entries_append_only BEFORE UPDATE OR DELETE ON nova.seller_ledger_entries
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
CREATE TRIGGER seller_ledger_entries_no_truncate BEFORE TRUNCATE ON nova.seller_ledger_entries
    FOR EACH STATEMENT EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.seller_ledger_entries IS 'Append-only payable ledger between Nova and each store (NOT a wallet). event_key makes every posting idempotent; mistakes are corrected with new ADJUSTMENT/reversal entries, never edits. Balance = Σ signed_amount.';
COMMENT ON COLUMN nova.seller_ledger_entries.signed_amount IS '> 0 increases what Nova owes the store (sale, commission reversal); < 0 decreases it (commission, refund).';
COMMENT ON COLUMN nova.seller_ledger_entries.event_key IS 'Business event identity, e.g. SO:<id>:SALE, SO:<id>:COMMISSION, RF:<id>:DEBIT, RF:<id>:COMMISSION. UNIQUE → never posted twice.';
COMMENT ON COLUMN nova.seller_ledger_entries.available_at IS 'When the entry may enter a settlement (occurred_at + store payout_hold_days).';

CREATE SEQUENCE nova.settlement_code_seq;
CREATE SEQUENCE nova.payout_code_seq;

CREATE TABLE nova.settlements (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    settlement_code varchar(32) NOT NULL DEFAULT nova.make_document_code('STL', nextval('nova.settlement_code_seq')),
    store_id        bigint      NOT NULL,
    period_start    date        NOT NULL,
    period_end      date        NOT NULL,
    status          varchar(12) NOT NULL DEFAULT 'DRAFT',
    total_amount    bigint      NOT NULL DEFAULT 0,
    approved_amount bigint,
    paid_amount     bigint      NOT NULL DEFAULT 0,
    approved_by     bigint,
    approved_at     timestamptz,
    paid_at         timestamptz,
    created_by      bigint,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    version         bigint      NOT NULL DEFAULT 0,
    CONSTRAINT settlements_pk PRIMARY KEY (id),
    CONSTRAINT settlements_code_uk UNIQUE (settlement_code),
    CONSTRAINT settlements_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT settlements_approved_by_fk FOREIGN KEY (approved_by) REFERENCES nova.users (id),
    CONSTRAINT settlements_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT settlements_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT settlements_period_ck CHECK (period_end >= period_start),
    CONSTRAINT settlements_status_ck CHECK (status IN ('DRAFT', 'APPROVED', 'PAID', 'CANCELLED')),
    -- a settlement can only be approved for a positive amount: negative balances are carried,
    -- never collected from the seller automatically
    CONSTRAINT settlements_approved_ck CHECK (status NOT IN ('APPROVED', 'PAID') OR
        (approved_amount IS NOT NULL AND approved_amount > 0 AND approved_amount = total_amount AND approved_at IS NOT NULL)),
    CONSTRAINT settlements_paid_ck CHECK (paid_amount >= 0 AND paid_amount <= coalesce(approved_amount, 0)),
    CONSTRAINT settlements_paid_status_ck CHECK ((status = 'PAID') = (paid_at IS NOT NULL)),
    CONSTRAINT settlements_no_overlap_ck EXCLUDE USING gist (
        store_id WITH =, daterange(period_start, period_end, '[]') WITH &&) WHERE (status <> 'CANCELLED')
);
CREATE INDEX settlements_approved_by_idx ON nova.settlements (approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX settlements_created_by_idx ON nova.settlements (created_by) WHERE created_by IS NOT NULL;
CREATE TRIGGER settlements_set_updated_at BEFORE UPDATE ON nova.settlements
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.settlements IS 'Reconciliation period of ONE store: groups eligible ledger entries. DRAFT → APPROVED (amount > 0 frozen) → PAID; DRAFT → CANCELLED. Periods of a store never overlap. Never deleted.';
COMMENT ON COLUMN nova.settlements.total_amount IS 'Σ settlement_items.amount (trigger-maintained while DRAFT).';
COMMENT ON COLUMN nova.settlements.paid_amount IS 'Σ payouts not FAILED/CANCELLED (trigger counter, CHECK ≤ approved_amount).';

CREATE TABLE nova.settlement_items (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    settlement_id   bigint NOT NULL,
    store_id        bigint NOT NULL,
    ledger_entry_id bigint NOT NULL,
    amount          bigint NOT NULL,
    CONSTRAINT settlement_items_pk PRIMARY KEY (id),
    -- settlement and ledger entry must belong to the same store
    CONSTRAINT settlement_items_settlement_fk FOREIGN KEY (settlement_id, store_id) REFERENCES nova.settlements (id, store_id),
    CONSTRAINT settlement_items_ledger_entry_fk FOREIGN KEY (ledger_entry_id, store_id) REFERENCES nova.seller_ledger_entries (id, store_id),
    -- a ledger entry is settled at most once
    CONSTRAINT settlement_items_ledger_entry_uk UNIQUE (ledger_entry_id),
    CONSTRAINT settlement_items_amount_ck CHECK (amount <> 0)
);
CREATE INDEX settlement_items_settlement_idx ON nova.settlement_items (settlement_id, store_id);
CREATE INDEX settlement_items_ledger_store_idx ON nova.settlement_items (ledger_entry_id, store_id);
COMMENT ON TABLE nova.settlement_items IS 'Ledger entries included in a settlement (amount snapshot = entry signed_amount). One entry can belong to only one settlement; items can be removed only while the settlement is DRAFT.';

CREATE TABLE nova.payouts (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    payout_code     varchar(32)  NOT NULL DEFAULT nova.make_document_code('PO', nextval('nova.payout_code_seq')),
    settlement_id   bigint       NOT NULL,
    store_id        bigint       NOT NULL,
    amount          bigint       NOT NULL,
    status          varchar(12)  NOT NULL DEFAULT 'PENDING',
    idempotency_key uuid         NOT NULL,
    external_ref    varchar(100),
    requested_by    bigint,
    requested_at    timestamptz  NOT NULL DEFAULT now(),
    processed_at    timestamptz,
    failure_message varchar(300),
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT payouts_pk PRIMARY KEY (id),
    CONSTRAINT payouts_code_uk UNIQUE (payout_code),
    CONSTRAINT payouts_settlement_fk FOREIGN KEY (settlement_id, store_id) REFERENCES nova.settlements (id, store_id),
    CONSTRAINT payouts_requested_by_fk FOREIGN KEY (requested_by) REFERENCES nova.users (id),
    CONSTRAINT payouts_idempotency_uk UNIQUE (idempotency_key),
    CONSTRAINT payouts_external_ref_uk UNIQUE (external_ref),
    CONSTRAINT payouts_amount_ck CHECK (amount > 0),
    CONSTRAINT payouts_status_ck CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
    CONSTRAINT payouts_processed_ck CHECK ((status = 'PENDING') = (processed_at IS NULL)),
    CONSTRAINT payouts_succeeded_ref_ck CHECK (status <> 'SUCCEEDED' OR external_ref IS NOT NULL)
);
CREATE INDEX payouts_settlement_idx ON nova.payouts (settlement_id, store_id);
CREATE INDEX payouts_requested_by_idx ON nova.payouts (requested_by) WHERE requested_by IS NOT NULL;
CREATE TRIGGER payouts_set_updated_at BEFORE UPDATE ON nova.payouts
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.payouts IS 'SIMULATED transfer of an approved settlement to the store (no real bank integration, no bank details stored). Σ non-failed payouts ≤ approved amount; idempotency key + external_ref prevent duplicates. Never deleted.';
COMMENT ON COLUMN nova.payouts.external_ref IS 'Simulated transfer reference (SIM-...). Unique → the same transfer cannot be recorded twice.';
