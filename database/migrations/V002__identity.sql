-- =============================================================================
-- V002 — Domain A: Identity & Access Management.
-- Guest = unauthenticated visitor; no row is created for guests.
-- =============================================================================

-- Business roles (CUSTOMER / STAFF / ADMIN). Not related to database roles.
CREATE TABLE nova.roles (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    code        varchar(32)  NOT NULL,
    name        varchar(100) NOT NULL,
    description text,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT roles_pk PRIMARY KEY (id),
    CONSTRAINT roles_code_uk UNIQUE (code),
    CONSTRAINT roles_code_format_ck CHECK (code ~ '^[A-Z][A-Z_]*$')
);
COMMENT ON TABLE nova.roles IS 'Business roles of the application (CUSTOMER, STAFF, ADMIN). Reference data; never hard-deleted while assigned.';
COMMENT ON COLUMN nova.roles.code IS 'Stable code used by the backend (Spring Security authority ROLE_<code>).';

CREATE TABLE nova.permissions (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    code        varchar(64)  NOT NULL,
    description text         NOT NULL,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT permissions_pk PRIMARY KEY (id),
    CONSTRAINT permissions_code_uk UNIQUE (code),
    CONSTRAINT permissions_code_format_ck CHECK (code ~ '^[a-z]+(\.[a-z_]+)+$')
);
COMMENT ON TABLE nova.permissions IS 'Fine-grained permissions (e.g. order.update_status) so STAFF can be granted only what they handle.';
COMMENT ON COLUMN nova.permissions.code IS 'Format <resource>.<action>, e.g. inventory.adjust.';

CREATE TABLE nova.role_permissions (
    role_id       bigint NOT NULL,
    permission_id bigint NOT NULL,
    CONSTRAINT role_permissions_pk PRIMARY KEY (role_id, permission_id),
    CONSTRAINT role_permissions_role_fk FOREIGN KEY (role_id) REFERENCES nova.roles (id),
    CONSTRAINT role_permissions_permission_fk FOREIGN KEY (permission_id) REFERENCES nova.permissions (id)
);
CREATE INDEX role_permissions_permission_idx ON nova.role_permissions (permission_id);
COMMENT ON TABLE nova.role_permissions IS 'N–N: which permissions each business role has.';

