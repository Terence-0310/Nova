-- =============================================================================
-- V019 — Nova v3.0 Marketplace: platform roles, sellers, stores, store membership.
-- EXPAND phase (v2 → v3). Adds new structures only; nothing existing is dropped.
--
-- Access model (see docs/database/store-isolation.md):
--   * Platform roles (user_roles): CUSTOMER, PLATFORM_ADMIN, PLATFORM_STAFF.
--   * Store-level membership (store_members): OWNER / STAFF + explicit permission flags.
--   * There is NO global SELLER role: being a member of store A gives nothing on store B.
--   * The backend sets SET LOCAL nova.actor_user_id per transaction; store-scoped
--     writes are re-checked in the database by nova.assert_store_access().
-- =============================================================================

-- ---------------------------------------------------------------- platform roles
UPDATE nova.roles SET code = 'PLATFORM_ADMIN', name = 'Quản trị nền tảng',
       description = 'Quản trị Marketplace: duyệt nhà bán/gian hàng/listing, hoa hồng, đối soát, tranh chấp'
 WHERE code = 'ADMIN';
UPDATE nova.roles SET code = 'PLATFORM_STAFF', name = 'Nhân viên nền tảng',
       description = 'Nhân viên Nova: kiểm duyệt, hỗ trợ, xử lý leo thang theo quyền được cấp'
 WHERE code = 'STAFF';
UPDATE nova.roles SET description = 'Người mua: giỏ, đơn, địa chỉ, thiết bị, ticket của chính mình'
 WHERE code = 'CUSTOMER';

INSERT INTO nova.permissions (code, description) VALUES
    ('seller.review',      'Xét duyệt hồ sơ nhà bán và kích hoạt/đình chỉ gian hàng'),
    ('listing.moderate',   'Kiểm duyệt listing của nhà bán (duyệt, từ chối, đình chỉ)'),
    ('commission.manage',  'Cấu hình chính sách hoa hồng'),
    ('settlement.manage',  'Lập và duyệt kỳ đối soát nhà bán'),
    ('payout.execute',     'Xác nhận chi trả (mô phỏng) cho nhà bán'),
    ('marketplace.audit',  'Xem dữ liệu nhạy cảm của nhà bán (có ghi audit)');
INSERT INTO nova.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM nova.roles r CROSS JOIN nova.permissions p
WHERE (r.code = 'PLATFORM_ADMIN' AND p.code IN ('seller.review', 'listing.moderate', 'commission.manage',
                                                 'settlement.manage', 'payout.execute', 'marketplace.audit'))
   OR (r.code = 'PLATFORM_STAFF' AND p.code IN ('listing.moderate'));

-- ---------------------------------------------------------------- sellers
CREATE SEQUENCE nova.seller_code_seq;
CREATE SEQUENCE nova.store_code_seq;

