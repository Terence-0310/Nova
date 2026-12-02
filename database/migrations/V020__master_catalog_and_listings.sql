-- =============================================================================
-- V020 — Master catalog vs seller listings (EXPAND).
--   products / product_variants      = Nova standard catalog (no shop price/stock)
--   product_listings                 = a store offers a product (moderated)
--   listing_variants                 = the store's real SKU: seller_sku, price_vnd, status
-- Composite FKs make a listing variant belong to the SAME product as its listing
-- and to the SAME store (BR-02). Legacy single-vendor price/cost columns on
-- product_variants are DEPRECATED (kept, nullable) — see schema-diff-v2-v3.md.
-- =============================================================================

-- product_variants becomes a master variant: shop price/cost move to listing_variants.
ALTER TABLE nova.product_variants ALTER COLUMN price DROP NOT NULL;
ALTER TABLE nova.product_variants ALTER COLUMN cost_price DROP NOT NULL;
COMMENT ON COLUMN nova.product_variants.sku IS 'Nova master variant code (catalog standard). NOT a seller SKU — seller SKUs live in listing_variants.seller_sku.';
COMMENT ON COLUMN nova.product_variants.price IS 'DEPRECATED v3.0: legacy single-vendor price. Transaction prices come from listing_variants.price_vnd. Kept for v2 history; contract planned after Phase 02.';
COMMENT ON COLUMN nova.product_variants.compare_at_price IS 'DEPRECATED v3.0: see listing_variants.compare_at_price_vnd.';
COMMENT ON COLUMN nova.product_variants.cost_price IS 'DEPRECATED v3.0: seller cost lives in listing_variants.cost_price_vnd (private to the store).';
COMMENT ON TABLE nova.product_variants IS 'Master (standard) variant of a Nova catalog product, e.g. "Logitech M331 – Black". Shared by every store selling it; Nova Fit verdicts and Nova Picks combos point here. Never hard-deleted.';
COMMENT ON TABLE nova.products IS 'Master catalog product curated by Nova (name, brand, category, description, specs). Holds NO shop price and NO stock. Never hard-deleted once listed/sold.';
COMMENT ON COLUMN nova.products.warranty_policy_id IS 'Default/manufacturer warranty for the product. A listing may override it with its own store policy.';

-- Warranty policies may now belong to a store (NULL = Nova/manufacturer template).
ALTER TABLE nova.warranty_policies ADD COLUMN store_id bigint;
ALTER TABLE nova.warranty_policies ADD CONSTRAINT warranty_policies_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id);
ALTER TABLE nova.warranty_policies ADD CONSTRAINT warranty_policies_id_store_uk UNIQUE (id, store_id);
CREATE INDEX warranty_policies_store_idx ON nova.warranty_policies (store_id) WHERE store_id IS NOT NULL;
COMMENT ON COLUMN nova.warranty_policies.store_id IS 'Store that published this policy; NULL = Nova standard or manufacturer policy usable by any store.';

CREATE SEQUENCE nova.listing_code_seq;

