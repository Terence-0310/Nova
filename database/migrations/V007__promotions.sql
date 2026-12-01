-- =============================================================================
-- V007 — Domain I: Promotions (vouchers).
-- Voucher usage is recorded by order_discounts (V008). used_count is an atomic
-- counter maintained by trigger and protected by CHECK, so concurrent checkouts
-- can never exceed usage_limit_total.
-- =============================================================================

CREATE TABLE nova.vouchers (
    id                   bigint GENERATED ALWAYS AS IDENTITY,
    code                 varchar(32)  NOT NULL,
    name                 varchar(160) NOT NULL,
    description          text,
    target               varchar(16)  NOT NULL DEFAULT 'MERCHANDISE',
    discount_type        varchar(16)  NOT NULL,
    discount_value       bigint       NOT NULL,
    max_discount_amount  bigint,
    min_order_amount     bigint       NOT NULL DEFAULT 0,
    starts_at            timestamptz  NOT NULL,
    ends_at              timestamptz  NOT NULL,
    usage_limit_total    integer,
    usage_limit_per_user integer      NOT NULL DEFAULT 1,
    used_count           integer      NOT NULL DEFAULT 0,
    status               varchar(16)  NOT NULL DEFAULT 'DRAFT',
    created_by           bigint,
    created_at           timestamptz  NOT NULL DEFAULT now(),
    updated_at           timestamptz  NOT NULL DEFAULT now(),
    version              bigint       NOT NULL DEFAULT 0,
    CONSTRAINT vouchers_pk PRIMARY KEY (id),
    CONSTRAINT vouchers_code_uk UNIQUE (code),
    CONSTRAINT vouchers_created_by_fk FOREIGN KEY (created_by) REFERENCES nova.users (id),
    CONSTRAINT vouchers_code_format_ck CHECK (code ~ '^[A-Z0-9]{4,32}$'),
    CONSTRAINT vouchers_target_ck CHECK (target IN ('MERCHANDISE', 'SHIPPING')),
    CONSTRAINT vouchers_discount_type_ck CHECK (discount_type IN ('FIXED_AMOUNT', 'PERCENTAGE')),
    CONSTRAINT vouchers_discount_value_ck CHECK (
        (discount_type = 'FIXED_AMOUNT' AND discount_value > 0) OR
        (discount_type = 'PERCENTAGE' AND discount_value BETWEEN 1 AND 100)),
    -- a percentage voucher must have a cap, otherwise a big order gets an unbounded discount
    CONSTRAINT vouchers_percentage_cap_ck CHECK (discount_type <> 'PERCENTAGE' OR max_discount_amount IS NOT NULL),
    CONSTRAINT vouchers_max_discount_ck CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
    CONSTRAINT vouchers_min_order_ck CHECK (min_order_amount >= 0),
    CONSTRAINT vouchers_period_ck CHECK (ends_at > starts_at),
    CONSTRAINT vouchers_usage_limit_total_ck CHECK (usage_limit_total IS NULL OR usage_limit_total > 0),
    CONSTRAINT vouchers_usage_limit_per_user_ck CHECK (usage_limit_per_user > 0),
    CONSTRAINT vouchers_used_count_ck CHECK (used_count >= 0 AND (usage_limit_total IS NULL OR used_count <= usage_limit_total)),
    CONSTRAINT vouchers_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED'))
);
CREATE INDEX vouchers_active_period_idx ON nova.vouchers (ends_at) WHERE status = 'ACTIVE';
CREATE TRIGGER vouchers_set_updated_at BEFORE UPDATE ON nova.vouchers
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.vouchers IS 'Discount codes. DRAFT → ACTIVE ↔ PAUSED → ENDED. Never deleted once used (orders reference them).';
COMMENT ON COLUMN nova.vouchers.code IS 'Code typed by the customer, upper-case A–Z/0–9, e.g. NOVASV50.';
COMMENT ON COLUMN nova.vouchers.target IS 'MERCHANDISE = discount on goods subtotal; SHIPPING = discount on shipping fee.';
COMMENT ON COLUMN nova.vouchers.discount_value IS 'FIXED_AMOUNT: VND. PERCENTAGE: whole percent 1–100.';
COMMENT ON COLUMN nova.vouchers.max_discount_amount IS 'Cap in VND (required for PERCENTAGE).';
COMMENT ON COLUMN nova.vouchers.min_order_amount IS 'Minimum merchandise subtotal (VND) to apply the voucher.';
COMMENT ON COLUMN nova.vouchers.used_count IS 'Active redemptions (maintained by trigger on order_discounts; released when the order is cancelled).';
COMMENT ON COLUMN nova.vouchers.usage_limit_total IS 'Total redemptions allowed (NULL = unlimited).';

-- Maximum discount a voucher may give on a given base amount (used by invariant trigger).
CREATE FUNCTION nova.voucher_max_discount(p_discount_type text, p_discount_value bigint,
                                          p_max_discount bigint, p_base_amount bigint)
RETURNS bigint
LANGUAGE sql IMMUTABLE
AS $$
    SELECT least(
        p_base_amount,
        CASE p_discount_type
            WHEN 'FIXED_AMOUNT' THEN p_discount_value
            -- percent of base, rounded DOWN to whole đồng, then capped
            ELSE least((p_base_amount * p_discount_value) / 100, coalesce(p_max_discount, p_base_amount))
        END)
$$;
COMMENT ON FUNCTION nova.voucher_max_discount(text, bigint, bigint, bigint) IS 'Largest allowed discount (VND) for a voucher on a base amount: never above the base, the fixed value or the percentage cap. Percent results are floored.';