CREATE TABLE nova.sellers (
    id                   bigint GENERATED ALWAYS AS IDENTITY,
    seller_code          varchar(32)  NOT NULL DEFAULT 'SEL-' || lpad(nextval('nova.seller_code_seq')::text, 5, '0'),
    owner_user_id        bigint,
    legal_name           varchar(200) NOT NULL,
    business_type        varchar(24)  NOT NULL,
    tax_code             varchar(20),
    contact_email        varchar(254) NOT NULL,
    contact_phone        varchar(15),
    status               varchar(16)  NOT NULL DEFAULT 'PENDING',
    is_platform_operated boolean      NOT NULL DEFAULT false,
    approved_at          timestamptz,
    approved_by          bigint,
    suspended_at         timestamptz,
    status_reason        varchar(500),
    created_at           timestamptz  NOT NULL DEFAULT now(),
    updated_at           timestamptz  NOT NULL DEFAULT now(),
    version              bigint       NOT NULL DEFAULT 0,
    CONSTRAINT sellers_pk PRIMARY KEY (id),
    CONSTRAINT sellers_code_uk UNIQUE (seller_code),
    CONSTRAINT sellers_owner_fk FOREIGN KEY (owner_user_id) REFERENCES nova.users (id),
    CONSTRAINT sellers_approved_by_fk FOREIGN KEY (approved_by) REFERENCES nova.users (id),
    CONSTRAINT sellers_business_type_ck CHECK (business_type IN ('INDIVIDUAL', 'HOUSEHOLD_BUSINESS', 'COMPANY', 'PLATFORM')),
    CONSTRAINT sellers_status_ck CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
    CONSTRAINT sellers_tax_code_ck CHECK (tax_code IS NULL OR tax_code ~ '^[0-9]{10}([0-9]{3})?$'),
    CONSTRAINT sellers_contact_email_ck CHECK (contact_email = lower(contact_email) AND contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT sellers_contact_phone_ck CHECK (contact_phone IS NULL OR contact_phone ~ '^\+?[0-9]{9,14}$'),
    -- a real seller is a person/business with an owner account; only the platform-operated
    -- legacy store (Nova itself) has no personal owner — no fake people are created for it
    CONSTRAINT sellers_owner_required_ck CHECK (is_platform_operated OR owner_user_id IS NOT NULL),
    CONSTRAINT sellers_platform_type_ck CHECK (is_platform_operated = (business_type = 'PLATFORM')),
    CONSTRAINT sellers_approved_ck CHECK (status NOT IN ('APPROVED', 'SUSPENDED') OR approved_at IS NOT NULL)
);
CREATE INDEX sellers_owner_idx ON nova.sellers (owner_user_id) WHERE owner_user_id IS NOT NULL;
CREATE INDEX sellers_approved_by_idx ON nova.sellers (approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX sellers_status_idx ON nova.sellers (status) WHERE status IN ('PENDING', 'SUSPENDED');
CREATE TRIGGER sellers_set_updated_at BEFORE UPDATE ON nova.sellers
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.sellers IS 'Business entity selling on Nova (individual, household business, company; PLATFORM = Nova-operated legacy store). PENDING → APPROVED | REJECTED; APPROVED ↔ SUSPENDED. Private data (tax code, contact) — restricted access. Never deleted.';
COMMENT ON COLUMN nova.sellers.owner_user_id IS 'User account that owns the seller. NULL only for the platform-operated seller (no personal account is invented).';
COMMENT ON COLUMN nova.sellers.tax_code IS 'Vietnamese tax code (10 or 13 digits). Private; demo data uses fictitious values.';
COMMENT ON COLUMN nova.sellers.is_platform_operated IS 'TRUE for the "Nova Legacy Store" seller that owns single-vendor (v2) history. No commission/ledger for it.';
COMMENT ON COLUMN nova.sellers.status_reason IS 'Reason of the latest rejection/suspension.';

CREATE TABLE nova.seller_verifications (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    seller_id          bigint       NOT NULL,
    document_type      varchar(24)  NOT NULL,
    document_reference varchar(120) NOT NULL,
    status             varchar(16)  NOT NULL DEFAULT 'PENDING',
    submitted_at       timestamptz  NOT NULL DEFAULT now(),
    reviewed_by        bigint,
    reviewed_at        timestamptz,
    decision_reason    varchar(500),
    CONSTRAINT seller_verifications_pk PRIMARY KEY (id),
    CONSTRAINT seller_verifications_seller_fk FOREIGN KEY (seller_id) REFERENCES nova.sellers (id),
    CONSTRAINT seller_verifications_reviewed_by_fk FOREIGN KEY (reviewed_by) REFERENCES nova.users (id),
    CONSTRAINT seller_verifications_document_type_ck CHECK (document_type IN ('BUSINESS_LICENSE', 'HOUSEHOLD_LICENSE', 'NATIONAL_ID', 'TAX_REGISTRATION', 'OTHER')),
    CONSTRAINT seller_verifications_status_ck CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    CONSTRAINT seller_verifications_review_ck CHECK ((status = 'PENDING') = (reviewed_at IS NULL)),
    CONSTRAINT seller_verifications_reason_ck CHECK (status <> 'REJECTED' OR coalesce(length(btrim(decision_reason)), 0) > 0),
    -- the document itself lives in restricted storage; only an opaque reference is stored here
    CONSTRAINT seller_verifications_reference_ck CHECK (document_reference ~ '^(vault|demo)://')
);
CREATE INDEX seller_verifications_seller_idx ON nova.seller_verifications (seller_id, submitted_at DESC);
CREATE INDEX seller_verifications_reviewed_by_idx ON nova.seller_verifications (reviewed_by) WHERE reviewed_by IS NOT NULL;
CREATE INDEX seller_verifications_pending_idx ON nova.seller_verifications (submitted_at) WHERE status = 'PENDING';
COMMENT ON TABLE nova.seller_verifications IS 'KYC/KYB review history of a seller. One row per submitted document; decided once (PENDING → APPROVED | REJECTED), then immutable. Stores only an opaque reference (vault://...), never document images or ID numbers.';
COMMENT ON COLUMN nova.seller_verifications.document_reference IS 'Opaque pointer to restricted document storage (vault://...). Demo data uses demo:// and contains no real documents.';

-- ---------------------------------------------------------------- stores
CREATE TABLE nova.stores (
    id               bigint GENERATED ALWAYS AS IDENTITY,
    store_code       varchar(16)  NOT NULL DEFAULT 'S' || lpad(nextval('nova.store_code_seq')::text, 4, '0'),
    seller_id        bigint       NOT NULL,
    name             varchar(120) NOT NULL,
    slug             varchar(140) NOT NULL,
    description      text,
    logo_url         varchar(500),
    province         varchar(80),
    status           varchar(16)  NOT NULL DEFAULT 'PENDING_REVIEW',
    payout_hold_days smallint     NOT NULL DEFAULT 7,
    approved_at      timestamptz,
    approved_by      bigint,
    status_reason    varchar(500),
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT stores_pk PRIMARY KEY (id),
    CONSTRAINT stores_code_uk UNIQUE (store_code),
    CONSTRAINT stores_slug_uk UNIQUE (slug),
    CONSTRAINT stores_seller_fk FOREIGN KEY (seller_id) REFERENCES nova.sellers (id),
    CONSTRAINT stores_approved_by_fk FOREIGN KEY (approved_by) REFERENCES nova.users (id),
    CONSTRAINT stores_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT stores_status_ck CHECK (status IN ('PENDING_REVIEW', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'CLOSED')),
    CONSTRAINT stores_payout_hold_ck CHECK (payout_hold_days BETWEEN 0 AND 60),
    CONSTRAINT stores_approved_ck CHECK (status NOT IN ('ACTIVE', 'SUSPENDED') OR approved_at IS NOT NULL),
    CONSTRAINT stores_logo_url_ck CHECK (logo_url IS NULL OR logo_url ~ '^(https://|/)')
);
CREATE INDEX stores_seller_idx ON nova.stores (seller_id);
CREATE INDEX stores_approved_by_idx ON nova.stores (approved_by) WHERE approved_by IS NOT NULL;
CREATE TRIGGER stores_set_updated_at BEFORE UPDATE ON nova.stores
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.stores IS 'Shop front of a seller (a seller may own several). PENDING_REVIEW → ACTIVE | REJECTED; ACTIVE ↔ SUSPENDED; → CLOSED. Only ACTIVE stores of APPROVED sellers can receive new orders; history and after-sales stay available when suspended. Never deleted.';
COMMENT ON COLUMN nova.stores.name IS 'Public store name (snapshotted into order lines).';
COMMENT ON COLUMN nova.stores.payout_hold_days IS 'Days after delivery before sale proceeds become eligible for settlement (return window buffer). Private.';

CREATE TABLE nova.store_members (
    id                    bigint GENERATED ALWAYS AS IDENTITY,
    store_id              bigint      NOT NULL,
    user_id               bigint      NOT NULL,
    role                  varchar(8)  NOT NULL,
    status                varchar(12) NOT NULL DEFAULT 'INVITED',
    can_manage_listings   boolean     NOT NULL DEFAULT false,
    can_manage_inventory  boolean     NOT NULL DEFAULT false,
    can_manage_orders     boolean     NOT NULL DEFAULT false,
    can_view_finance      boolean     NOT NULL DEFAULT false,
    can_manage_members    boolean     NOT NULL DEFAULT false,
    invited_by            bigint,
    joined_at             timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    version               bigint      NOT NULL DEFAULT 0,
    CONSTRAINT store_members_pk PRIMARY KEY (id),
    CONSTRAINT store_members_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id),
    CONSTRAINT store_members_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT store_members_invited_by_fk FOREIGN KEY (invited_by) REFERENCES nova.users (id),
    CONSTRAINT store_members_store_user_uk UNIQUE (store_id, user_id),
    CONSTRAINT store_members_role_ck CHECK (role IN ('OWNER', 'STAFF')),
    CONSTRAINT store_members_status_ck CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED')),
    CONSTRAINT store_members_owner_all_rights_ck CHECK (role <> 'OWNER' OR (can_manage_listings AND can_manage_inventory
        AND can_manage_orders AND can_view_finance AND can_manage_members)),
    CONSTRAINT store_members_joined_ck CHECK (status <> 'ACTIVE' OR joined_at IS NOT NULL)
);
CREATE INDEX store_members_user_idx ON nova.store_members (user_id) WHERE status = 'ACTIVE';
CREATE INDEX store_members_invited_by_idx ON nova.store_members (invited_by) WHERE invited_by IS NOT NULL;
CREATE UNIQUE INDEX store_members_one_owner_uk ON nova.store_members (store_id) WHERE role = 'OWNER' AND status <> 'REMOVED';
CREATE TRIGGER store_members_set_updated_at BEFORE UPDATE ON nova.store_members
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.store_members IS 'Who may act for a store and with which rights. One row per (store, user); OWNER has all rights; STAFF only the flags granted (finance is off by default). Removed members keep their row (status REMOVED) for audit.';
COMMENT ON COLUMN nova.store_members.can_view_finance IS 'Revenue, ledger, settlements, payouts of this store. Never implied for STAFF.';

ALTER TABLE nova.audit_logs ADD COLUMN store_id bigint;
ALTER TABLE nova.audit_logs ADD CONSTRAINT audit_logs_store_fk FOREIGN KEY (store_id) REFERENCES nova.stores (id);
CREATE INDEX audit_logs_store_idx ON nova.audit_logs (store_id, created_at DESC) WHERE store_id IS NOT NULL;
COMMENT ON COLUMN nova.audit_logs.store_id IS 'Store concerned by the action, if any (marketplace governance / seller access audit).';

-- ---------------------------------------------------------------- authorization helpers
CREATE FUNCTION nova.user_has_platform_role(p_user_id bigint)
RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
    SELECT EXISTS (SELECT 1 FROM nova.user_roles ur JOIN nova.roles r ON r.id = ur.role_id
                   JOIN nova.users u ON u.id = ur.user_id
                   WHERE ur.user_id = p_user_id AND r.code IN ('PLATFORM_ADMIN', 'PLATFORM_STAFF') AND u.status = 'ACTIVE')
$$;
COMMENT ON FUNCTION nova.user_has_platform_role(bigint) IS 'TRUE when the user is an active PLATFORM_ADMIN or PLATFORM_STAFF.';

-- p_permission: LISTINGS | INVENTORY | ORDERS | FINANCE | MEMBERS | VIEW
CREATE FUNCTION nova.store_member_can(p_user_id bigint, p_store_id bigint, p_permission text)
RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
    SELECT nova.user_has_platform_role(p_user_id)
        OR EXISTS (SELECT 1 FROM nova.store_members m JOIN nova.users u ON u.id = m.user_id
                   WHERE m.store_id = p_store_id AND m.user_id = p_user_id AND m.status = 'ACTIVE' AND u.status = 'ACTIVE'
                     AND CASE p_permission
                           WHEN 'VIEW'      THEN true
                           WHEN 'LISTINGS'  THEN m.can_manage_listings
                           WHEN 'INVENTORY' THEN m.can_manage_inventory
                           WHEN 'ORDERS'    THEN m.can_manage_orders
                           WHEN 'FINANCE'   THEN m.can_view_finance
                           WHEN 'MEMBERS'   THEN m.can_manage_members
                           ELSE false END)
$$;
COMMENT ON FUNCTION nova.store_member_can(bigint, bigint, text) IS 'Store-scoped authorization: platform staff, or an ACTIVE member of THIS store holding the permission flag. Membership of another store never counts.';

-- Called by store-scoped write triggers. Actor comes from SET LOCAL nova.actor_user_id.
-- No actor = trusted system process (carrier webhook, scheduled job, migration).
CREATE FUNCTION nova.assert_store_access(p_store_id bigint, p_permission text)
RETURNS void
LANGUAGE plpgsql STABLE
AS $$
DECLARE
    v_actor bigint := nova.current_actor_id();
BEGIN
    IF v_actor IS NOT NULL AND NOT nova.store_member_can(v_actor, p_store_id, p_permission) THEN
        RAISE EXCEPTION 'BR-01: user % has no % permission on store %', v_actor, p_permission, p_store_id
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'store_access_denied';
    END IF;
END;
$$;
COMMENT ON FUNCTION nova.assert_store_access(bigint, text) IS 'Raises 42501 (constraint store_access_denied) when the acting user may not act on the store. No actor = system.';

CREATE FUNCTION nova.assert_platform_actor(p_what text)
RETURNS void
LANGUAGE plpgsql STABLE
AS $$
DECLARE
    v_actor bigint := nova.current_actor_id();
BEGIN
    IF v_actor IS NOT NULL AND NOT nova.user_has_platform_role(v_actor) THEN
        RAISE EXCEPTION 'BR-01: only platform staff may %', p_what
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'platform_role_required';
    END IF;
END;
$$;
COMMENT ON FUNCTION nova.assert_platform_actor(text) IS 'Raises 42501 (platform_role_required) when the acting user is not platform staff. No actor = system.';

-- ---------------------------------------------------------------- lifecycle guards
CREATE FUNCTION nova.trg_sellers_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_ok boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING' AND NOT NEW.is_platform_operated THEN
            RAISE EXCEPTION 'BR-SEL-001: a seller starts as PENDING'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'sellers_status_transition';
        END IF;
        RETURN NEW;
    END IF;
    IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id OR NEW.is_platform_operated <> OLD.is_platform_operated THEN
        RAISE EXCEPTION 'BR-SEL-001: seller owner/type cannot be changed'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'sellers_immutable';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        v_ok := CASE OLD.status
            WHEN 'PENDING'   THEN NEW.status IN ('APPROVED', 'REJECTED')
            WHEN 'REJECTED'  THEN NEW.status = 'PENDING'
            WHEN 'APPROVED'  THEN NEW.status = 'SUSPENDED'
            WHEN 'SUSPENDED' THEN NEW.status = 'APPROVED'
            ELSE false END;
        IF NOT v_ok THEN
            RAISE EXCEPTION 'BR-SEL-001: invalid seller transition % → %', OLD.status, NEW.status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'sellers_status_transition';
        END IF;
        IF NEW.status <> 'PENDING' THEN
            PERFORM nova.assert_platform_actor('approve, reject or suspend sellers');
        END IF;
        IF NEW.status = 'APPROVED' AND NOT NEW.is_platform_operated AND NOT EXISTS (
               SELECT 1 FROM nova.seller_verifications v WHERE v.seller_id = NEW.id AND v.status = 'APPROVED') THEN
            RAISE EXCEPTION 'BR-SEL-002: seller % has no approved verification', NEW.seller_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'sellers_verification_required';
        END IF;
        IF NEW.status = 'APPROVED' THEN
            NEW.approved_at := coalesce(NEW.approved_at, now());
            NEW.approved_by := coalesce(NEW.approved_by, nova.current_actor_id());
            NEW.suspended_at := NULL;
        ELSIF NEW.status = 'SUSPENDED' THEN
            NEW.suspended_at := coalesce(NEW.suspended_at, now());
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sellers_guard BEFORE INSERT OR UPDATE ON nova.sellers
    FOR EACH ROW EXECUTE FUNCTION nova.trg_sellers_guard();
CREATE TRIGGER sellers_no_delete BEFORE DELETE ON nova.sellers
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_seller_verifications_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND OLD.status <> 'PENDING') THEN
        RAISE EXCEPTION 'BR-SEL-002: a decided verification is immutable'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_verifications_immutable';
    END IF;
    IF TG_OP = 'INSERT' AND NEW.status <> 'PENDING' THEN
        RAISE EXCEPTION 'BR-SEL-002: a verification starts as PENDING'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_verifications_immutable';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF (NEW.seller_id, NEW.document_type, NEW.document_reference, NEW.submitted_at)
           IS DISTINCT FROM (OLD.seller_id, OLD.document_type, OLD.document_reference, OLD.submitted_at) THEN
            RAISE EXCEPTION 'BR-SEL-002: submitted verification data cannot be edited'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'seller_verifications_immutable';
        END IF;
        IF NEW.status <> 'PENDING' THEN
            PERFORM nova.assert_platform_actor('decide seller verifications');
            NEW.reviewed_at := coalesce(NEW.reviewed_at, now());
            NEW.reviewed_by := coalesce(NEW.reviewed_by, nova.current_actor_id());
        END IF;
    END IF;
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER seller_verifications_guard BEFORE INSERT OR UPDATE OR DELETE ON nova.seller_verifications
    FOR EACH ROW EXECUTE FUNCTION nova.trg_seller_verifications_guard();

