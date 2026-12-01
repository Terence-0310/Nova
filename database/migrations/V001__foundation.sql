-- =============================================================================
-- V001 — Foundation: extensions and shared helper functions.
-- Runs as nova_owner (Flyway initSql: SET ROLE nova_owner). Schema `nova` is
-- created by Flyway (FLYWAY_SCHEMAS=nova).
-- =============================================================================

COMMENT ON SCHEMA nova IS 'Nova e-commerce (B2C single vendor). All application objects live here; owner = nova_owner.';

-- pg_trgm : trigram GIN index for "contains" search on product names (ILIKE '%...%').
-- unaccent: search without Vietnamese diacritics ("ban phim" finds "Bàn phím").
-- Both are trusted extensions (PG13+), so the database owner can create them without superuser.
CREATE EXTENSION pg_trgm  WITH SCHEMA nova;
CREATE EXTENSION unaccent WITH SCHEMA nova;

-- unaccent() is STABLE (it depends on search_path), so it cannot be used in an index.
-- This wrapper pins the dictionary explicitly, which makes it safe to declare IMMUTABLE.
CREATE FUNCTION nova.f_unaccent(input text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT nova.unaccent('nova.unaccent'::regdictionary, input) $$;
COMMENT ON FUNCTION nova.f_unaccent(text) IS 'Immutable unaccent wrapper used by search indexes: lower(f_unaccent(x)).';

-- Normalised search key: lower-case, no diacritics, đ → d.
CREATE FUNCTION nova.f_search_key(input text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT lower(nova.f_unaccent(replace(replace(input, 'đ', 'd'), 'Đ', 'D'))) $$;
COMMENT ON FUNCTION nova.f_search_key(text) IS 'Search normalisation: lower + unaccent + đ→d. Use the same function in queries and indexes.';

-- Generic updated_at maintenance (BEFORE UPDATE trigger).
CREATE FUNCTION nova.trg_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
COMMENT ON FUNCTION nova.trg_set_updated_at() IS 'BEFORE UPDATE trigger: sets updated_at = now().';

-- Generic guard for append-only tables (ledgers, history, audit).
CREATE FUNCTION nova.trg_forbid_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'BR-SYS-001: % is append-only; % is not allowed', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_append_only';
END;
$$;
COMMENT ON FUNCTION nova.trg_forbid_change() IS 'BEFORE UPDATE/DELETE trigger for append-only tables. Raises check_violation (constraint <table>_append_only).';

-- Business document codes: <PREFIX>-<YYMMDD in Asia/Ho_Chi_Minh>-<6-digit sequence>.
-- The date part is for humans; uniqueness comes from the sequence + UNIQUE constraint.
CREATE FUNCTION nova.make_document_code(prefix text, seq_value bigint)
RETURNS text
LANGUAGE sql STABLE
AS $$
    SELECT prefix || '-' || to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYMMDD') || '-' || lpad(seq_value::text, 6, '0')
$$;
COMMENT ON FUNCTION nova.make_document_code(text, bigint) IS 'Builds public business codes such as ORD-261202-000123. Used as column DEFAULT.';

-- Reads the acting user id that the backend sets per transaction:
--   SET LOCAL nova.actor_user_id = '42';
-- Returns NULL when not set (system / migration / job).
CREATE FUNCTION nova.current_actor_id()
RETURNS bigint
LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('nova.actor_user_id', true), '')::bigint $$;
COMMENT ON FUNCTION nova.current_actor_id() IS 'Acting user for history/audit rows, from SET LOCAL nova.actor_user_id. NULL = system.';
