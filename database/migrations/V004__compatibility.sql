-- =============================================================================
-- V004 — Domain C: Nova Fit (device compatibility).
-- A verdict exists only when a staff member recorded it with a source.
-- No row for (variant, device) = UNKNOWN. Sharing a port standard is NOT a verdict.
-- =============================================================================

CREATE TABLE nova.device_types (
    id         bigint GENERATED ALWAYS AS IDENTITY,
    code       varchar(32) NOT NULL,
    name       varchar(80) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT device_types_pk PRIMARY KEY (id),
    CONSTRAINT device_types_code_uk UNIQUE (code),
    CONSTRAINT device_types_code_format_ck CHECK (code ~ '^[A-Z][A-Z_]*$')
);
COMMENT ON TABLE nova.device_types IS 'Kinds of customer devices: PHONE, TABLET, LAPTOP, ... Reference data.';

CREATE TABLE nova.device_models (
    id             bigint GENERATED ALWAYS AS IDENTITY,
    brand_id       bigint       NOT NULL,
    device_type_id bigint       NOT NULL,
    name           varchar(120) NOT NULL,
    model_code     varchar(60),
    release_year   smallint,
    specifications jsonb        NOT NULL DEFAULT '{}'::jsonb,
    status         varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT device_models_pk PRIMARY KEY (id),
    CONSTRAINT device_models_brand_fk FOREIGN KEY (brand_id) REFERENCES nova.brands (id),
    CONSTRAINT device_models_type_fk FOREIGN KEY (device_type_id) REFERENCES nova.device_types (id),
    CONSTRAINT device_models_brand_name_uk UNIQUE (brand_id, name),
    CONSTRAINT device_models_release_year_ck CHECK (release_year IS NULL OR release_year BETWEEN 2000 AND 2100),
    CONSTRAINT device_models_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT device_models_specifications_object_ck CHECK (jsonb_typeof(specifications) = 'object')
);
CREATE INDEX device_models_type_idx ON nova.device_models (device_type_id);
CREATE INDEX device_models_search_idx ON nova.device_models USING gin (nova.f_search_key(name) nova.gin_trgm_ops);
CREATE TRIGGER device_models_set_updated_at BEFORE UPDATE ON nova.device_models
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.device_models IS 'Customer devices Nova knows about (e.g. MacBook Air M2 13"). Customers pick one to check compatibility.';
COMMENT ON COLUMN nova.device_models.specifications IS 'Flexible device facts (screen size, OS, max charging W...). Informational only.';

-- Interface/standard vocabulary: ports, wireless, charging, OS, physical size.
CREATE TABLE nova.compatibility_standards (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    code        varchar(40)  NOT NULL,
    name        varchar(120) NOT NULL,
    kind        varchar(16)  NOT NULL,
    description text,
    created_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT compatibility_standards_pk PRIMARY KEY (id),
    CONSTRAINT compatibility_standards_code_uk UNIQUE (code),
    CONSTRAINT compatibility_standards_code_format_ck CHECK (code ~ '^[A-Z0-9][A-Z0-9_]*$'),
    CONSTRAINT compatibility_standards_kind_ck CHECK (kind IN ('PORT', 'WIRELESS', 'CHARGING', 'OS', 'SIZE'))
);
COMMENT ON TABLE nova.compatibility_standards IS 'Standards used to describe devices and accessories (USB_C, HDMI_2_0, BLUETOOTH_5, USB_PD, MACOS...). Helps staff find candidates; never a verdict by itself.';

CREATE TABLE nova.device_model_standards (
    device_model_id bigint NOT NULL,
    standard_id     bigint NOT NULL,
    detail          varchar(200),
    CONSTRAINT device_model_standards_pk PRIMARY KEY (device_model_id, standard_id),
    CONSTRAINT device_model_standards_device_fk FOREIGN KEY (device_model_id) REFERENCES nova.device_models (id),
    CONSTRAINT device_model_standards_standard_fk FOREIGN KEY (standard_id) REFERENCES nova.compatibility_standards (id)
);
CREATE INDEX device_model_standards_standard_idx ON nova.device_model_standards (standard_id);
COMMENT ON TABLE nova.device_model_standards IS 'N–N: standards a device model supports (e.g. MacBook Air M2 → USB_C, USB_PD). detail = e.g. "2 cổng, sạc tối đa 70W".';