CREATE FUNCTION nova.trg_stores_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    v_ok boolean;
    v_seller_status text;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'PENDING_REVIEW' AND NOT EXISTS (SELECT 1 FROM nova.sellers WHERE id = NEW.seller_id AND is_platform_operated) THEN
            RAISE EXCEPTION 'BR-SEL-003: a store starts as PENDING_REVIEW'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'stores_status_transition';
        END IF;
    ELSE
        IF NEW.seller_id <> OLD.seller_id OR NEW.store_code <> OLD.store_code THEN
            RAISE EXCEPTION 'BR-SEL-003: store owner/code cannot change'
                USING ERRCODE = 'check_violation', CONSTRAINT = 'stores_immutable';
        END IF;
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            v_ok := CASE OLD.status
                WHEN 'PENDING_REVIEW' THEN NEW.status IN ('ACTIVE', 'REJECTED')
                WHEN 'REJECTED'       THEN NEW.status = 'PENDING_REVIEW'
                WHEN 'ACTIVE'         THEN NEW.status IN ('SUSPENDED', 'CLOSED')
                WHEN 'SUSPENDED'      THEN NEW.status IN ('ACTIVE', 'CLOSED')
                ELSE false END;
            IF NOT v_ok THEN
                RAISE EXCEPTION 'BR-SEL-003: invalid store transition % → %', OLD.status, NEW.status
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'stores_status_transition';
            END IF;
            IF NEW.status = 'CLOSED' THEN
                PERFORM nova.assert_store_access(NEW.id, 'MEMBERS');      -- owner or platform
            ELSIF NEW.status <> 'PENDING_REVIEW' THEN
                PERFORM nova.assert_platform_actor('activate, reject or suspend stores');
            END IF;
            IF NEW.status = 'ACTIVE' THEN
                NEW.approved_at := coalesce(NEW.approved_at, now());
                NEW.approved_by := coalesce(NEW.approved_by, nova.current_actor_id());
            END IF;
        ELSE
            PERFORM nova.assert_store_access(NEW.id, 'MEMBERS');           -- profile edits
        END IF;
    END IF;
    IF NEW.status = 'ACTIVE' THEN
        SELECT status INTO v_seller_status FROM nova.sellers WHERE id = NEW.seller_id;
        IF v_seller_status <> 'APPROVED' THEN
            RAISE EXCEPTION 'BR-SEL-003: store cannot be ACTIVE while its seller is %', v_seller_status
                USING ERRCODE = 'check_violation', CONSTRAINT = 'stores_seller_approved';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER stores_guard BEFORE INSERT OR UPDATE ON nova.stores
    FOR EACH ROW EXECUTE FUNCTION nova.trg_stores_guard();
