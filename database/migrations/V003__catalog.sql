-- =============================================================================
-- V003 — Domain B: Product Catalog.
-- Product = what the customer browses. Variant (SKU) = what is priced, stocked and sold.
-- =============================================================================

CREATE TABLE nova.categories (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    parent_id   bigint,
    name        varchar(120) NOT NULL,
    slug        varchar(140) NOT NULL,
    description text,
    sort_order  integer      NOT NULL DEFAULT 0,
    status      varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT categories_pk PRIMARY KEY (id),
    CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id) REFERENCES nova.categories (id),
    CONSTRAINT categories_slug_uk UNIQUE (slug),
    CONSTRAINT categories_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT categories_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE')),
    CONSTRAINT categories_not_own_parent_ck CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX categories_parent_idx ON nova.categories (parent_id);
CREATE UNIQUE INDEX categories_sibling_name_uk ON nova.categories (coalesce(parent_id, 0), lower(name));
CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON nova.categories
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.categories IS 'Hierarchical product categories (adjacency list via parent_id). Deactivated (INACTIVE), not deleted, once products reference them.';
COMMENT ON COLUMN nova.categories.slug IS 'URL-friendly unique key, e.g. phu-kien-laptop.';

-- Cycle prevention: a category cannot become a descendant of itself (multi-row rule → trigger).
CREATE FUNCTION nova.trg_categories_no_cycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.parent_id IS NOT NULL AND EXISTS (
        WITH RECURSIVE ancestors AS (
            SELECT c.id, c.parent_id, 1 AS depth FROM nova.categories c WHERE c.id = NEW.parent_id
            UNION ALL
            SELECT c.id, c.parent_id, a.depth + 1 FROM nova.categories c JOIN ancestors a ON c.id = a.parent_id
            WHERE a.depth < 50
        )
        SELECT 1 FROM ancestors WHERE id = NEW.id
    ) THEN
        RAISE EXCEPTION 'BR-CAT-002: category % cannot be moved under its own descendant %', NEW.id, NEW.parent_id
            USING ERRCODE = 'check_violation', CONSTRAINT = 'categories_no_cycle';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER categories_no_cycle BEFORE UPDATE OF parent_id ON nova.categories
    FOR EACH ROW EXECUTE FUNCTION nova.trg_categories_no_cycle();

-- Brands are shared by accessories (Logitech-like) and devices (Apple, Samsung...).
CREATE TABLE nova.brands (
    id          bigint GENERATED ALWAYS AS IDENTITY,
    name        varchar(80)  NOT NULL,
    slug        varchar(100) NOT NULL,
    country     varchar(60),
    website_url varchar(255),
    status      varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at  timestamptz  NOT NULL DEFAULT now(),
    updated_at  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT brands_pk PRIMARY KEY (id),
    CONSTRAINT brands_slug_uk UNIQUE (slug),
    CONSTRAINT brands_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT brands_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE'))
);
CREATE UNIQUE INDEX brands_name_uk ON nova.brands (lower(name));
CREATE TRIGGER brands_set_updated_at BEFORE UPDATE ON nova.brands
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.brands IS 'Manufacturer brands of products sold by Nova and of customer devices (Nova Fit). Deactivated, not deleted.';

-- Warranty policy master data. Terms are COPIED into order_items at purchase (snapshot),
-- so editing a policy later never changes what an existing customer is entitled to.
CREATE TABLE nova.warranty_policies (
    id              bigint GENERATED ALWAYS AS IDENTITY,
    code            varchar(40)  NOT NULL,
    name            varchar(120) NOT NULL,
    provider        varchar(16)  NOT NULL,
    duration_months smallint     NOT NULL,
    terms           text         NOT NULL,
    status          varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT warranty_policies_pk PRIMARY KEY (id),
    CONSTRAINT warranty_policies_code_uk UNIQUE (code),
    CONSTRAINT warranty_policies_provider_ck CHECK (provider IN ('NOVA', 'MANUFACTURER', 'DISTRIBUTOR')),
    CONSTRAINT warranty_policies_duration_ck CHECK (duration_months BETWEEN 0 AND 60),
    CONSTRAINT warranty_policies_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE'))
);
CREATE TRIGGER warranty_policies_set_updated_at BEFORE UPDATE ON nova.warranty_policies
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.warranty_policies IS 'Warranty policy master data (who warrants, how long, conditions). Snapshotted into order_items at checkout.';
COMMENT ON COLUMN nova.warranty_policies.duration_months IS '0 = no warranty (only the legal return window applies).';