CREATE TABLE nova.product_listings (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    listing_code       varchar(24)  NOT NULL DEFAULT 'LST-' || lpad(nextval('nova.listing_code_seq')::text, 7, '0'),
    store_id           bigint       NOT NULL,
    product_id         bigint       NOT NULL,
    title_override     varchar(200),
    store_description  text,
    warranty_policy_id bigint,
    handling_days      smallint     NOT NULL DEFAULT 1,
    moderation_status  varchar(16)  NOT NULL DEFAULT 'DRAFT',
    listing_status     varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    moderation_note    varchar(500),
    submitted_at       timestamptz,
    approved_at        timestamptz,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT product_listings_pk PRIMARY KEY (id),
    CONSTRAINT product_listings_code_uk UNIQUE (listing_code),
    CONSTRAINT product_listings_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT product_listings_product_fk FOREIGN KEY (product_id) REFERENCES nova.products (id),
    CONSTRAINT product_listings_warranty_policy_fk FOREIGN KEY (warranty_policy_id) REFERENCES nova.warranty_policies (id),
    CONSTRAINT product_listings_store_product_uk UNIQUE (store_id, product_id),
    CONSTRAINT product_listings_id_store_product_uk UNIQUE (id, store_id, product_id),
    CONSTRAINT product_listings_moderation_status_ck CHECK (moderation_status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED')),
    CONSTRAINT product_listings_listing_status_ck CHECK (listing_status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'DISCONTINUED')),
    CONSTRAINT product_listings_handling_days_ck CHECK (handling_days BETWEEN 0 AND 14),
    CONSTRAINT product_listings_approved_ck CHECK (moderation_status <> 'APPROVED' OR approved_at IS NOT NULL)
);
CREATE INDEX product_listings_product_idx ON nova.product_listings (product_id) WHERE moderation_status = 'APPROVED' AND listing_status = 'ACTIVE';
CREATE INDEX product_listings_product_all_idx ON nova.product_listings (product_id);
CREATE INDEX product_listings_review_queue_idx ON nova.product_listings (submitted_at) WHERE moderation_status = 'PENDING_REVIEW';
CREATE INDEX product_listings_warranty_policy_idx ON nova.product_listings (warranty_policy_id) WHERE warranty_policy_id IS NOT NULL;
CREATE TRIGGER product_listings_set_updated_at BEFORE UPDATE ON nova.product_listings
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.product_listings IS 'A store offering a master product (MVP: one listing per store+product). Publicly visible only when moderation_status = APPROVED, listing_status = ACTIVE, store ACTIVE and product ACTIVE (view v_public_listing_variants). Never deleted (DISCONTINUED instead).';
COMMENT ON COLUMN nova.product_listings.moderation_status IS 'Nova review: DRAFT → PENDING_REVIEW → APPROVED | REJECTED (REJECTED → PENDING_REVIEW on resubmission).';
COMMENT ON COLUMN nova.product_listings.listing_status IS 'Selling status: ACTIVE ↔ INACTIVE (seller), DISCONTINUED (seller, final), SUSPENDED (platform; REINSTATE → ACTIVE).';
COMMENT ON COLUMN nova.product_listings.moderation_note IS 'Reason given with the latest REJECT/SUSPEND decision (copied to product_moderations).';
COMMENT ON COLUMN nova.product_listings.handling_days IS 'Store preparation time before hand-over to the carrier (shown to customers).';