CREATE TRIGGER stores_no_delete BEFORE DELETE ON nova.stores
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();

CREATE FUNCTION nova.trg_store_members_guard()
RETURNS trigger
LANGUAGE plpgsql AS
$$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'BR-01: memberships are never deleted (set status REMOVED)'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'store_members_immutable';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.store_id <> OLD.store_id OR NEW.user_id <> OLD.user_id) THEN
        RAISE EXCEPTION 'BR-01: membership store/user cannot change'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'store_members_immutable';
    END IF;
    -- The first OWNER of a store is created by the platform/system when the store is set up.
    IF NOT (TG_OP = 'INSERT' AND NEW.role = 'OWNER') THEN
        PERFORM nova.assert_store_access(NEW.store_id, 'MEMBERS');
    ELSE
        PERFORM nova.assert_platform_actor('create store owners');
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.role = 'OWNER' AND NEW.role <> 'OWNER' THEN
        RAISE EXCEPTION 'BR-01: owner role cannot be downgraded (transfer ownership is a platform procedure)'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'store_members_owner_locked';
    END IF;
    IF NEW.status = 'ACTIVE' THEN
        NEW.joined_at := coalesce(NEW.joined_at, now());
    END IF;
    NEW.invited_by := CASE WHEN TG_OP = 'INSERT' THEN coalesce(NEW.invited_by, nova.current_actor_id()) ELSE NEW.invited_by END;
    RETURN NEW;
END;
$$;
CREATE TRIGGER store_members_guard BEFORE INSERT OR UPDATE OR DELETE ON nova.store_members
    FOR EACH ROW EXECUTE FUNCTION nova.trg_store_members_guard();