CREATE TABLE nova.variant_standards (
    variant_id  bigint NOT NULL,
    standard_id bigint NOT NULL,
    detail      varchar(200),
    CONSTRAINT variant_standards_pk PRIMARY KEY (variant_id, standard_id),
    CONSTRAINT variant_standards_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT variant_standards_standard_fk FOREIGN KEY (standard_id) REFERENCES nova.compatibility_standards (id)
);
CREATE INDEX variant_standards_standard_idx ON nova.variant_standards (standard_id);
COMMENT ON TABLE nova.variant_standards IS 'N–N: standards an accessory SKU uses (e.g. hub → USB_C, HDMI_2_0).';

-- The verdict table. Status UNKNOWN is never stored: it is the absence of a row.
CREATE TABLE nova.variant_compatibilities (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    variant_id      bigint       NOT NULL,
    device_model_id bigint       NOT NULL,
    status          varchar(24)  NOT NULL,
    conditions      text,
    source_type     varchar(24)  NOT NULL,
    source_url      varchar(500),
    source_note     text,
    verified_by     bigint       NOT NULL,
    verified_at     timestamptz  NOT NULL,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    version         bigint       NOT NULL DEFAULT 0,
    CONSTRAINT variant_compatibilities_pk PRIMARY KEY (id),
    CONSTRAINT variant_compatibilities_variant_fk FOREIGN KEY (variant_id) REFERENCES nova.product_variants (id),
    CONSTRAINT variant_compatibilities_device_fk FOREIGN KEY (device_model_id) REFERENCES nova.device_models (id),
    CONSTRAINT variant_compatibilities_verified_by_fk FOREIGN KEY (verified_by) REFERENCES nova.users (id),
    CONSTRAINT variant_compatibilities_pair_uk UNIQUE (variant_id, device_model_id),
    CONSTRAINT variant_compatibilities_status_ck CHECK (status IN ('VERIFIED_COMPATIBLE', 'CONDITIONAL_COMPATIBLE', 'NOT_COMPATIBLE')),
    CONSTRAINT variant_compatibilities_source_type_ck CHECK (source_type IN ('MANUFACTURER_DOC', 'STAFF_TEST', 'SUPPLIER_INFO', 'ILLUSTRATIVE')),
    -- conditional / not-compatible verdicts must explain why
    -- (coalesce: a CHECK that evaluates to NULL would silently pass)
    CONSTRAINT variant_compatibilities_conditions_ck CHECK (status = 'VERIFIED_COMPATIBLE' OR coalesce(length(btrim(conditions)), 0) > 0),
    -- every verdict needs a traceable source
    CONSTRAINT variant_compatibilities_source_ck CHECK (source_url IS NOT NULL OR coalesce(length(btrim(source_note)), 0) > 0),
    CONSTRAINT variant_compatibilities_source_url_ck CHECK (source_url IS NULL OR source_url ~ '^https?://')
);
CREATE INDEX variant_compatibilities_device_status_idx ON nova.variant_compatibilities (device_model_id, status);
CREATE INDEX variant_compatibilities_verified_by_idx ON nova.variant_compatibilities (verified_by);
CREATE TRIGGER variant_compatibilities_set_updated_at BEFORE UPDATE ON nova.variant_compatibilities
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.variant_compatibilities IS 'Nova Fit verdicts: SKU × device model → VERIFIED_COMPATIBLE / CONDITIONAL_COMPATIBLE / NOT_COMPATIBLE with source and verifier. Missing row = UNKNOWN (never claim compatibility). Rows are re-verified, not deleted.';
COMMENT ON COLUMN nova.variant_compatibilities.conditions IS 'Required unless VERIFIED_COMPATIBLE, e.g. "Sạc được nhưng chậm hơn sạc gốc (tối đa 30W)".';
COMMENT ON COLUMN nova.variant_compatibilities.source_type IS 'MANUFACTURER_DOC | STAFF_TEST | SUPPLIER_INFO | ILLUSTRATIVE (demo data only — must never be shown as verified in production).';
COMMENT ON COLUMN nova.variant_compatibilities.verified_at IS 'When the verdict was last checked; stale verdicts can be re-reviewed.';

CREATE TABLE nova.customer_devices (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    user_id         bigint      NOT NULL,
    device_model_id bigint      NOT NULL,
    nickname        varchar(60),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT customer_devices_pk PRIMARY KEY (id),
    CONSTRAINT customer_devices_user_fk FOREIGN KEY (user_id) REFERENCES nova.users (id),
    CONSTRAINT customer_devices_device_fk FOREIGN KEY (device_model_id) REFERENCES nova.device_models (id),
    CONSTRAINT customer_devices_user_device_uk UNIQUE (user_id, device_model_id)
);
CREATE INDEX customer_devices_device_idx ON nova.customer_devices (device_model_id);
COMMENT ON TABLE nova.customer_devices IS '"My devices" saved by a customer for quick compatibility filtering. Hard delete allowed (personal preference data).';
