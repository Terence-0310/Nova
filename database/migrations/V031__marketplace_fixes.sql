-- =============================================================================
-- V031 — Fixes found after V019–V030 were applied to nova_dev (applied migrations are
-- never edited; corrections ship as a new migration).
--   1. post_seller_order_revenue(): PL/pgSQL record variable "so" clashed with the
--      table alias "so" ("record so is not assigned yet") → renamed to v_so.
-- =============================================================================

CREATE OR REPLACE FUNCTION nova.post_seller_order_revenue(p_seller_order_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = nova, pg_temp
AS $$
DECLARE
    v_so  record;
    v_al  record;
    v_cr  record;
    v_at  timestamptz;
BEGIN
    SELECT s.*, st.payout_hold_days, se.is_platform_operated INTO v_so
      FROM nova.seller_orders s JOIN nova.stores st ON st.id = s.store_id JOIN nova.sellers se ON se.id = st.seller_id
     WHERE s.id = p_seller_order_id;
    IF v_so.is_platform_operated OR v_so.status NOT IN ('DELIVERED', 'COMPLETED') THEN RETURN; END IF;
    SELECT * INTO v_al FROM nova.payment_allocations WHERE seller_order_id = p_seller_order_id AND status = 'COLLECTED' LIMIT 1;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT * INTO v_cr FROM nova.commission_records WHERE seller_order_id = p_seller_order_id;
    v_at := greatest(v_so.delivered_at, v_al.collected_at);

    INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key,
                                            description, occurred_at, available_at)
    VALUES (v_so.store_id, v_so.id, 'SALE_CREDIT', v_al.amount, 'SO:' || v_so.id || ':SALE',
            'Tiền bán đơn ' || v_so.seller_order_code, v_at, v_at + make_interval(days => v_so.payout_hold_days))
    ON CONFLICT (event_key) DO NOTHING;
    IF v_cr.fee_amount > 0 THEN
        INSERT INTO nova.seller_ledger_entries (store_id, seller_order_id, entry_type, signed_amount, event_key,
                                                commission_record_id, description, occurred_at, available_at)
        VALUES (v_so.store_id, v_so.id, 'COMMISSION_DEBIT', -v_cr.fee_amount, 'SO:' || v_so.id || ':COMMISSION', v_cr.id,
                format('Hoa hồng %s bps trên %s đ', v_cr.rate_bps_snapshot, v_cr.base_amount), v_at,
                v_at + make_interval(days => v_so.payout_hold_days))
        ON CONFLICT (event_key) DO NOTHING;
    END IF;
    UPDATE nova.commission_records SET status = 'RECOGNIZED', recognized_at = v_at
     WHERE seller_order_id = p_seller_order_id AND status = 'PENDING';
END;
$$;
COMMENT ON FUNCTION nova.post_seller_order_revenue(bigint) IS 'Idempotent (event_key) posting of SALE_CREDIT (= allocation amount, incl. store shipping fee) and COMMISSION_DEBIT when a seller order is delivered AND its money collected. Available for settlement after the store payout_hold_days.';
GRANT EXECUTE ON FUNCTION nova.post_seller_order_revenue(bigint) TO nova_app;

-- 2. Automatic STATUS_CHANGE / SYSTEM lines written by nova.log_ticket_status() carry the acting
--    user only for audit; the author-role rule applies to human messages only.
CREATE OR REPLACE FUNCTION nova.trg_support_ticket_messages_author()
RETURNS trigger
LANGUAGE plpgsql AS
$$
DECLARE
    t record;
BEGIN
    IF NEW.author_id IS NULL OR NEW.message_type IN ('STATUS_CHANGE', 'SYSTEM') THEN RETURN NEW; END IF;
    SELECT customer_id, store_id INTO t FROM nova.support_tickets WHERE id = NEW.ticket_id;
    IF NEW.author_id = t.customer_id THEN
        IF NEW.message_type <> 'CUSTOMER_MESSAGE' THEN
            RAISE EXCEPTION 'BR-10: customers can only post CUSTOMER_MESSAGE'
                USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_ticket_messages_author_allowed';
        END IF;
    ELSIF NOT nova.user_has_platform_role(NEW.author_id)
          AND NOT (t.store_id IS NOT NULL AND nova.store_member_can(NEW.author_id, t.store_id, 'ORDERS')) THEN
        RAISE EXCEPTION 'BR-10: user % may not write in this ticket', NEW.author_id
            USING ERRCODE = 'insufficient_privilege', CONSTRAINT = 'support_ticket_messages_author_allowed';
    END IF;
    RETURN NEW;
END;
$$;
