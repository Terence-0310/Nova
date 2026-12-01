-- =============================================================================
-- Nova — cluster bootstrap (roles + databases). Idempotent; safe to re-run.
-- Executed by scripts/setup-db.ps1 as the cluster superuser, BEFORE Flyway.
-- Passwords are read from environment variables (forwarded from .env with
-- `docker exec -e NAME`), so they never appear on a command line or in this file.
--
-- Database roles (technical) are NOT the same as business roles (CUSTOMER/STAFF/ADMIN):
--   nova_owner     NOLOGIN  owns schema `nova` and every object in it
--   nova_migrator  LOGIN    used by Flyway; gains DDL rights only via SET ROLE nova_owner
--   nova_app       LOGIN    Spring Boot runtime; DML on whitelisted tables, no DDL
--   nova_readonly  LOGIN    reporting / BI; SELECT only
-- =============================================================================
\set ON_ERROR_STOP on
\getenv migrator_pw NOVA_MIGRATOR_PASSWORD
\getenv app_pw NOVA_APP_PASSWORD
\getenv readonly_pw NOVA_READONLY_PASSWORD
SELECT (:'migrator_pw' = '' OR :'app_pw' = '' OR :'readonly_pw' = '') AS missing_pw \gset
\if :missing_pw
  \echo 'ERROR: NOVA_*_PASSWORD environment variables are not set.'
  \quit 3
\endif

SELECT format('CREATE ROLE nova_owner NOLOGIN')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nova_owner') \gexec
SELECT format('CREATE ROLE nova_migrator LOGIN')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nova_migrator') \gexec
SELECT format('CREATE ROLE nova_app LOGIN')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nova_app') \gexec
SELECT format('CREATE ROLE nova_readonly LOGIN')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nova_readonly') \gexec

-- Least privilege attributes (re-asserted on every run).
ALTER ROLE nova_owner    NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOLOGIN;
ALTER ROLE nova_migrator NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS LOGIN NOINHERIT;
ALTER ROLE nova_app      NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS LOGIN CONNECTION LIMIT 50;
ALTER ROLE nova_readonly NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS LOGIN CONNECTION LIMIT 10;

ALTER ROLE nova_migrator PASSWORD :'migrator_pw';
ALTER ROLE nova_app      PASSWORD :'app_pw';
ALTER ROLE nova_readonly PASSWORD :'readonly_pw';

-- Migrator may SET ROLE nova_owner (NOINHERIT: owner rights are not active by default).
GRANT nova_owner TO nova_migrator WITH INHERIT FALSE, SET TRUE;

-- Safety nets for the runtime roles.
ALTER ROLE nova_app      SET search_path = nova;
ALTER ROLE nova_app      SET statement_timeout = '15s';
ALTER ROLE nova_app      SET lock_timeout = '5s';
ALTER ROLE nova_app      SET idle_in_transaction_session_timeout = '60s';
ALTER ROLE nova_readonly SET search_path = nova;
ALTER ROLE nova_readonly SET default_transaction_read_only = on;
ALTER ROLE nova_readonly SET statement_timeout = '60s';

-- Databases (development + automated test). Production is provisioned separately.
SELECT 'CREATE DATABASE nova_dev OWNER nova_owner TEMPLATE template0 ENCODING ''UTF8'''
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'nova_dev') \gexec
SELECT 'CREATE DATABASE nova_test OWNER nova_owner TEMPLATE template0 ENCODING ''UTF8'''
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'nova_test') \gexec

REVOKE ALL ON DATABASE nova_dev  FROM PUBLIC;
REVOKE ALL ON DATABASE nova_test FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE nova_dev  TO nova_migrator, nova_app, nova_readonly;
GRANT CONNECT, TEMPORARY ON DATABASE nova_test TO nova_migrator, nova_app, nova_readonly;

-- Inside each database: lock down the `public` schema (PG15+ already revokes CREATE).
\connect nova_dev
REVOKE ALL ON SCHEMA public FROM PUBLIC;
\connect nova_test
REVOKE ALL ON SCHEMA public FROM PUBLIC;
