-- =============================================================================
-- DESTRUCTIVE: drops and recreates ONE disposable database (dev/test/perf/restore-check).
-- Called only by scripts that require an explicit switch (-Reset) or that own the DB
-- (test runner, performance runner, restore verification). Never for production.
--   psql -v dbname=nova_test -f recreate-database.sql   (nova_api_test = backend integration tests)
-- =============================================================================
\set ON_ERROR_STOP on
SELECT :'dbname' IN ('nova_dev', 'nova_test', 'nova_api_test', 'nova_perf', 'nova_restore_check', 'nova_upgrade_check') AS allowed \gset
\if :allowed
\else
  \echo 'Refusing to recreate database' :'dbname'
  \quit 3
\endif
DROP DATABASE IF EXISTS :"dbname" WITH (FORCE);
CREATE DATABASE :"dbname" OWNER nova_owner TEMPLATE template0 ENCODING 'UTF8';
REVOKE ALL ON DATABASE :"dbname" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"dbname" TO nova_migrator, nova_app, nova_readonly;
\connect :"dbname"
REVOKE ALL ON SCHEMA public FROM PUBLIC;
