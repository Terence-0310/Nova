-- Database-level least privilege for the marketplace (runtime role nova_app, reporting role nova_readonly).
-- API authorization (Spring Security + store scoping) is NOT testable here: Phase 02.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(20);

SELECT ok(NOT (SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls FROM pg_roles WHERE rolname = 'nova_app'),
          'TC-SEC-001: application role is not superuser and cannot bypass RLS');
SELECT ok(NOT (SELECT rolcanlogin FROM pg_roles WHERE rolname = 'nova_owner'), 'TC-SEC-002: owner role cannot log in');
SELECT ok(NOT EXISTS (SELECT 1 FROM pg_database d, aclexplode(d.datacl) a WHERE d.datname LIKE 'nova%' AND a.grantee = 0),
          'TC-SEC-003: PUBLIC has no privilege on Nova databases');
SELECT is(nova_test.try_as('nova_app', $$CREATE TABLE nova.hack (id int)$$), '42501', 'TC-SEC-004: app role cannot run DDL');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.inventories SET on_hand = 999$$), '42501',
          'TC-SEC-005: app role cannot write store stock directly (only via ledger/reservations)');
SELECT is(nova_test.try_as('nova_app', $$INSERT INTO nova.seller_ledger_entries (store_id, entry_type, signed_amount, event_key, description, available_at, created_by) VALUES (1, 'ADJUSTMENT', 1, 'h', 'h', now(), 1)$$),
          '42501', 'TC-SEC-006: app role cannot write the seller ledger directly');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.commission_records SET fee_amount = 0$$), '42501',
          'TC-SEC-007: app role cannot alter commission snapshots');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.seller_orders SET total_amount = 0$$), '42501',
          'TC-SEC-008: app role cannot change seller order money');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.orders SET status = 'COMPLETED'$$), '42501',
          'TC-SEC-009: app role cannot set the derived parent order status');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.payment_allocations SET refunded_amount = 0$$), '42501',
          'TC-SEC-010: app role cannot reset refund counters');
SELECT is(nova_test.try_as('nova_app', $$UPDATE nova.settlements SET paid_amount = 0$$), '42501',
          'TC-SEC-011: app role cannot reset payout counters');
SELECT is(nova_test.try_as('nova_app', $$DELETE FROM nova.seller_orders$$), '42501', 'TC-SEC-012: app role cannot delete seller orders');
SELECT is(nova_test.try_as('nova_app', $$INSERT INTO nova.order_discounts (order_id, voucher_id, target, voucher_code, amount) VALUES (1, 1, 'MERCHANDISE', 'X', 1)$$),
          '42501', 'TC-SEC-013: P1 vouchers are closed for marketplace checkouts');
SELECT is(nova_test.try_as('nova_app', $$SELECT nova_test.buy('cust.c@test.example.com', 'COD', 'shop-a', 'SKU-2', '1', 'shop-b', 'SKU-1', '1')$$), 'OK',
          'TC-SEC-014: app role can perform a full multi-store checkout with its grants');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT signed_amount FROM nova.seller_ledger_entries$$), '42501',
          'TC-SEC-015: reporting role cannot read seller ledgers');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT amount FROM nova.payouts$$), '42501', 'TC-SEC-016: reporting role cannot read payouts');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT document_reference FROM nova.seller_verifications$$), '42501',
          'TC-SEC-017: reporting role cannot read seller verification data');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT cost_price_vnd FROM nova.listing_variants$$), '42501',
          'TC-SEC-018: reporting role cannot read store cost prices');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT tax_code, contact_email FROM nova.sellers$$), '42501',
          'TC-SEC-019: reporting role cannot read seller tax/contact data');
SELECT is(nova_test.try_as('nova_readonly', $$SELECT seller_sku, price_vnd FROM nova.listing_variants$$), 'OK',
          'TC-SEC-020: reporting role reads public offer data');

SELECT * FROM finish();
ROLLBACK;