CREATE TABLE nova.products (
    id                 bigint GENERATED ALWAYS AS IDENTITY,
    category_id        bigint       NOT NULL,
    brand_id           bigint       NOT NULL,
    warranty_policy_id bigint,
    name               varchar(200) NOT NULL,
    slug               varchar(220) NOT NULL,
    short_description  varchar(500),
    description        text,
    specifications     jsonb        NOT NULL DEFAULT '{}'::jsonb,
    status             varchar(16)  NOT NULL DEFAULT 'DRAFT',
    published_at       timestamptz,
    created_at         timestamptz  NOT NULL DEFAULT now(),
    updated_at         timestamptz  NOT NULL DEFAULT now(),
    version            bigint       NOT NULL DEFAULT 0,
    CONSTRAINT products_pk PRIMARY KEY (id),
    CONSTRAINT products_category_fk FOREIGN KEY (category_id) REFERENCES nova.categories (id),
    CONSTRAINT products_brand_fk FOREIGN KEY (brand_id) REFERENCES nova.brands (id),
    CONSTRAINT products_warranty_policy_fk FOREIGN KEY (warranty_policy_id) REFERENCES nova.warranty_policies (id),
    CONSTRAINT products_slug_uk UNIQUE (slug),
    CONSTRAINT products_slug_format_ck CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT products_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED')),
    CONSTRAINT products_specifications_object_ck CHECK (jsonb_typeof(specifications) = 'object'),
    CONSTRAINT products_published_ck CHECK (status <> 'ACTIVE' OR published_at IS NOT NULL)
);
CREATE INDEX products_category_status_idx ON nova.products (category_id, status);
CREATE INDEX products_brand_idx ON nova.products (brand_id);
CREATE INDEX products_warranty_policy_idx ON nova.products (warranty_policy_id);
CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON nova.products
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.products IS 'Sellable product (what customers browse). Never hard-deleted once sold: DRAFT → ACTIVE ↔ INACTIVE → ARCHIVED.';
COMMENT ON COLUMN nova.products.specifications IS 'Flexible technical specs that differ per product type (JSON object), e.g. {"chuan_ket_noi":"USB-C","cong_suat_w":65}. Not used for joins/pricing/stock.';
COMMENT ON COLUMN nova.products.warranty_policy_id IS 'Default warranty policy for all variants of this product (NULL = no warranty).';

