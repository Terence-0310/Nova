-- =============================================================================
-- V017 — Least-privilege grants for runtime roles (created by bootstrap-cluster.sql).
--   nova_app      : DML whitelisted per table/column; no DDL, no TRUNCATE,
--                   no direct writes to balances, history or derived columns.
--   nova_readonly : SELECT, but no password hashes or token tables.
-- RULE for future migrations: every new table must get explicit grants here-style
-- in the same migration (default privileges only cover nova_readonly SELECT).
-- =============================================================================

REVOKE ALL ON SCHEMA nova FROM PUBLIC;
GRANT USAGE ON SCHEMA nova TO nova_app, nova_readonly;

REVOKE ALL ON ALL TABLES    IN SCHEMA nova FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA nova FROM PUBLIC;
-- Functions owned by nova_owner (extension functions of pg_trgm/unaccent belong to the
-- bootstrap superuser and stay executable by PUBLIC; they only compute text similarity).
-- Helpers and trigger internals are safe to execute for the app.
DO $$
DECLARE
    f regprocedure;
BEGIN
    FOR f IN SELECT p.oid::regprocedure FROM pg_proc p
             WHERE p.pronamespace = 'nova'::regnamespace AND pg_get_userbyid(p.proowner) = 'nova_owner'
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO nova_app', f);
    END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION nova.f_unaccent(text), nova.f_search_key(text) TO nova_readonly;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA nova TO nova_app;

-- ---------------------------------------------------------------- read access
GRANT SELECT ON ALL TABLES IN SCHEMA nova TO nova_app;
REVOKE SELECT ON nova.flyway_schema_history FROM nova_app;

GRANT SELECT ON ALL TABLES IN SCHEMA nova TO nova_readonly;
REVOKE SELECT ON nova.users, nova.refresh_tokens, nova.account_tokens FROM nova_readonly;
GRANT SELECT (id, public_id, email, phone, full_name, date_of_birth, status, email_verified_at,
              failed_login_attempts, locked_until, last_login_at, marketing_opt_in,
              created_at, updated_at, deleted_at, version)
    ON nova.users TO nova_readonly;

-- ---------------------------------------------------------------- identity
GRANT INSERT ON nova.users TO nova_app;
GRANT UPDATE (email, phone, password_hash, full_name, date_of_birth, status, email_verified_at,
              failed_login_attempts, locked_until, last_login_at, marketing_opt_in,
              updated_at, deleted_at, version)
    ON nova.users TO nova_app;                                   -- no DELETE: soft delete + anonymise
GRANT INSERT, DELETE ON nova.user_roles TO nova_app;
GRANT INSERT ON nova.addresses TO nova_app;
GRANT UPDATE (label, recipient_name, recipient_phone, province, ward, address_line, is_default, updated_at, deleted_at)
    ON nova.addresses TO nova_app;
GRANT INSERT, DELETE ON nova.refresh_tokens TO nova_app;
GRANT UPDATE (last_used_at, revoked_at, revoke_reason) ON nova.refresh_tokens TO nova_app;
GRANT INSERT, DELETE ON nova.account_tokens TO nova_app;
GRANT UPDATE (consumed_at) ON nova.account_tokens TO nova_app;

-- ---------------------------------------------------------------- catalog
GRANT INSERT, UPDATE ON nova.categories, nova.brands, nova.warranty_policies, nova.products TO nova_app;
GRANT INSERT ON nova.product_variants TO nova_app;
GRANT UPDATE (variant_name, option_values, barcode, price, compare_at_price, cost_price, weight_grams,
              status, updated_at, version)
    ON nova.product_variants TO nova_app;                        -- sku/product_id are immutable
GRANT INSERT, UPDATE, DELETE ON nova.product_images TO nova_app;

-- ---------------------------------------------------------------- Nova Fit
GRANT INSERT, UPDATE ON nova.device_types, nova.device_models, nova.compatibility_standards,
                        nova.variant_compatibilities TO nova_app;
GRANT INSERT, DELETE ON nova.device_model_standards, nova.variant_standards, nova.customer_devices TO nova_app;
GRANT UPDATE (nickname) ON nova.customer_devices TO nova_app;

-- ---------------------------------------------------------------- inventory
GRANT INSERT, UPDATE ON nova.warehouses TO nova_app;
-- inventory_balances: SELECT only (changed exclusively by SECURITY DEFINER triggers)
GRANT INSERT ON nova.inventory_movements TO nova_app;            -- append-only ledger
GRANT INSERT ON nova.purchase_receipts TO nova_app;
GRANT UPDATE (supplier_name, supplier_invoice_no, status, received_at, posted_at, posted_by, note, updated_at)
    ON nova.purchase_receipts TO nova_app;
GRANT INSERT, UPDATE, DELETE ON nova.purchase_receipt_items TO nova_app;  -- frozen by trigger once posted
GRANT INSERT ON nova.inventory_reservations TO nova_app;
GRANT UPDATE (status, released_at, consumed_at, release_reason) ON nova.inventory_reservations TO nova_app;

