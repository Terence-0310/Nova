-- =============================================================================
-- V030 — Least-privilege grants for the marketplace objects.
-- nova_app writes only through columns/tables listed here; balances, counters,
-- derived statuses, ledger and commission are written by SECURITY DEFINER triggers.
-- nova_readonly (reporting) does NOT see seller private data: tax code/contact,
-- verification references, costs, ledger, settlements, payouts.
-- =============================================================================

-- Functions created since V017 (owned by nova_owner).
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
GRANT USAGE ON ALL SEQUENCES IN SCHEMA nova TO nova_app;

-- ---------------------------------------------------------------- read access (app)
GRANT SELECT ON nova.sellers, nova.seller_verifications, nova.stores, nova.store_members,
                nova.product_listings, nova.listing_variants, nova.product_moderations, nova.inventories,
                nova.seller_orders, nova.order_address_snapshots, nova.payment_allocations,
                nova.commission_rules, nova.commission_records, nova.seller_ledger_entries,
                nova.settlements, nova.settlement_items, nova.payouts,
                nova.v_public_listing_variants
    TO nova_app;

-- ---------------------------------------------------------------- write access (app)
GRANT INSERT ON nova.sellers TO nova_app;
GRANT UPDATE (legal_name, business_type, tax_code, contact_email, contact_phone, status, approved_at, approved_by,
              suspended_at, status_reason, updated_at, version) ON nova.sellers TO nova_app;
GRANT INSERT ON nova.seller_verifications TO nova_app;
GRANT UPDATE (status, reviewed_by, reviewed_at, decision_reason) ON nova.seller_verifications TO nova_app;
GRANT INSERT ON nova.stores TO nova_app;
GRANT UPDATE (name, slug, description, logo_url, province, status, payout_hold_days, approved_at, approved_by,
              status_reason, updated_at, version) ON nova.stores TO nova_app;
GRANT INSERT ON nova.store_members TO nova_app;
GRANT UPDATE (role, status, can_manage_listings, can_manage_inventory, can_manage_orders, can_view_finance,
              can_manage_members, joined_at, updated_at, version) ON nova.store_members TO nova_app;

GRANT INSERT ON nova.product_listings TO nova_app;
GRANT UPDATE (title_override, store_description, warranty_policy_id, handling_days, moderation_status, listing_status,
              moderation_note, updated_at, version) ON nova.product_listings TO nova_app;
GRANT INSERT ON nova.listing_variants TO nova_app;
GRANT UPDATE (seller_sku, price_vnd, compare_at_price_vnd, cost_price_vnd, status, updated_at, version)
    ON nova.listing_variants TO nova_app;
-- product_moderations, inventories: SELECT only (trigger-written)

GRANT INSERT ON nova.seller_orders TO nova_app;
GRANT UPDATE (status, status_changed_at, cancel_reason_code, cancel_note, cancelled_by, updated_at, version)
    ON nova.seller_orders TO nova_app;
GRANT INSERT ON nova.order_address_snapshots TO nova_app;
REVOKE UPDATE (status, status_changed_at) ON nova.orders FROM nova_app;      -- parent status is derived
REVOKE UPDATE (recipient_name, recipient_phone, shipping_province, shipping_ward, shipping_address_line, customer_note,
               cancel_reason_code, cancel_note, cancelled_by) ON nova.orders FROM nova_app;
REVOKE INSERT ON nova.order_discounts FROM nova_app;                          -- P1 voucher model pending

GRANT INSERT ON nova.payment_allocations TO nova_app;                         -- created at checkout

GRANT INSERT, UPDATE ON nova.commission_rules TO nova_app;                    -- platform admin config
-- commission_records, seller_ledger_entries: SELECT only (posted by definer functions; adjustments via post_ledger_adjustment)
GRANT INSERT ON nova.settlements TO nova_app;
GRANT UPDATE (status, updated_at, version) ON nova.settlements TO nova_app;
GRANT INSERT, DELETE ON nova.settlement_items TO nova_app;
GRANT INSERT ON nova.payouts TO nova_app;
GRANT UPDATE (status, external_ref, processed_at, failure_message, updated_at) ON nova.payouts TO nova_app;

-- columns added by V021–V025 on existing tables
GRANT UPDATE (listing_variant_id) ON nova.purchase_receipt_items TO nova_app;
GRANT UPDATE (seller_order_id, store_id) ON nova.support_tickets TO nova_app;

-- ---------------------------------------------------------------- reporting role
-- default privileges (V017) gave nova_readonly table-wide SELECT on every new table: narrow it first
REVOKE SELECT ON nova.sellers, nova.listing_variants FROM nova_readonly;
GRANT SELECT ON nova.stores, nova.product_listings, nova.product_moderations, nova.inventories,
                nova.seller_orders, nova.order_address_snapshots, nova.payment_allocations,
                nova.commission_rules, nova.commission_records, nova.v_public_listing_variants
    TO nova_readonly;
GRANT SELECT (id, store_id, listing_id, product_id, product_variant_id, seller_sku, price_vnd, compare_at_price_vnd,
              status, created_at, updated_at, version) ON nova.listing_variants TO nova_readonly;
GRANT SELECT (id, seller_code, legal_name, business_type, status, is_platform_operated, approved_at, created_at)
    ON nova.sellers TO nova_readonly;
-- not granted to nova_readonly: seller_verifications, store_members, seller_ledger_entries, settlements,
-- settlement_items, payouts, sellers.tax_code/contact_*, listing_variants.cost_price_vnd
REVOKE SELECT ON nova.seller_ledger_entries, nova.settlements, nova.settlement_items, nova.payouts,
                 nova.seller_verifications, nova.store_members FROM nova_readonly;
