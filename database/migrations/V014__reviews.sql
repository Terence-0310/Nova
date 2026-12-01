-- =============================================================================
-- V014 — Domain L: Reviews & customer trust.
-- Only verified purchases can be reviewed: one review per delivered order line.
-- =============================================================================

CREATE TABLE nova.product_reviews (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    order_item_id   bigint       NOT NULL,
    user_id         bigint       NOT NULL,
    product_id      bigint       NOT NULL,
    variant_id      bigint       NOT NULL,
    rating          smallint     NOT NULL,
    title           varchar(120),
    content         text,
    status          varchar(16)  NOT NULL DEFAULT 'PENDING',
    moderated_by    bigint,
    moderated_at    timestamptz,
    moderation_note varchar(300),
    is_sample       boolean      NOT NULL DEFAULT false,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT product_reviews_pk PRIMARY KEY (id),
    CONSTRAINT product_reviews_order_item_fk FOREIGN KEY (order_item_id, variant_id) REFERENCES nova.order_items (id, variant_id),
    CONSTRAINT product_reviews_variant_product_fk FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants (id, product_id),
    CONSTRAINT product_reviews_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT product_reviews_moderated_by_fk FOREIGN KEY (moderated_by) REFERENCES nova.users (id),
    CONSTRAINT product_reviews_order_item_uk UNIQUE (order_item_id),
    CONSTRAINT product_reviews_rating_ck CHECK (rating BETWEEN 1 AND 5),
    CONSTRAINT product_reviews_status_ck CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'HIDDEN')),
    CONSTRAINT product_reviews_moderation_ck CHECK (status = 'PENDING' OR (moderated_at IS NOT NULL)),
    CONSTRAINT product_reviews_content_length_ck CHECK (content IS NULL OR length(content) <= 2000)
);
CREATE INDEX product_reviews_product_approved_idx ON nova.product_reviews (product_id, created_at DESC) WHERE status = 'APPROVED';
CREATE INDEX product_reviews_user_idx ON nova.product_reviews (user_id);
CREATE INDEX product_reviews_pending_idx ON nova.product_reviews (created_at) WHERE status = 'PENDING';
CREATE INDEX product_reviews_variant_idx ON nova.product_reviews (variant_id);
CREATE INDEX product_reviews_moderated_by_idx ON nova.product_reviews (moderated_by) WHERE moderated_by IS NOT NULL;
CREATE TRIGGER product_reviews_set_updated_at BEFORE UPDATE ON nova.product_reviews
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.product_reviews IS 'Verified-purchase reviews (1 per delivered order line, rating 1–5). PENDING → APPROVED | REJECTED, APPROVED ↔ HIDDEN. Customers may delete their own review (hard delete).';
COMMENT ON COLUMN nova.product_reviews.user_id IS 'Author; must be the owner of the order (trigger-checked).';
COMMENT ON COLUMN nova.product_reviews.product_id IS 'Copied from the order line for fast per-product listing; consistency enforced by composite FKs.';
COMMENT ON COLUMN nova.product_reviews.is_sample IS 'TRUE for demo/seed data. Sample reviews must never be presented as real customer opinions.';

CREATE FUNCTION nova.trg_product_reviews_verified()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_owner  bigint;
    v_status text;
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.order_item_id, NEW.user_id, NEW.product_id, NEW.variant_id, NEW.created_at)
       IS NOT DISTINCT FROM (OLD.order_item_id, OLD.user_id, OLD.product_id, OLD.variant_id, OLD.created_at) THEN
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            NEW.moderated_at := coalesce(NEW.moderated_at, now());
            NEW.moderated_by := coalesce(NEW.moderated_by, nova.current_actor_id());
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'BR-REV-002: review author/line cannot be changed'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'product_reviews_immutable';
    END IF;
    SELECT o.user_id, o.status INTO v_owner, v_status
      FROM nova.order_items i JOIN nova.orders o ON o.id = i.order_id
     WHERE i.id = NEW.order_item_id;
    IF v_owner <> NEW.user_id OR v_status NOT IN ('DELIVERED', 'COMPLETED') THEN
        RAISE EXCEPTION 'BR-REV-001: only the buyer of a delivered order line can review it'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'product_reviews_verified_purchase';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER product_reviews_verified BEFORE INSERT OR UPDATE ON nova.product_reviews
    FOR EACH ROW EXECUTE FUNCTION nova.trg_product_reviews_verified();
