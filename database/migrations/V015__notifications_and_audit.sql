-- =============================================================================
-- V015 — Domain M: Notifications & audit log.
-- No generic "settings" table: no current requirement justifies one.
-- =============================================================================

CREATE TABLE nova.notifications (
    id             bigint GENERATED ALWAYS AS IDENTITY,
    user_id        bigint       NOT NULL,
    type           varchar(24)  NOT NULL,
    title          varchar(160) NOT NULL,
    body           varchar(1000) NOT NULL,
    reference_type varchar(24),
    reference_code varchar(32),
    read_at        timestamptz,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT notifications_pk PRIMARY KEY (id),
    CONSTRAINT notifications_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT notifications_type_ck CHECK (type IN ('ORDER_STATUS', 'PAYMENT', 'SHIPPING', 'SUPPORT', 'WARRANTY', 'PROMOTION', 'SYSTEM')),
    CONSTRAINT notifications_reference_type_ck CHECK (reference_type IS NULL OR reference_type IN
        ('ORDER', 'PAYMENT', 'SHIPMENT', 'TICKET', 'RETURN', 'WARRANTY_CLAIM', 'VOUCHER')),
    CONSTRAINT notifications_reference_ck CHECK ((reference_type IS NULL) = (reference_code IS NULL)),
    CONSTRAINT notifications_read_ck CHECK (read_at IS NULL OR read_at >= created_at)
);
CREATE INDEX notifications_user_created_idx ON nova.notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx ON nova.notifications (user_id) WHERE read_at IS NULL;
COMMENT ON TABLE nova.notifications IS 'In-app notifications per user; read status is read_at (1 recipient per row, no separate read table). Hard-deleted after 180 days.';
COMMENT ON COLUMN nova.notifications.reference_code IS 'Public code of the related document (e.g. ORD-261202-000042) for deep links; never an internal id.';

CREATE TABLE nova.audit_logs (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    actor_user_id bigint,
    action        varchar(60)  NOT NULL,
    entity_type   varchar(40)  NOT NULL,
    entity_id     bigint,
    changes       jsonb        NOT NULL DEFAULT '{}'::jsonb,
    ip_address    inet,
    user_agent    varchar(300),
    request_id    varchar(64),
    created_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT audit_logs_pk PRIMARY KEY (id),
    CONSTRAINT audit_logs_actor_fk FOREIGN KEY (actor_user_id) REFERENCES nova.users (id),
    CONSTRAINT audit_logs_action_format_ck CHECK (action ~ '^[a-z][a-z_]*(\.[a-z_]+)+$'),
    CONSTRAINT audit_logs_changes_object_ck CHECK (jsonb_typeof(changes) = 'object'),
    -- never log secrets; the backend must mask them before writing (BR-SYS-002)
    CONSTRAINT audit_logs_no_secrets_ck CHECK (NOT (changes::text ~* '"(password|password_hash|token|token_hash|refresh_token|otp|cvv|card_number|secret)"\s*:'))
);
CREATE INDEX audit_logs_entity_idx ON nova.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX audit_logs_actor_idx ON nova.audit_logs (actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;
CREATE INDEX audit_logs_created_brin ON nova.audit_logs USING brin (created_at);
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON nova.audit_logs
    FOR EACH ROW EXECUTE FUNCTION nova.trg_forbid_change();
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON nova.audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION nova.trg_forbid_change();
COMMENT ON TABLE nova.audit_logs IS 'Append-only log of important staff/admin actions (price change, stock adjustment, refund, role grant...). Kept ≥ 2 years. Never contains passwords, tokens or card data.';
COMMENT ON COLUMN nova.audit_logs.action IS 'Dotted verb, e.g. product_variant.update_price, user.grant_role.';
COMMENT ON COLUMN nova.audit_logs.changes IS 'Masked before/after values, e.g. {"price":{"old":390000,"new":350000}}. Secret keys are rejected by CHECK.';
