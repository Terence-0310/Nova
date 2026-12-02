-- Schema validation: structure, naming, types, ownership, migration history.
BEGIN;
SET LOCAL search_path = tap, nova, public;
SELECT plan(14);

SELECT tables_are('nova', ARRAY[
    'flyway_schema_history',
    'roles', 'permissions', 'role_permissions', 'users', 'user_roles', 'addresses', 'refresh_tokens', 'account_tokens',
    'categories', 'brands', 'warranty_policies', 'products', 'product_variants', 'product_images',
    'device_types', 'device_models', 'compatibility_standards', 'device_model_standards', 'variant_standards',
    'variant_compatibilities', 'customer_devices',
    'warehouses', 'inventory_balances', 'purchase_receipts', 'purchase_receipt_items', 'inventory_movements',
    'inventory_reservations',
    'carts', 'cart_items', 'wishlist_items',
    'vouchers', 'orders', 'order_status_transitions', 'order_status_history', 'order_items', 'order_discounts',
    'payments', 'payment_events', 'refunds',
    'shipping_providers', 'shipments', 'shipment_events',
    'usage_scenarios', 'collections', 'collection_items', 'bundles', 'bundle_items',
    'support_tickets', 'support_ticket_messages', 'warranty_records', 'warranty_claims', 'return_requests',
    'return_request_items',
    'product_reviews', 'notifications', 'audit_logs'],
    'TC-SCH-001: schema nova contains exactly the designed tables');

SELECT is((SELECT count(*)::int FROM pg_class c WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind = 'r'
           AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'p')),
          0, 'TC-SCH-002: every table has a primary key');

SELECT is((SELECT count(*)::int FROM information_schema.columns
           JOIN information_schema.tables USING (table_schema, table_name)
           WHERE table_schema = 'nova' AND table_type = 'BASE TABLE' AND data_type IN ('real', 'double precision', 'money', 'numeric')),
          0, 'TC-SCH-003: no FLOAT/REAL/DOUBLE/MONEY/NUMERIC column (money is integer VND)');

SELECT is((SELECT count(*)::int FROM information_schema.columns
           WHERE table_schema = 'nova' AND table_name <> 'flyway_schema_history' AND data_type = 'timestamp without time zone'),
          0, 'TC-SCH-004: every timestamp column is timestamptz');

SELECT is((SELECT count(*)::int FROM information_schema.columns c
           JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
           WHERE c.table_schema = 'nova' AND c.table_name <> 'flyway_schema_history'
             AND (c.column_name ~ '(amount|price|_cost|cost_price|_fee)$' OR c.column_name IN ('unit_cost', 'carrier_fee'))
             AND c.data_type <> 'bigint'),
          0, 'TC-SCH-005: all money columns are bigint (VND, integer đồng)');

-- Every foreign key has an index starting with one of its columns, except audit "who" columns
-- pointing at users (users are never hard-deleted, nothing filters by them) — see indexing-strategy.md.
SELECT is((SELECT array_agg(fk.conname::text ORDER BY fk.conname) FROM pg_constraint fk
           WHERE fk.contype = 'f' AND fk.connamespace = 'nova'::regnamespace
             AND NOT EXISTS (SELECT 1 FROM pg_index ix
                             WHERE ix.indrelid = fk.conrelid AND ix.indkey[0] = ANY (fk.conkey))),
          ARRAY['bundles_created_by_fk', 'purchase_receipts_created_by_fk', 'purchase_receipts_posted_by_fk',
                'user_roles_granted_by_fk', 'vouchers_created_by_fk'],
          'TC-SCH-006: every foreign key has a supporting index (only documented audit-column exceptions)');

SELECT is((SELECT count(*)::int FROM pg_class c
           WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind IN ('r', 'v')
             AND c.relname <> 'flyway_schema_history' AND obj_description(c.oid, 'pg_class') IS NULL),
          0, 'TC-SCH-007: every table/view is documented with COMMENT ON');

SELECT is((SELECT count(*)::int FROM pg_constraint k
           WHERE k.connamespace = 'nova'::regnamespace AND k.contype IN ('p', 'f', 'u', 'c')
             AND k.conrelid <> 'nova.flyway_schema_history'::regclass
             AND k.conname !~ '_(pk|fk|uk|ck)$'),
          0, 'TC-SCH-008: constraint names follow <table>_<purpose>_{pk|fk|uk|ck}');

SELECT is((SELECT array_agg(conname::text ORDER BY conname) FROM pg_constraint
           WHERE connamespace = 'nova'::regnamespace AND contype = 'f' AND confdeltype = 'c'),
          ARRAY['cart_items_cart_fk', 'collection_items_collection_fk'],
          'TC-SCH-009: ON DELETE CASCADE only on the two documented container relations');

SELECT is((SELECT count(*)::int FROM pg_class c
           WHERE c.relnamespace = 'nova'::regnamespace AND pg_get_userbyid(c.relowner) <> 'nova_owner'),
          0, 'TC-SCH-010: every relation is owned by nova_owner (not by a login role)');

SELECT extensions_are('nova', ARRAY['pg_trgm', 'unaccent'], 'TC-SCH-011: only pg_trgm and unaccent are installed in schema nova');

SELECT is(nova.f_search_key('Bàn phím cơ ĐỎ Sạc Nhanh'), 'ban phim co do sac nhanh',
          'TC-SCH-012: search key removes Vietnamese diacritics and đ/Đ');

SELECT is((SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL AND success),
          (SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          'TC-MIG-001: every applied migration is recorded as successful');

SELECT is((SELECT max(version::int) FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          (SELECT count(*)::int FROM nova.flyway_schema_history WHERE version IS NOT NULL),
          'TC-MIG-002: versions are contiguous V001..Vn (no gaps, no out-of-order)');

SELECT * FROM finish();
ROLLBACK;
