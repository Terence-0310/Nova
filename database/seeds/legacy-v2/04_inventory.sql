-- =============================================================================
-- Demo inventory: one warehouse, two posted purchase receipts, one draft receipt,
-- and two manual adjustments. Every unit on hand is explained by the ledger.
-- =============================================================================
\set ON_ERROR_STOP on

SELECT nova_sim.set_actor(nova_sim.user_id('staff.kho@nova.example.com'));

INSERT INTO nova.warehouses (code, name, province, ward, address_line, created_at) VALUES
    ('HCM-01', 'Kho Nova Thủ Đức (minh họa)', 'Thành phố Hồ Chí Minh', 'Phường Thủ Đức', 'Kho minh họa, Đường số 1', '2026-08-01 08:00+07');

-- Receipt 1 (August): opening stock for every active SKU.
INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name, supplier_invoice_no, note, created_by, created_at)
SELECT id, 'Nhà phân phối phụ kiện A (minh họa)', 'HD-0825-001', 'Nhập hàng mở bán', nova.current_actor_id(), '2026-08-10 09:00+07'
FROM nova.warehouses WHERE code = 'HCM-01';

INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, quantity, unit_cost)
SELECT (SELECT max(id) FROM nova.purchase_receipts), v.id,
       CASE WHEN v.sku = 'TECCA-HUB6-SLV' THEN 1                    -- "last unit" demo SKU
            ELSE 15 + (abs(hashtext(v.sku)) % 16) END,
       v.cost_price
FROM nova.product_variants v
JOIN nova.products p ON p.id = v.product_id
WHERE v.status = 'ACTIVE' AND p.status <> 'DRAFT'
ORDER BY v.id;

UPDATE nova.purchase_receipts SET status = 'POSTED', received_at = '2026-08-12 14:00+07', posted_at = '2026-08-12 15:00+07'
WHERE id = (SELECT max(id) FROM nova.purchase_receipts);

-- Receipt 2 (October): restock of fast movers, slightly different cost.
INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name, supplier_invoice_no, note, created_by, created_at)
SELECT id, 'Nhà phân phối phụ kiện B (minh họa)', 'HD-1026-014', 'Bổ sung hàng bán chạy', nova.current_actor_id(), '2026-10-20 09:00+07'
FROM nova.warehouses WHERE code = 'HCM-01';

INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, quantity, unit_cost)
SELECT (SELECT max(id) FROM nova.purchase_receipts), v.id, 12, v.cost_price + 5000
FROM nova.product_variants v
WHERE v.sku IN ('KABO-CC100-1M-BLK', 'LUMIO-GAN65-WHT', 'LUMIO-PD20-WHT', 'TECCA-HUB6-GRY', 'LUMIO-M1-WHT',
                'LUMIO-M1-PNK', 'DESKLY-PAD80-MIST', 'DESKLY-PAD80-CRM', 'DESKLY-LSTAND-SLV', 'NOVA-K01-WHITE-RED',
                'MOCHI-SLEEVE14-MIST', 'MOCHI-CASE-IP15-PNK')
ORDER BY v.id;

UPDATE nova.purchase_receipts SET status = 'POSTED', received_at = '2026-10-22 10:00+07', posted_at = '2026-10-22 11:00+07'
WHERE id = (SELECT max(id) FROM nova.purchase_receipts);

-- Receipt 3: still a DRAFT (not yet received) → no stock impact.
INSERT INTO nova.purchase_receipts (warehouse_id, supplier_name, supplier_invoice_no, note, created_by, created_at)
SELECT id, 'Nhà phân phối phụ kiện A (minh họa)', NULL, 'Đơn nhập dự kiến tháng 12', nova.current_actor_id(), '2026-11-29 09:00+07'
FROM nova.warehouses WHERE code = 'HCM-01';
INSERT INTO nova.purchase_receipt_items (receipt_id, variant_id, quantity, unit_cost)
SELECT (SELECT max(id) FROM nova.purchase_receipts), v.id, 20, v.cost_price
FROM nova.product_variants v WHERE v.sku IN ('LUMIO-H2-WHT', 'LUMIO-H2-BLK');

-- Manual adjustments (stock count difference, damaged unit written off).
INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, reason, occurred_at)
SELECT w.id, v.id, 'ADJUSTMENT_OUT', -1, 0, 'Kiểm kê định kỳ: thiếu 1 cái so với sổ', '2026-09-30 17:00+07'
FROM nova.warehouses w, nova.product_variants v WHERE w.code = 'HCM-01' AND v.sku = 'NOVA-CLIP-10PK';
INSERT INTO nova.inventory_movements (warehouse_id, variant_id, movement_type, quantity_delta, on_hand_after, reason, occurred_at)
SELECT w.id, v.id, 'WRITE_OFF', -1, 0, 'Hàng móp hộp do vận chuyển từ nhà cung cấp', '2026-08-13 10:00+07'
FROM nova.warehouses w, nova.product_variants v WHERE w.code = 'HCM-01' AND v.sku = 'DESKLY-LAMP-WHT';