CREATE TABLE nova.product_variants (
    id               bigint GENERATED ALWAYS AS IDENTITY,
    product_id       bigint       NOT NULL,
    sku              varchar(64)  NOT NULL,
    variant_name     varchar(120) NOT NULL,
    option_values    jsonb        NOT NULL DEFAULT '{}'::jsonb,
    barcode          varchar(32),
    price            bigint       NOT NULL,
    compare_at_price bigint,
    cost_price       bigint       NOT NULL,
    weight_grams     integer,
    status           varchar(16)  NOT NULL DEFAULT 'ACTIVE',
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now(),
    version          bigint       NOT NULL DEFAULT 0,
    CONSTRAINT product_variants_pk PRIMARY KEY (id),
    CONSTRAINT product_variants_product_fk FOREIGN KEY (product_id) REFERENCES nova.products (id),
    CONSTRAINT product_variants_sku_uk UNIQUE (sku),
    CONSTRAINT product_variants_id_product_uk UNIQUE (id, product_id),
    CONSTRAINT product_variants_sku_format_ck CHECK (sku ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),
    CONSTRAINT product_variants_barcode_format_ck CHECK (barcode IS NULL OR barcode ~ '^[0-9A-Z]{6,32}$'),
    CONSTRAINT product_variants_price_ck CHECK (price > 0 AND price <= 1000000000),
    CONSTRAINT product_variants_compare_at_ck CHECK (compare_at_price IS NULL OR compare_at_price > price),
    CONSTRAINT product_variants_cost_ck CHECK (cost_price >= 0),
    CONSTRAINT product_variants_weight_ck CHECK (weight_grams IS NULL OR weight_grams > 0),
    CONSTRAINT product_variants_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
    CONSTRAINT product_variants_option_values_object_ck CHECK (jsonb_typeof(option_values) = 'object')
);
CREATE INDEX product_variants_product_idx ON nova.product_variants (product_id);
CREATE UNIQUE INDEX product_variants_barcode_uk ON nova.product_variants (barcode) WHERE barcode IS NOT NULL;
CREATE TRIGGER product_variants_set_updated_at BEFORE UPDATE ON nova.product_variants
    FOR EACH ROW EXECUTE FUNCTION nova.trg_set_updated_at();
COMMENT ON TABLE nova.product_variants IS 'SKU = unit of sale, price and stock. Never hard-deleted once ordered (ARCHIVED instead). Order lines keep their own snapshot.';
COMMENT ON COLUMN nova.product_variants.sku IS 'Unique stock keeping unit, upper-case with dashes, e.g. NOVA-K01-WHITE-RED.';
COMMENT ON COLUMN nova.product_variants.option_values IS 'Variant option values shown to the customer, e.g. {"mau":"Trắng","switch":"Red"}.';
COMMENT ON COLUMN nova.product_variants.barcode IS 'Optional EAN/UPC/internal barcode for scanning at the warehouse.';
COMMENT ON COLUMN nova.product_variants.price IS 'Current selling price, VND (integer đồng), VAT included.';
COMMENT ON COLUMN nova.product_variants.compare_at_price IS 'Optional "original" price shown struck-through; must be greater than price.';
COMMENT ON COLUMN nova.product_variants.cost_price IS 'Current standard unit cost, VND. Copied to order_items.unit_cost at checkout for gross-margin reports. Internal only.';

CREATE TABLE nova.product_images (
    id         bigint GENERATED ALWAYS AS IDENTITY,
    product_id bigint       NOT NULL,
    variant_id bigint,
    url        varchar(500) NOT NULL,
    alt_text   varchar(200) NOT NULL,
    sort_order integer      NOT NULL DEFAULT 0,
    is_primary boolean      NOT NULL DEFAULT false,
    created_at timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT product_images_pk PRIMARY KEY (id),
    CONSTRAINT product_images_product_fk FOREIGN KEY (product_id) REFERENCES nova.products (id),
    -- composite FK: an image attached to a variant must belong to the same product
    CONSTRAINT product_images_variant_fk FOREIGN KEY (variant_id, product_id) REFERENCES nova.product_variants (id, product_id),
    CONSTRAINT product_images_url_ck CHECK (url ~ '^(https://|/)')
);
CREATE INDEX product_images_product_idx ON nova.product_images (product_id, sort_order);
CREATE INDEX product_images_variant_idx ON nova.product_images (variant_id) WHERE variant_id IS NOT NULL;
CREATE UNIQUE INDEX product_images_one_primary_uk ON nova.product_images (product_id) WHERE is_primary;
COMMENT ON TABLE nova.product_images IS 'Product/variant images (URL only, files live in object storage/CDN). Hard delete allowed (orders keep image_url snapshot).';
COMMENT ON COLUMN nova.product_images.is_primary IS 'Thumbnail shown in listings; at most one per product.';
