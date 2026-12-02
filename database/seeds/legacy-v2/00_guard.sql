-- =============================================================================
-- Seed guard: demo data is allowed ONLY in nova_dev and only into an empty database.
-- Re-running is done with scripts/seed-db.ps1 -Reset (recreate DB → migrate → seed),
-- which makes seeding reproducible and never duplicates rows.
-- =============================================================================
\set ON_ERROR_STOP on
DO $$
BEGIN
    IF current_database() NOT IN ('nova_dev', 'nova_upgrade_check', 'nova_api_test') THEN   -- upgrade_check = reproducibility check, api_test = Postman suite
        RAISE EXCEPTION 'Demo seeds may only run on nova_dev (current: %)', current_database();
    END IF;
    IF EXISTS (SELECT 1 FROM nova.users) THEN
        RAISE EXCEPTION '% already contains data.', current_database() USING HINT = 'Use scripts/seed-db.ps1 -Reset to rebuild it.';
    END IF;
END $$;
SELECT setseed(0.2026);   -- deterministic pseudo-random choices in later files (same session)
