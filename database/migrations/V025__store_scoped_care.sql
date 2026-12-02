-- =============================================================================
-- V025 — Nova Care scoped to seller orders / stores (EXPAND).
-- Tickets and returns now point at the seller order (and store) they concern, so a
-- store only sees cases of its own orders and a return can only contain lines of
-- that seller order (composite FKs).
-- =============================================================================

ALTER TABLE nova.support_tickets ADD COLUMN seller_order_id bigint, ADD COLUMN store_id bigint;
ALTER TABLE nova.support_tickets ADD CONSTRAINT support_tickets_seller_order_fk
    FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id);
ALTER TABLE nova.support_tickets ADD CONSTRAINT support_tickets_seller_order_parent_fk
    FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders (id, order_id);
ALTER TABLE nova.support_tickets ADD CONSTRAINT support_tickets_item_seller_order_fk
    FOREIGN KEY (order_item_id, seller_order_id) REFERENCES nova.order_items (id, seller_order_id);
ALTER TABLE nova.support_tickets ADD CONSTRAINT support_tickets_store_needs_order_ck
    CHECK ((seller_order_id IS NULL) = (store_id IS NULL));
CREATE INDEX support_tickets_store_queue_idx ON nova.support_tickets (store_id, status, created_at) WHERE store_id IS NOT NULL;
CREATE INDEX support_tickets_seller_order_store_idx ON nova.support_tickets (seller_order_id, store_id) WHERE seller_order_id IS NOT NULL;
CREATE INDEX support_tickets_seller_order_parent_idx ON nova.support_tickets (seller_order_id, order_id) WHERE seller_order_id IS NOT NULL;
CREATE INDEX support_tickets_item_seller_order_idx ON nova.support_tickets (order_item_id, seller_order_id) WHERE order_item_id IS NOT NULL;
COMMENT ON TABLE nova.support_tickets IS 'Customer support cases (Nova Care, P0 complaint channel). Linked to the seller order/line they concern: the customer sees own tickets, the store sees tickets of its seller orders, platform staff handle escalation. OPEN → IN_PROGRESS ↔ WAITING_CUSTOMER → RESOLVED → CLOSED. Never deleted.';
COMMENT ON COLUMN nova.support_tickets.store_id IS 'Store responsible for the case (from the seller order).';
COMMENT ON TABLE nova.support_ticket_messages IS 'Append-only ticket events (blueprint "ticket_events"): customer/store/staff messages, internal notes and automatic STATUS_CHANGE lines of the ticket, its return or warranty claim.';

ALTER TABLE nova.return_requests ADD COLUMN seller_order_id bigint, ADD COLUMN store_id bigint;
ALTER TABLE nova.return_requests ADD CONSTRAINT return_requests_seller_order_fk
    FOREIGN KEY (seller_order_id, store_id) REFERENCES nova.seller_orders (id, store_id);
ALTER TABLE nova.return_requests ADD CONSTRAINT return_requests_seller_order_parent_fk
    FOREIGN KEY (seller_order_id, order_id) REFERENCES nova.seller_orders (id, order_id);
ALTER TABLE nova.return_requests ADD CONSTRAINT return_requests_id_seller_order_uk UNIQUE (id, seller_order_id);
CREATE INDEX return_requests_seller_order_store_idx ON nova.return_requests (seller_order_id, store_id);
CREATE INDEX return_requests_seller_order_parent_idx ON nova.return_requests (seller_order_id, order_id);
COMMENT ON TABLE nova.return_requests IS 'Return of goods from ONE seller order. REQUESTED → APPROVED → RECEIVED → COMPLETED, or REJECTED/CANCELLED (claimed quantities released). Returned goods go back to stock only after QC (RESTOCK). Never deleted.';

ALTER TABLE nova.return_request_items ADD COLUMN seller_order_id bigint;
ALTER TABLE nova.return_request_items ADD CONSTRAINT return_request_items_request_seller_order_fk
    FOREIGN KEY (return_request_id, seller_order_id) REFERENCES nova.return_requests (id, seller_order_id);
ALTER TABLE nova.return_request_items ADD CONSTRAINT return_request_items_item_seller_order_fk
    FOREIGN KEY (order_item_id, seller_order_id) REFERENCES nova.order_items (id, seller_order_id);
CREATE INDEX return_request_items_request_seller_order_idx ON nova.return_request_items (return_request_id, seller_order_id);
CREATE INDEX return_request_items_item_seller_order_idx ON nova.return_request_items (order_item_id, seller_order_id);
COMMENT ON COLUMN nova.return_request_items.seller_order_id IS 'Seller order of the line (redundant, enforced by composite FKs): a return never mixes lines of different stores.';

COMMENT ON TABLE nova.warranty_records IS 'Warranty entitlement per delivered order line (blueprint "warranty_snapshots"): terms/months/provider are the order_items snapshot of the listing policy at purchase; period from the seller order delivery date. VOID when fully returned.';

COMMENT ON TABLE nova.vouchers IS 'P1 / LEGACY v2: platform vouchers of the single-vendor era. New v3 checkouts do not redeem vouchers until the P1 voucher model (seller vs platform funded) is designed.';
COMMENT ON TABLE nova.order_discounts IS 'LEGACY v2 voucher redemptions (kept for history). Closed for new v3 checkouts (no INSERT grant).';
COMMENT ON TABLE nova.product_reviews IS 'P1 (existing): verified-purchase reviews, 1 per delivered order line. Verified against the seller order status in v3.';
COMMENT ON TABLE nova.inventory_reservations IS 'Stock held for an order line on a store inventory row. ACTIVE → RELEASED (cancelled before hand-over) | CONSUMED (handed to carrier: on_hand and reserved decreased). Each transition happens once. Never deleted.';
