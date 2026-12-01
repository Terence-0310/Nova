-- =============================================================================
-- V011 — Order lifecycle invariants that span orders, shipments, payments,
-- reservations and vouchers. Orchestration (who/when) stays in the backend; the
-- database only guarantees that the resulting state is always consistent:
--
--   → SHIPPING   requires a picked-up shipment; consumes every ACTIVE reservation
--                (on_hand decreases exactly once per line).
--   → DELIVERED  requires the shipment to be DELIVERED.
--   → COMPLETED  requires the order to be paid (or nothing to pay).
--   → CANCELLED  releases ACTIVE reservations and voucher usage exactly once,
--                cancels open payment attempts and pending shipments.
--                From SHIPPING it requires a FAILED/RETURNED shipment.
-- =============================================================================

CREATE FUNCTION nova.trg_orders_lifecycle_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_shipment_status text;
BEGIN
    SELECT s.status INTO v_shipment_status
      FROM nova.shipments s
     WHERE s.order_id = NEW.id AND s.status <> 'CANCELLED';

    IF NEW.status = 'SHIPPING' AND coalesce(v_shipment_status, '') NOT IN ('PICKED_UP', 'IN_TRANSIT', 'DELIVERED') THEN
        RAISE EXCEPTION 'BR-ORD-008: order % cannot be SHIPPING without a picked-up shipment', NEW.order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_shipping_requires_shipment';
    ELSIF NEW.status = 'DELIVERED' AND coalesce(v_shipment_status, '') <> 'DELIVERED' THEN
        RAISE EXCEPTION 'BR-ORD-008: order % cannot be DELIVERED before its shipment is delivered', NEW.order_code
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_delivered_requires_shipment';
    ELSIF NEW.status = 'COMPLETED' AND NEW.total_amount > 0
          AND NEW.payment_status NOT IN ('PAID', 'PARTIALLY_REFUNDED') THEN
        RAISE EXCEPTION 'BR-ORD-009: order % cannot be COMPLETED while payment is %', NEW.order_code, NEW.payment_status
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_completed_requires_payment';
    ELSIF NEW.status = 'CANCELLED' AND OLD.status = 'SHIPPING'
          AND coalesce(v_shipment_status, '') NOT IN ('FAILED', 'RETURNED') THEN
        RAISE EXCEPTION 'BR-ORD-010: a shipping order can only be cancelled after a failed/returned delivery'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_cancel_in_transit';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER orders_lifecycle_guard BEFORE UPDATE OF status ON nova.orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION nova.trg_orders_lifecycle_guard();

CREATE FUNCTION nova.trg_orders_lifecycle_effects()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_row record;
    v_missing integer;
BEGIN
    IF NEW.status = 'SHIPPING' THEN
        SELECT count(*) INTO v_missing
          FROM nova.order_items i
         WHERE i.order_id = NEW.id
           AND NOT EXISTS (SELECT 1 FROM nova.inventory_reservations r
                           WHERE r.order_item_id = i.id AND r.status = 'ACTIVE');
        IF v_missing > 0 THEN
            RAISE EXCEPTION 'BR-INV-003: % line(s) of order % have no active stock reservation', v_missing, NEW.order_code
                USING ERRCODE = 'check_violation', CONSTRAINT = 'orders_shipping_requires_reservations';
        END IF;
        -- Consume in variant_id order → consistent lock order on inventory_balances.
        FOR v_row IN SELECT res.id FROM nova.inventory_reservations res
                 JOIN nova.order_items i ON i.id = res.order_item_id
                 WHERE i.order_id = NEW.id AND res.status = 'ACTIVE'
                 ORDER BY res.variant_id
                 FOR UPDATE OF res
        LOOP
            UPDATE nova.inventory_reservations
               SET status = 'CONSUMED', consumed_at = NEW.shipped_at
             WHERE id = v_row.id;
        END LOOP;

    ELSIF NEW.status = 'CANCELLED' THEN
        FOR v_row IN SELECT res.id FROM nova.inventory_reservations res
                 JOIN nova.order_items i ON i.id = res.order_item_id
                 WHERE i.order_id = NEW.id AND res.status = 'ACTIVE'
                 ORDER BY res.variant_id
                 FOR UPDATE OF res
        LOOP
            UPDATE nova.inventory_reservations
               SET status = 'RELEASED', released_at = NEW.cancelled_at, release_reason = 'ORDER_CANCELLED'
             WHERE id = v_row.id;
        END LOOP;

        UPDATE nova.order_discounts
           SET voucher_released_at = NEW.cancelled_at
         WHERE order_id = NEW.id AND voucher_released_at IS NULL;

        UPDATE nova.payments
           SET status = 'CANCELLED', failure_code = 'ORDER_CANCELLED'
         WHERE order_id = NEW.id AND status IN ('INITIATED', 'PENDING');

        UPDATE nova.shipments
           SET status = 'CANCELLED'
         WHERE order_id = NEW.id AND status = 'PENDING';
    END IF;
    RETURN NULL;
END;
$$;
COMMENT ON FUNCTION nova.trg_orders_lifecycle_effects() IS 'AFTER status change: SHIPPING consumes reservations; CANCELLED releases reservations, voucher usage, open payments and pending shipments. Each effect touches only ACTIVE/open rows, so it can never run twice for the same row.';

CREATE TRIGGER orders_lifecycle_effects AFTER UPDATE OF status ON nova.orders
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status IN ('SHIPPING', 'CANCELLED'))
    EXECUTE FUNCTION nova.trg_orders_lifecycle_effects();
