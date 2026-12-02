-- =============================================================================
-- Marketplace demo seed guard (v3). Demo data only in nova_dev, only on top of the
-- upgraded schema, and only once (it ADDS marketplace data next to the v2 legacy
-- store data; it never overwrites or deletes existing rows).
-- =============================================================================
\set ON_ERROR_STOP on
DO $$
BEGIN
    IF current_database() NOT IN ('nova_dev', 'nova_upgrade_check', 'nova_api_test') THEN   -- upgrade_check = rehearsal copy, api_test = Postman suite
        RAISE EXCEPTION 'Demo seeds may only run on nova_dev (current: %)', current_database();
    END IF;
    IF to_regclass('nova.seller_ledger_entries') IS NULL THEN
        RAISE EXCEPTION 'Marketplace schema (V019+) not installed — run migrations first';
    END IF;
    IF EXISTS (SELECT 1 FROM nova.sellers WHERE NOT is_platform_operated) THEN
        RAISE EXCEPTION 'Marketplace demo data already present. Use scripts/seed-db.ps1 -Reset to rebuild nova_dev.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM nova.users WHERE email = 'admin@nova.example.com') THEN
        RAISE EXCEPTION 'Legacy v2 demo data missing (expected admin@nova.example.com). Use scripts/seed-db.ps1 -Reset.';
    END IF;
END $$;
SELECT setseed(0.3003);
