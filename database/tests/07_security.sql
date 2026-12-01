-- Database access control (least privilege). Statements run as the real runtime roles
-- through nova_test.try_as(role, sql), which returns the SQLSTATE ('42501' = permission denied).
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(17);

SELECT ok(NOT (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls FROM pg_roles WHERE rolname = 'nova_app'),
          'TC-SEC-001: application role is not superuser and cannot create roles/databases or bypass RLS');
SELECT ok(NOT (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'nova_owner'), 'TC-SEC-002: owner role cannot log in');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_database d, aclexplode(d.datacl) a
                      WHERE d.datname IN ('nova_dev', 'nova_test') AND a.grantee = 0),
          'TC-SEC-003: PUBLIC has no privilege on Nova databases');

SELECT is(nova_test.try_as('nova_app', $$CREATE TABLE nova.hack (id int)$$), '42501',
          'TC-SEC-004: app role cannot run DDL in schema nova');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.inventory_balances SET on_hand = 999$$), '42501',
          'TC-SEC-005: app role cannot write stock balances directly (only via ledger/reservations)');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.orders SET payment_status = 'PAID'$$), '42501',
          'TC-SEC-006: app role cannot set the derived payment_status');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.orders SET total_amount = 0$$), '42501',
          'TC-SEC-007: app role cannot change order amounts');
SELECT is(nova_test.try_as('nova_app', $$DELETE FROM nova.orders$$), '42501',
          'TC-SEC-008: app role cannot delete orders');
SELECT is(nova_test.try_as('nova_app', $$INSERT INTO nova.order_status_history (order_id, to_status, changed_at) VALUES (1, 'COMPLETED', now())$$),
          '42501', 'TC-SEC-009: app role cannot forge order history');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.vouchers SET used_count = 0$$), '42501',
          'TC-SEC-010: app role cannot reset voucher usage counters');
SELECT is(nova_test.try_as('nova_app', $$TRUNCATE nova.audit_logs$$), '42501',
          'TC-SEC-011: app role cannot truncate tables');
SELECT is(nova_test.try_as('nova_app', $$SELECT * FROM nova.flyway_schema_history$$), '42501',
          'TC-SEC-012: app role cannot read migration history');
SELECT is(nova_test.try_as('nova_app', $$SELECT nova_test.order1('cust.c@test.example.com', 'TST-MANY-01', 1)$$), 'OK',
          'TC-SEC-013: app role can perform a full checkout with its granted privileges');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.inventory_movements SET reason = 'x'$$), '42501',
          'TC-SEC-014: app role cannot edit the stock ledger');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT password_hash FROM nova.users$$), '42501',
          'TC-SEC-015: reporting role cannot read password hashes');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT email, full_name FROM nova.users$$), 'OK',
          'TC-SEC-016: reporting role can read non-secret user columns');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT * FROM nova.refresh_tokens$$), '42501',
          'TC-SEC-017: reporting role cannot read session tokens');

SELECT * FROM finish();
ROLLBACK;