CREATE TABLE nova.listing_variants (
    id                   bigint GENERATED ALWAYS AS IDENTITY,
    store_id             bigint       NOT NULL,
    listing_id           bigint       NOT NULL,
    product_id           bigint       NOT NULL,
    product_variant_id   bigint       NOT NULL,
    seller_sku           varchar(64)  NOT NULL,
    price_vnd            bigint       NOT NULL,
    compare_at_price_vnd bigint,
    cost_price_vnd       bigint,
    status               varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at           timestamptz  NOT NULL DEFAULT now(),
    updated_at           timestamptz  NOT NULL DEFAULT now(),
    version              bigint       NOT NULL DEFAULT 0,
    CONSTRAINT listing_variants_pk PRIMARY KEY (id),
    -- same store AND same product as the listing
    CONSTRAINT listing_variants_listing_fk FOREIGN KEY (listing_id, store_id, product_id)
        REFERENCES nova.product_listings (id, store_id, product_id),
    -- the master variant must belong to that product
    CONSTRAINT listing_variants_product_variant_fk FOREIGN KEY (product_variant_id, product_id)
        REFERENCES nova.product_variants (id, product_id),
    CONSTRAINT listing_variants_store_sku_uk UNIQUE (store_id, seller_sku),
    CONSTRAINT listing_variants_listing_variant_uk UNIQUE (listing_id, product_variant_id),
    CONSTRAINT listing_variants_id_store_uk UNIQUE (id, store_id),
    CONSTRAINT listing_variants_seller_sku_ck CHECK (seller_sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
    CONSTRAINT listing_variants_price_ck CHECK (price_vnd > 0 AND price_vnd <= 1000000000),
    CONSTRAINT listing_variants_compare_at_ck CHECK (compare_at_price_vnd IS NULL OR compare_at_price_vnd > price_vnd),
    CONSTRAINT listing_variants_cost_ck CHECK (cost_price_vnd IS NULL OR cost_price_vnd >= 0),
    CONSTRAINT listing_variants_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE', 'DISCONTINUED'))
);
CREATE INDEX listing_variants_product_variant_idx ON nova.listing_variants (product_variant_id, price_vnd) WHERE status = 'ACTIVE';
CREATE INDEX listing_variants_product_variant_all_idx ON nova.listing_variants (product_variant_id, product_id);
CREATE INDEX listing_variants_listing_idx ON nova.listing_variants (listing_id, store_id, product_id);
CREATE TRIGGER listing_variants_set_updated_at BEFORE UPDATE ON nova.listing_variants
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.listing_variants IS 'The real SKU a store sells: its own seller_sku, price, cost and status, mapped to one master variant. Two stores may use the same seller_sku; one store may not use it twice. Never deleted (DISCONTINUED). Order lines snapshot it.';
COMMENT ON COLUMN nova.listing_variants.seller_sku IS 'SKU code chosen by the store; unique within the store only.';
COMMENT ON COLUMN nova.listing_variants.price_vnd IS 'Current public price of this store (VND, VAT incl.). Read by checkout server-side; snapshotted into order_items.unit_price.';
COMMENT ON COLUMN nova.listing_variants.cost_price_vnd IS 'Store cost (private to the store, optional). Never shown to customers or other stores.';
COMMENT ON COLUMN nova.listing_variants.product_id IS 'Redundant copy of the listing product, only to enforce with composite FKs that variant, listing and master variant agree.';

CREATE TABLE nova.product_moderations (
    id                  bigint GENERATED ALWAYS AS IDENTITY,
    listing_id          bigint      NOT NULL,
    store_id            bigint      NOT NULL,
    action              varchar(16) NOT NULL,
    from_moderation     varchar(16),
    to_moderation       varchar(16) NOT NULL,
    from_listing_status varchar(16),
    to_listing_status   varchar(16) NOT NULL,
    reason              varchar(500),
    actor_id            bigint,
    occurred_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT product_moderations_pk PRIMARY KEY (id),
    CONSTRAINT product_moderations_listing_fk FOREIGN KEY (listing_id) REFERENCES nova.product_listings (id),
    CONSTRAINT product_moderations_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT product_moderations_actor_fk FOREIGN KEY (actor_id) REFERENCES nova.users (id),
    CONSTRAINT product_moderations_action_ck CHECK (action IN ('CREATE', 'SUBMIT', 'WITHDRAW', 'APPROVE', 'REJECT',
                                                              'SUSPEND', 'REINSTATE', 'ACTIVATE', 'DEACTIVATE', 'DISCONTINUE')),
    CONSTRAINT product_moderations_reason_ck CHECK (action NOT IN ('REJECT', 'SUSPEND') OR coalesce(length(btrim(reason)), 0) > 0)
);
CREATE INDEX product_moderations_listing_idx ON nova.product_moderations (listing_id, occurred_at);
CREATE INDEX product_moderations_store_idx ON nova.product_moderations (store_id);
CREATE INDEX product_moderations_actor_idx ON nova.product_moderations (actor_id) WHERE actor_id IS NOT NULL;
CREATE TRIGGER product_moderations_append_only BEFORE UPDATE OR DELETE ON nova.product_moderations
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.product_moderations IS 'Append-only decision log of listings: who submitted/approved/rejected/suspended, when and why. Written by trigger on product_listings; cannot be edited.';

-- ---------------------------------------------------------------- guards
CREATE FUNCTION nova.trg_product_listings_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_policy_store bigint;
    v_ok boolean;
    v_platform boolean := nova.current_actor_id() IS NULL OR nova.user_has_platform_role(nova.current_actor_id());
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM nova.assert_store_access(NEW.store_id, 'LISTINGS');
        IF NEW.moderation_status NOT IN ('DRAFT', 'PENDING_REVIEW') AND NOT v_platform THEN
            RAISE EXCEPTION 'BR-MOD-001: a listing starts as DRAFT or PENDING_REVIEW'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_moderation_transition';
        END IF;
    ELSE
        IF NEW.store_id <> OLD.store_id OR NEW.product_id <> OLD.product_id OR NEW.listing_code <> OLD.listing_code THEN
            RAISE EXCEPTION 'BR-02: listing store/product cannot change'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_immutable';
        END IF;
        -- moderation decisions are platform-only; submit/withdraw are seller actions
        IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
            v_ok := CASE OLD.moderation_status
                WHEN 'DRAFT'          THEN NEW.moderation_status = 'PENDING_REVIEW'
                WHEN 'PENDING_REVIEW' THEN NEW.moderation_status IN ('APPROVED', 'REJECTED', 'DRAFT')
                WHEN 'REJECTED'       THEN NEW.moderation_status IN ('PENDING_REVIEW', 'DRAFT')
                WHEN 'APPROVED'       THEN NEW.moderation_status = 'PENDING_REVIEW'
                ELSE false END;
            IF NOT v_ok THEN
                RAISE EXCEPTION 'BR-MOD-001: invalid moderation transition % → %', OLD.moderation_status, NEW.moderation_status
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_moderation_transition';
            END IF;
            IF NEW.moderation_status IN ('APPROVED', 'REJECTED') THEN
                PERFORM nova.assert_platform_actor('approve or reject listings');
            ELSE
                PERFORM nova.assert_store_access(NEW.store_id, 'LISTINGS');
            END IF;
            IF NEW.moderation_status = 'REJECTED' AND coalesce(length(btrim(NEW.moderation_note)), 0) = 0 THEN
                RAISE EXCEPTION 'BR-MOD-002: rejecting a listing requires a reason'
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_reason_required';
            END IF;
        END IF;
        IF NEW.listing_status IS DISTINCT FROM OLD.listing_status THEN
            v_ok := CASE OLD.listing_status
                WHEN 'ACTIVE'    THEN NEW.listing_status IN ('INACTIVE', 'SUSPENDED', 'DISCONTINUED')
                WHEN 'INACTIVE'  THEN NEW.listing_status IN ('ACTIVE', 'SUSPENDED', 'DISCONTINUED')
                WHEN 'SUSPENDED' THEN NEW.listing_status IN ('ACTIVE', 'DISCONTINUED')
                ELSE false END;
            IF NOT v_ok THEN
                RAISE EXCEPTION 'BR-MOD-001: invalid listing status transition % → %', OLD.listing_status, NEW.listing_status
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_status_transition';
            END IF;
            IF NEW.listing_status = 'SUSPENDED' OR OLD.listing_status = 'SUSPENDED' THEN
                PERFORM nova.assert_platform_actor('suspend or reinstate listings');
                IF NEW.listing_status = 'SUSPENDED' AND coalesce(length(btrim(NEW.moderation_note)), 0) = 0 THEN
                    RAISE EXCEPTION 'BR-MOD-002: suspending a listing requires a reason'
                        USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_reason_required';
                END IF;
            ELSE
                PERFORM nova.assert_store_access(NEW.store_id, 'LISTINGS');
            END IF;
        END IF;
        IF NEW.moderation_status IS NOT DISTINCT FROM OLD.moderation_status
           AND NEW.listing_status IS NOT DISTINCT FROM OLD.listing_status THEN
            PERFORM nova.assert_store_access(NEW.store_id, 'LISTINGS');     -- content edit
        END IF;
    END IF;
    IF NEW.moderation_status = 'PENDING_REVIEW' AND (TG_OP = 'INSERT' OR OLD.moderation_status <> 'PENDING_REVIEW') THEN
        NEW.submitted_at := now();
    END IF;
    IF NEW.moderation_status = 'APPROVED' AND (TG_OP = 'INSERT' OR OLD.moderation_status <> 'APPROVED') THEN
        NEW.approved_at := coalesce(NEW.approved_at, now());
    END IF;
    IF NEW.warranty_policy_id IS NOT NULL THEN
        SELECT store_id INTO v_policy_store FROM nova.warranty_policies WHERE id = NEW.warranty_policy_id;
        IF v_policy_store IS NOT NULL AND v_policy_store <> NEW.store_id THEN
            RAISE EXCEPTION 'BR-02: warranty policy % belongs to another store', NEW.warranty_policy_id
                USING ERRCODE = 'check_violation', CONSTRAINT = 'product_listings_policy_same_store';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER product_listings_guard BEFORE INSERT OR UPDATE ON nova.product_listings
    FOR EACH ROW EXECUTE FUNCTION nova.trg_product_listings_guard();
CREATE TRIGGER product_listings_no_delete BEFORE DELETE ON nova.product_listings
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_product_listings_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_action text;
BEGIN
    v_action := CASE
        WHEN TG_OP = 'INSERT' THEN CASE WHEN NEW.moderation_status = 'PENDING_REVIEW' THEN 'SUBMIT' ELSE 'CREATE' END
        WHEN NEW.moderation_status <> OLD.moderation_status THEN
            CASE NEW.moderation_status WHEN 'PENDING_REVIEW' THEN 'SUBMIT' WHEN 'APPROVED' THEN 'APPROVE'
                                       WHEN 'REJECTED' THEN 'REJECT' ELSE 'WITHDRAW' END
        WHEN NEW.listing_status = 'SUSPENDED' THEN 'SUSPEND'
        WHEN OLD.listing_status = 'SUSPENDED' AND NEW.listing_status = 'ACTIVE' THEN 'REINSTATE'
        WHEN NEW.listing_status = 'ACTIVE' THEN 'ACTIVATE'
        WHEN NEW.listing_status = 'INACTIVE' THEN 'DEACTIVATE'
        ELSE 'DISCONTINUE' END;
    INSERT INTO nova.product_moderations (listing_id, store_id, action, from_moderation, to_moderation,
                                          from_listing_status, to_listing_status, reason, actor_id)
    VALUES (NEW.id, NEW.store_id, v_action,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.moderation_status END, NEW.moderation_status,
            CASE WHEN TG_OP = 'UPDATE' THEN OLD.listing_status END, NEW.listing_status,
            CASE WHEN v_action IN ('REJECT', 'SUSPEND') THEN NEW.moderation_note END,
            nova.current_actor_id());
    RETURN NULL;
END;
$$;
CREATE TRIGGER product_listings_log_insert AFTER INSERT ON nova.product_listings
    FOR EACH ROW EXECUTE FUNCTION nova.trg_product_listings_log();
CREATE TRIGGER product_listings_log_update AFTER UPDATE OF moderation_status, listing_status ON nova.product_listings
    FOR EACH ROW WHEN (OLD.moderation_status IS DISTINCT FROM NEW.moderation_status OR OLD.listing_status IS DISTINCT FROM NEW.listing_status)
    EXECUTE FUNCTION nova.trg_product_listings_log();

CREATE FUNCTION nova.trg_listing_variants_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.store_id, NEW.listing_id, NEW.product_id, NEW.product_variant_id)
       IS DISTINCT FROM (OLD.store_id, OLD.listing_id, OLD.product_id, OLD.product_variant_id) THEN
        RAISE EXCEPTION 'BR-02: listing variant store/listing/master variant cannot change'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'listing_variants_immutable';
    END IF;
    PERFORM nova.assert_store_access(NEW.store_id, 'LISTINGS');
    RETURN NEW;