CREATE TABLE nova.users (
    id                     bigint GENERATED ALWAYS AS IDENTITY,
    public_id              uuid         NOT NULL DEFAULT uuidv7(),
    email                  varchar(254) NOT NULL,
    phone                  varchar(15),
    password_hash          varchar(255) NOT NULL,
    full_name              varchar(120) NOT NULL,
    date_of_birth          date,
    status                 varchar(24)  NOT NULL DEFAULT 'PENDING_VERIFICATION',
    email_verified_at      timestamptz,
    failed_login_attempts  smallint     NOT NULL DEFAULT 0,
    locked_until           timestamptz,
    last_login_at          timestamptz,
    marketing_opt_in       boolean      NOT NULL DEFAULT false,
    created_at             timestamptz  NOT NULL DEFAULT now(),
    updated_at             timestamptz  NOT NULL DEFAULT now(),
    deleted_at             timestamptz,
    version                bigint       NOT NULL DEFAULT 0,
    CONSTRAINT users_pk PRIMARY KEY (id),
    CONSTRAINT users_public_id_uk UNIQUE (public_id),
    CONSTRAINT users_email_uk UNIQUE (email),
    CONSTRAINT users_email_lowercase_ck CHECK (email = lower(email)),
    CONSTRAINT users_email_format_ck CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    CONSTRAINT users_phone_format_ck CHECK (phone IS NULL OR phone ~ '^\+?[0-9]{9,14}$'),
    CONSTRAINT users_password_hash_ck CHECK (password_hash ~ '^\$(2[aby]|argon2id)\$'),
    CONSTRAINT users_status_ck CHECK (status IN ('PENDING_VERIFICATION', 'ACTIVE', 'LOCKED', 'DISABLED', 'DELETED')),
    CONSTRAINT users_deleted_consistency_ck CHECK ((status = 'DELETED') = (deleted_at IS NOT NULL)),
    CONSTRAINT users_failed_login_ck CHECK (failed_login_attempts BETWEEN 0 AND 100),
    CONSTRAINT users_dob_ck CHECK (date_of_birth IS NULL OR date_of_birth BETWEEN DATE '1900-01-01' AND DATE '2100-01-01')
);
CREATE UNIQUE INDEX users_phone_uk ON nova.users (phone) WHERE phone IS NOT NULL AND deleted_at IS NULL;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON nova.users
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.users IS 'Accounts of customers, staff and admins (one table; role decides). Lifecycle: PENDING_VERIFICATION → ACTIVE ↔ LOCKED/DISABLED → DELETED (soft delete + PII anonymisation, row kept for order history).';
COMMENT ON COLUMN nova.users.public_id IS 'UUIDv7 identifier safe to expose in APIs/JWT subject; the bigint id stays internal.';
COMMENT ON COLUMN nova.users.email IS 'Login identifier, stored lower-case (normalised by backend).';
COMMENT ON COLUMN nova.users.phone IS 'Vietnamese/international phone, digits with optional leading +.';
COMMENT ON COLUMN nova.users.password_hash IS 'BCrypt or Argon2id hash. Plaintext passwords are never stored (CHECK on hash prefix).';
COMMENT ON COLUMN nova.users.status IS 'PENDING_VERIFICATION | ACTIVE | LOCKED | DISABLED | DELETED.';
COMMENT ON COLUMN nova.users.locked_until IS 'Temporary lock after too many failed logins (brute-force protection).';
COMMENT ON COLUMN nova.users.version IS 'Optimistic-locking version (JPA @Version).';
COMMENT ON COLUMN nova.users.deleted_at IS 'Set when the account is deleted; PII is then anonymised by the backend.';

CREATE TABLE nova.user_roles (
    user_id    bigint      NOT NULL,
    role_id    bigint      NOT NULL,
    granted_at timestamptz NOT NULL DEFAULT now(),
    granted_by bigint,
    CONSTRAINT user_roles_pk PRIMARY KEY (user_id, role_id),
    CONSTRAINT user_roles_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT user_roles_role_fk FOREIGN KEY (role_id) REFERENCES nova.roles (id),
    CONSTRAINT user_roles_granted_by_fk FOREIGN KEY (granted_by) REFERENCES nova.users (id)
);
CREATE INDEX user_roles_role_idx ON nova.user_roles (role_id);
COMMENT ON TABLE nova.user_roles IS 'N–N: business roles assigned to each user.';