-- ---------------------------------------------------------------- cart
GRANT INSERT, UPDATE, DELETE ON nova.carts, nova.cart_items TO nova_app;
GRANT INSERT, DELETE ON nova.wishlist_items TO nova_app;

-- ---------------------------------------------------------------- promotions
GRANT INSERT ON nova.vouchers TO nova_app;
GRANT UPDATE (name, description, discount_value, max_discount_amount, min_order_amount, starts_at, ends_at,
              usage_limit_total, usage_limit_per_user, status, updated_at, version)
    ON nova.vouchers TO nova_app;                                -- used_count is trigger-maintained

-- ---------------------------------------------------------------- orders
GRANT INSERT ON nova.orders TO nova_app;
GRANT UPDATE (status, status_changed_at, recipient_name, recipient_phone, shipping_province, shipping_ward,
              shipping_address_line, customer_note, cancel_reason_code, cancel_note, cancelled_by,
              updated_at, version)
    ON nova.orders TO nova_app;                                  -- payment_status/amounts/milestones: not writable
GRANT INSERT ON nova.order_items TO nova_app;                    -- immutable snapshot
GRANT INSERT ON nova.order_discounts TO nova_app;
-- order_status_history / order_status_transitions: SELECT only

-- ---------------------------------------------------------------- payments
GRANT INSERT ON nova.payments TO nova_app;
GRANT UPDATE (status, provider_reference, failure_code, failure_message, succeeded_at, failed_at, expires_at,
              updated_at, version)
    ON nova.payments TO nova_app;                                -- refunded_amount is trigger-maintained
GRANT INSERT ON nova.payment_events TO nova_app;
GRANT UPDATE (payment_id, processing_status, processing_error, processed_at) ON nova.payment_events TO nova_app;
GRANT INSERT ON nova.refunds TO nova_app;
GRANT UPDATE (status, provider_reference, processed_at, failure_message, updated_at, version) ON nova.refunds TO nova_app;

-- ---------------------------------------------------------------- shipping
GRANT INSERT, UPDATE ON nova.shipping_providers TO nova_app;
GRANT INSERT ON nova.shipments TO nova_app;
GRANT UPDATE (tracking_number, status, carrier_fee, cod_amount, picked_up_at, delivered_at, failed_at,
              returned_at, failure_reason, updated_at, version)
    ON nova.shipments TO nova_app;
GRANT INSERT ON nova.shipment_events TO nova_app;

-- ---------------------------------------------------------------- Nova Picks
GRANT INSERT, UPDATE ON nova.usage_scenarios, nova.bundles TO nova_app;
GRANT INSERT, UPDATE, DELETE ON nova.collections, nova.collection_items, nova.bundle_items TO nova_app;

-- ---------------------------------------------------------------- Nova Care
GRANT INSERT ON nova.support_tickets TO nova_app;
GRANT UPDATE (category, subject, status, priority, assigned_to, due_at, resolved_at, closed_at, updated_at, version)
    ON nova.support_tickets TO nova_app;
GRANT INSERT ON nova.support_ticket_messages TO nova_app;
GRANT UPDATE (status, void_reason) ON nova.warranty_records TO nova_app;  -- created by trigger at delivery
GRANT INSERT ON nova.warranty_claims, nova.return_requests, nova.return_request_items TO nova_app;
GRANT UPDATE (status, resolution, resolution_note, decided_at, completed_at, updated_at, version)
    ON nova.warranty_claims TO nova_app;
GRANT UPDATE (status, resolution, staff_note, customer_note, decided_at, received_at, completed_at, updated_at, version)
    ON nova.return_requests TO nova_app;
GRANT UPDATE (item_condition, restock_decision) ON nova.return_request_items TO nova_app;

-- ---------------------------------------------------------------- reviews, notifications, audit
GRANT INSERT, DELETE ON nova.product_reviews TO nova_app;
GRANT UPDATE (rating, title, content, status, moderated_by, moderated_at, moderation_note, updated_at, version)
    ON nova.product_reviews TO nova_app;
GRANT INSERT, DELETE ON nova.notifications TO nova_app;
GRANT UPDATE (read_at) ON nova.notifications TO nova_app;
GRANT INSERT ON nova.audit_logs TO nova_app;                     -- append-only

-- ---------------------------------------------------------------- future objects
ALTER DEFAULT PRIVILEGES FOR ROLE nova_owner IN SCHEMA nova GRANT SELECT ON TABLES TO nova_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE nova_owner IN SCHEMA nova GRANT USAGE ON SEQUENCES TO nova_app;
ALTER DEFAULT PRIVILEGES FOR ROLE nova_owner IN SCHEMA nova REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE nova_owner IN SCHEMA nova GRANT EXECUTE ON FUNCTIONS TO nova_app;
