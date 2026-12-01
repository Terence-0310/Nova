-- =============================================================================
-- Test helpers (nova_test database only). Installed by scripts/test-db.ps1 as
-- superuser after migrations. Extensions pgtap/dblink live in schema `tap`.
-- =============================================================================
\set ON_ERROR_STOP on
CREATE SCHEMA IF NOT EXISTS tap;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA tap;
CREATE EXTENSION IF NOT EXISTS dblink WITH SCHEMA tap;

DROP SCHEMA IF EXISTS nova_test CASCADE;
CREATE SCHEMA nova_test;

-- Runs statements in a subtransaction and passes only if they fail on the expected
-- constraint name (the same name the backend maps to an API error code).
CREATE FUNCTION nova_test.throws_constraint(p_sql text[], p_constraint text, p_desc text)
RETURNS text
LANGUAGE plpgsql AS
$$
DECLARE
    v_stmt  text;
    v_state text;
    v_con   text;
    v_msg   text;
BEGIN
    BEGIN
        FOREACH v_stmt IN ARRAY p_sql LOOP
            EXECUTE v_stmt;
        END LOOP;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_con = CONSTRAINT_NAME, v_msg = MESSAGE_TEXT;
        IF v_con = p_constraint THEN
            RETURN tap.ok(true, p_desc);
        END IF;
        RETURN tap.ok(false, p_desc) || E'\n' ||
               tap.diag(format('expected constraint %s, got %s [%s] %s', p_constraint, coalesce(v_con, '<none>'), v_state, v_msg));
    END;
    RETURN tap.ok(false, p_desc) || E'\n' || tap.diag('no error raised; expected constraint ' || p_constraint);
END;
$$;

CREATE FUNCTION nova_test.throws_constraint(p_sql text, p_constraint text, p_desc text)
RETURNS text LANGUAGE sql AS
$$ SELECT nova_test.throws_constraint(ARRAY[p_sql], p_constraint, p_desc) $$;

-- Runs one statement as another database role and returns its SQLSTATE ('OK' on success).
-- (pgTAP bookkeeping stays under the test runner's role.)
CREATE FUNCTION nova_test.try_as(p_role text, p_sql text)
RETURNS text
LANGUAGE plpgsql AS
$$
DECLARE
    v_state text := 'OK';
BEGIN
    EXECUTE format('SET LOCAL ROLE %I', p_role);
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    END;
    RESET ROLE;
    RETURN v_state;
END;
$$;

-- Convenience lookups.
CREATE FUNCTION nova_test.uid(p_email text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.users WHERE email = p_email $$;
CREATE FUNCTION nova_test.vid(p_sku text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.product_variants WHERE sku = p_sku $$;
CREATE FUNCTION nova_test.available(p_sku text) RETURNS integer LANGUAGE sql STABLE AS
$$ SELECT coalesce(sum(available), 0)::int FROM nova.inventory_balances WHERE variant_id = nova_test.vid(p_sku) $$;
CREATE FUNCTION nova_test.on_hand(p_sku text) RETURNS integer LANGUAGE sql STABLE AS
$$ SELECT coalesce(sum(on_hand), 0)::int FROM nova.inventory_balances WHERE variant_id = nova_test.vid(p_sku) $$;
CREATE FUNCTION nova_test.reserved(p_sku text) RETURNS integer LANGUAGE sql STABLE AS
$$ SELECT coalesce(sum(reserved), 0)::int FROM nova.inventory_balances WHERE variant_id = nova_test.vid(p_sku) $$;

-- One-line checkout used by many tests: customer, SKU, quantity [, voucher, method].
CREATE FUNCTION nova_test.order1(p_email text, p_sku text, p_qty integer DEFAULT 1,
                                 p_voucher text DEFAULT NULL, p_method text DEFAULT 'COD',
                                 p_key uuid DEFAULT gen_random_uuid())
RETURNS bigint LANGUAGE sql AS
$$
    SELECT nova_sim.place_order(nova_test.uid(p_email),
                                jsonb_build_array(jsonb_build_object('variant_id', nova_test.vid(p_sku), 'qty', p_qty)),
                                p_method, p_voucher, 30000, p_key, now())
$$;

-- Drives an order to DELIVERED (and optionally COMPLETED) through the real lifecycle.
CREATE FUNCTION nova_test.deliver(p_order_id bigint, p_complete boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM nova_sim.confirm(p_order_id, now());
    PERFORM nova_sim.start_packing(p_order_id, now(), 'GHN');
    PERFORM nova_sim.ship(p_order_id, now());
    PERFORM nova_sim.deliver(p_order_id, now());
    IF p_complete THEN PERFORM nova_sim.complete(p_order_id, now()); END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Real multi-session helpers (dblink opens separate backend connections).
-- ---------------------------------------------------------------------------
CREATE FUNCTION nova_test.dbl_open(p_conn text)
RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    IF p_conn = ANY (coalesce(tap.dblink_get_connections(), '{}')) THEN
        PERFORM tap.dblink_disconnect(p_conn);
    END IF;
    PERFORM tap.dblink_connect(p_conn, format('dbname=%s user=postgres application_name=nova_test_%s', current_database(), p_conn));
END;
$$;

-- Runs a single-value query synchronously on a connection; returns the value as text.
CREATE FUNCTION nova_test.dbl_value(p_conn text, p_sql text)
RETURNS text LANGUAGE sql AS
$$ SELECT v FROM tap.dblink(p_conn, p_sql) AS t(v text) $$;

-- Is the connection still executing (i.e. blocked on a lock)? Polls for up to ~1s.
CREATE FUNCTION nova_test.dbl_is_blocked(p_conn text)
RETURNS boolean LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM pg_sleep(0.4);
    RETURN tap.dblink_is_busy(p_conn) = 1
       AND EXISTS (SELECT 1 FROM pg_stat_activity
                   WHERE application_name = 'nova_test_' || p_conn AND wait_event_type = 'Lock');
END;
$$;

-- Waits for an async query sent with dblink_send_query and returns 'OK:<value>' or 'ERR:<message>'.
CREATE FUNCTION nova_test.dbl_wait(p_conn text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_val text;
    v_err text;
BEGIN
    WHILE tap.dblink_is_busy(p_conn) = 1 LOOP
        PERFORM pg_sleep(0.05);
    END LOOP;
    BEGIN
        SELECT v INTO v_val FROM tap.dblink_get_result(p_conn) AS t(v text);
        v_val := 'OK:' || coalesce(v_val, '');
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
        v_val := 'ERR:' || v_err;
    END;
    PERFORM * FROM tap.dblink_get_result(p_conn, false) AS t(v text);   -- drain final empty result
    RETURN v_val;
END;
$$;

GRANT USAGE ON SCHEMA nova_sim, nova_test, tap TO nova_app, nova_readonly;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA nova_sim, nova_test TO nova_app;
