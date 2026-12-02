-- Schema validation (v3): structure, naming, money/time types, FK indexes, ownership, migrations.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(16);

SELECT tables_are('nova', ARRAY[
    'flyway_schema_history',
    'roles', 'permissions', 'role_permissions', 'users', 'user_roles', 'addresses', 'refresh_tokens', 'account_tokens',
    'sellers', 'seller_verifications', 'stores', 'store_members',
    'categories', 'brands', 'warranty_policies', 'products', 'product_variants', 'product_images',
    'product_listings', 'listing_variants', 'product_moderations',
    'device_types', 'device_models', 'compatibility_standards', 'device_model_standards', 'variant_standards',
    'variant_compatibilities', 'customer_devices',
    'warehouses', 'inventories', 'inventory_balances', 'purchase_receipts', 'purchase_receipt_items',
    'inventory_movements', 'inventory_reservations',
    'carts', 'cart_items', 'wishlist_items',
    'vouchers', 'orders', 'seller_orders', 'order_address_snapshots', 'order_status_transitions', 'order_status_history',
    'order_items', 'order_discounts',
    'payments', 'payment_allocations', 'payment_events', 'refunds',
    'commission_rules', 'commission_records', 'seller_ledger_entries', 'settlements', 'settlement_items', 'payouts',
    'shipping_providers', 'shipments', 'shipment_events',
    'usage_scenarios', 'collections', 'collection_items', 'bundles', 'bundle_items',
    'support_tickets', 'support_ticket_messages', 'warranty_records', 'warranty_claims', 'return_requests',
    'return_request_items', 'product_reviews', 'notifications', 'audit_logs'],
    'TC-SCH-001: schema nova contains exactly the designed v3 tables (73 + Flyway history)');

SELECT is((SELECT count(*)::int FROM pg_class c WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind = 'r'
           AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'p')),
          0, 'TC-SCH-002: every table has a primary key');
SELECT is((SELECT count(*)::int FROM information_schema.columns JOIN information_schema.tables USING (table_schema, table_name)
           WHERE table_schema = 'nova' AND table_type = 'BASE TABLE' AND data_type IN ('real', 'double precision', 'money', 'numeric')),
          0, 'TC-SCH-003: no FLOAT/REAL/DOUBLE/MONEY/NUMERIC column (money is bigint VND)');
SELECT is((SELECT count(*)::int FROM information_schema.columns
           WHERE table_schema = 'nova' AND table_name <> 'flyway_schema_history' AND data_type = 'timestamp without time zone'),
          0, 'TC-SCH-004: every timestamp column is timestamptz');
SELECT is((SELECT count(*)::int FROM information_schema.columns c
           JOIN information_schema.tables t USING (table_schema, table_name)
           WHERE c.table_schema = 'nova' AND t.table_type = 'BASE TABLE' AND c.table_name <> 'flyway_schema_history'
             AND (c.column_name ~ '(amount|price|_cost|cost_price|_fee|_vnd)$' OR c.column_name IN ('unit_cost', 'carrier_fee', 'signed_amount'))
             AND c.data_type <> 'bigint'),
          0, 'TC-SCH-005: all money columns (incl. price_vnd, signed_amount, fee_amount) are bigint');
SELECT is((SELECT array_agg(fk.conname::text ORDER BY fk.conname) FROM pg_constraint fk
           WHERE fk.contype = 'f' AND fk.connamespace = 'nova'::regnamespace
             AND NOT EXISTS (SELECT 1 FROM pg_index ix WHERE ix.indrelid = fk.conrelid AND ix.indkey[0] = ANY (fk.conkey))),
          ARRAY['bundles_created_by_fk', 'purchase_receipts_created_by_fk', 'purchase_receipts_posted_by_fk',
                'user_roles_granted_by_fk', 'vouchers_created_by_fk'],
          'TC-SCH-006: every foreign key has a supporting index (only the documented audit-column exceptions)');
SELECT is((SELECT count(*)::int FROM pg_class c WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind IN ('r', 'v')
           AND c.relname <> 'flyway_schema_history' AND obj_description(c.oid, 'pg_class') IS NULL),
          0, 'TC-SCH-007: every table/view is documented with COMMENT ON');
SELECT is((SELECT count(*)::int FROM pg_constraint k
           WHERE k.connamespace = 'nova'::regnamespace AND k.contype IN ('p', 'f', 'u', 'c', 'x')
             AND k.conrelid <> 'nova.flyway_schema_history'::regclass AND k.conname !~ '_(pk|fk|uk|ck)$'),
          0, 'TC-SCH-008: constraint names follow <table>_<purpose>_{pk|fk|uk|ck}');
SELECT is((SELECT array_agg(conname::text ORDER BY conname) FROM pg_constraint
           WHERE connamespace = 'nova'::regnamespace AND contype = 'f' AND confdeltype = 'c'),
          ARRAY['cart_items_cart_fk', 'collection_items_collection_fk'],
          'TC-SCH-009: no ON DELETE CASCADE on financial/transactional data (only two container relations)');
SELECT is((SELECT count(*)::int FROM pg_class c
           WHERE c.relnamespace = 'nova'::regnamespace AND pg_get_userbyid(c.relowner) <> 'nova_owner'),
          0, 'TC-SCH-010: every relation is owned by nova_owner');
SELECT extensions_are('nova', ARRAY['pg_trgm', 'unaccent', 'btree_gist'], 'TC-SCH-011: only pg_trgm, unaccent, btree_gist in schema nova');
SELECT is(nova.f_search_key('Bàn phím cơ ĐỎ Sạc Nhanh'), 'ban phim co do sac nhanh', 'TC-SCH-012: accent-insensitive search key');
SELECT is((SELECT count(*)::int FROM pg_constraint WHERE connamespace = 'nova'::regnamespace AND contype = 'f' AND array_length(conkey, 1) > 1),
          40, 'TC-SCH-013: 40 composite FKs enforce same-store / same-order / same-product consistency');
SELECT ok((SELECT bool_and(attnotnull) FROM pg_attribute WHERE attnum > 0 AND (attrelid, attname) IN (
            ('nova.order_items'::regclass, 'seller_order_id'), ('nova.order_items'::regclass, 'store_id'),
            ('nova.order_items'::regclass, 'listing_variant_id'), ('nova.inventory_movements'::regclass, 'inventory_id'),
            ('nova.inventory_movements'::regclass, 'operation_key'), ('nova.warehouses'::regclass, 'store_id'),
            ('nova.refunds'::regclass, 'payment_allocation_id'), ('nova.shipments'::regclass, 'seller_order_id'))),
          'TC-MIG-008: v3 links are NOT NULL after the validated backfill (contract phase)');
SELECT is((SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL AND success),
          (SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          'TC-MIG-001: every applied migration is recorded as successful');
SELECT is((SELECT max(version::int) FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          (SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          'TC-MIG-002: versions are contiguous V001..Vn');

SELECT * FROM finish();
ROLLBACK;
