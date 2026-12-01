-- Flyway callback (runs on every connection Flyway opens, before any migration).
-- Migrations execute as the NOLOGIN owner role, so every object is owned by nova_owner
-- and the login role nova_migrator keeps no privileges of its own.
SET ROLE nova_owner;