-- Vietnam uses a two-level administrative structure since 01.07.2025 (province → ward/commune).
CREATE TABLE nova.addresses (
    id             bigint GENERATED ALWAYS AS IDENTITY,
    user_id        bigint       NOT NULL,
    label          varchar(40),
    recipient_name varchar(120) NOT NULL,
    recipient_phone varchar(15) NOT NULL,
    province       varchar(80)  NOT NULL,
    ward           varchar(80)  NOT NULL,
    address_line   varchar(255) NOT NULL,
    is_default     boolean      NOT NULL DEFAULT false,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    deleted_at     timestamptz,
    CONSTRAINT addresses_pk PRIMARY KEY (id),
    CONSTRAINT addresses_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT addresses_phone_format_ck CHECK (recipient_phone ~ '^\+?[0-9]{9,14}$'),
    CONSTRAINT addresses_default_not_deleted_ck CHECK (NOT (is_default AND deleted_at IS NOT NULL))
);
CREATE INDEX addresses_user_idx ON nova.addresses (user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX addresses_one_default_per_user_uk ON nova.addresses (user_id) WHERE is_default AND deleted_at IS NULL;
CREATE TRIGGER addresses_set_updated_at BEFORE UPDATE ON nova.addresses
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.addresses IS 'Customer address book. Soft-deleted (deleted_at) so the UI hides it; orders keep their own snapshot, so editing/deleting never changes past orders.';
COMMENT ON COLUMN nova.addresses.province IS 'Province/city (cấp tỉnh), e.g. Thành phố Hồ Chí Minh.';
COMMENT ON COLUMN nova.addresses.ward IS 'Ward/commune (cấp xã/phường). No district level after the 2025 reform.';
COMMENT ON COLUMN nova.addresses.is_default IS 'At most one active default address per user (partial unique index).';

-- Refresh tokens: only a SHA-256 hash is stored; the raw token lives on the device.
CREATE TABLE nova.refresh_tokens (
    id           bigint GENERATED ALWAYS AS IDENTITY,
    user_id      bigint       NOT NULL,
    token_hash   bytea        NOT NULL,
    family_id    uuid         NOT NULL,
    device_label varchar(120),
    issued_at    timestamptz  NOT NULL DEFAULT now(),
    expires_at   timestamptz  NOT NULL,
    last_used_at timestamptz,
    revoked_at   timestamptz,
    revoke_reason varchar(32),
    CONSTRAINT refresh_tokens_pk PRIMARY KEY (id),
    CONSTRAINT refresh_tokens_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT refresh_tokens_hash_uk UNIQUE (token_hash),
    CONSTRAINT refresh_tokens_hash_len_ck CHECK (octet_length(token_hash) = 32),
    CONSTRAINT refresh_tokens_expiry_ck CHECK (expires_at > issued_at),
    CONSTRAINT refresh_tokens_revoke_ck CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
    CONSTRAINT refresh_tokens_revoke_reason_ck CHECK (revoke_reason IS NULL OR revoke_reason IN ('LOGOUT', 'ROTATED', 'REUSE_DETECTED', 'PASSWORD_CHANGED', 'ADMIN'))
);
CREATE INDEX refresh_tokens_user_active_idx ON nova.refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX refresh_tokens_family_idx ON nova.refresh_tokens (family_id);
COMMENT ON TABLE nova.refresh_tokens IS 'Login sessions (refresh-token rotation). Stores SHA-256 hash only. Expired/revoked rows may be purged after 30 days.';
COMMENT ON COLUMN nova.refresh_tokens.token_hash IS 'SHA-256 (32 bytes) of the opaque refresh token. Raw token never stored.';
COMMENT ON COLUMN nova.refresh_tokens.family_id IS 'Rotation family: reuse of a rotated token revokes the whole family.';

-- One-time tokens for email verification and password reset (hash only).
CREATE TABLE nova.account_tokens (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    user_id     bigint      NOT NULL,
    purpose     varchar(24) NOT NULL,
    token_hash  bytea       NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL,
    consumed_at timestamptz,
    CONSTRAINT account_tokens_pk PRIMARY KEY (id),
    CONSTRAINT account_tokens_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT account_tokens_hash_uk UNIQUE (token_hash),
    CONSTRAINT account_tokens_hash_len_ck CHECK (octet_length(token_hash) = 32),
    CONSTRAINT account_tokens_purpose_ck CHECK (purpose IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET')),
    CONSTRAINT account_tokens_expiry_ck CHECK (expires_at > created_at AND expires_at <= created_at + interval '7 days'),
    CONSTRAINT account_tokens_consumed_ck CHECK (consumed_at IS NULL OR consumed_at >= created_at)
);
CREATE INDEX account_tokens_user_purpose_idx ON nova.account_tokens (user_id, purpose) WHERE consumed_at IS NULL;
COMMENT ON TABLE nova.account_tokens IS 'Single-use tokens/OTP for email verification and password reset. Hash only; consumed_at makes them single-use. Purge after expiry.';
COMMENT ON COLUMN nova.account_tokens.token_hash IS 'SHA-256 of the token/OTP sent by email. Never store the usable value.';