END;
$$;
CREATE TRIGGER listing_variants_guard BEFORE INSERT OR UPDATE ON nova.listing_variants
    FOR EACH ROW EXECUTE FUNCTION nova.trg_listing_variants_guard();
CREATE TRIGGER listing_variants_no_delete BEFORE DELETE ON nova.listing_variants
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

-- Public catalog: only approved, active listings of active stores/sellers/products.
CREATE VIEW nova.v_public_listing_variants AS
SELECT lv.id AS listing_variant_id, lv.store_id, s.store_code, s.name AS store_name, s.slug AS store_slug,
       pl.id AS listing_id, pl.product_id, lv.product_variant_id, lv.seller_sku, lv.price_vnd, lv.compare_at_price_vnd,
       pl.handling_days, pl.warranty_policy_id, coalesce(pl.title_override, p.name) AS title
FROM nova.listing_variants lv
JOIN nova.product_listings pl ON pl.id = lv.listing_id
JOIN nova.stores s            ON s.id = lv.store_id
JOIN nova.sellers se          ON se.id = s.seller_id
JOIN nova.products p          ON p.id = pl.product_id
JOIN nova.product_variants pv ON pv.id = lv.product_variant_id
WHERE lv.status = 'ACTIVE' AND pl.moderation_status = 'APPROVED' AND pl.listing_status = 'ACTIVE'
  AND s.status = 'ACTIVE' AND se.status = 'APPROVED' AND p.status = 'ACTIVE' AND pv.status = 'ACTIVE';
COMMENT ON VIEW nova.v_public_listing_variants IS 'Public offers: listing variants that are sellable now (listing APPROVED + ACTIVE, store ACTIVE, seller APPROVED, product/variant ACTIVE). Public columns only — no cost, no stock detail.';
