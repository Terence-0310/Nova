-- =============================================================================
-- Test helpers (nova_test only, v3 marketplace). pgTAP and dblink live in schema `tap`.
-- =============================================================================
\set ON_ERROR_STOP on
CREATE SCHEMA IF NOT EXISTS tap;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA tap;
CREATE EXTENSION IF NOT EXISTS dblink WITH SCHEMA tap;

DROP SCHEMA IF EXISTS nova_test CASCADE;
CREATE SCHEMA nova_test;

-- Passes only if the statements fail on the expected constraint name (= backend error mapping key).
CREATE FUNCTION nova_test.throws_constraint(p_sql text[], p_constraint text, p_desc text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_stmt text; v_state text; v_con text; v_msg text;
BEGIN
    BEGIN
        FOREACH v_stmt IN ARRAY p_sql LOOP EXECUTE v_stmt; END LOOP;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_con = CONSTRAINT_NAME, v_msg = MESSAGE_TEXT;
        IF v_con = p_constraint THEN RETURN tap.ok(true, p_desc); END IF;
        RETURN tap.ok(false, p_desc) || E'\n' ||
               tap.diag(format('expected constraint %s, got %s [%s] %s', p_constraint, coalesce(v_con, '<none>'), v_state, v_msg));
    END;
    RETURN tap.ok(false, p_desc) || E'\n' || tap.diag('no error raised; expected constraint ' || p_constraint);
END;
$$;
CREATE FUNCTION nova_test.throws_constraint(p_sql text, p_constraint text, p_desc text)
RETURNS text LANGUAGE sql AS $$ SELECT nova_test.throws_constraint(ARRAY[p_sql], p_constraint, p_desc) $$;

-- Runs statements with a given acting user (SET LOCAL nova.actor_user_id) inside a subtransaction.
CREATE FUNCTION nova_test.throws_as(p_actor text, p_sql text, p_constraint text, p_desc text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_prev text := current_setting('nova.actor_user_id', true);
    v_res  text;
BEGIN
    PERFORM set_config('nova.actor_user_id', coalesce(nova_test.uid(p_actor)::text, ''), true);
    v_res := nova_test.throws_constraint(ARRAY[p_sql], p_constraint, p_desc);
    PERFORM set_config('nova.actor_user_id', coalesce(v_prev, ''), true);
    RETURN v_res;
END;
$$;
CREATE FUNCTION nova_test.lives_as(p_actor text, p_sql text, p_desc text)
RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_prev text := current_setting('nova.actor_user_id', true);
    v_msg text;
BEGIN
    PERFORM set_config('nova.actor_user_id', coalesce(nova_test.uid(p_actor)::text, ''), true);
    BEGIN
        EXECUTE p_sql;
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
        PERFORM set_config('nova.actor_user_id', coalesce(v_prev, ''), true);
        RETURN tap.ok(false, p_desc) || E'\n' || tap.diag('unexpected error: ' || v_msg);
    END;
    PERFORM set_config('nova.actor_user_id', coalesce(v_prev, ''), true);
    RETURN tap.ok(true, p_desc);
END;
$$;

-- One statement as another DATABASE role; returns SQLSTATE ('OK' on success).
CREATE FUNCTION nova_test.try_as(p_role text, p_sql text)
RETURNS text LANGUAGE plpgsql AS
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

CREATE FUNCTION nova_test.uid(p_email text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.users WHERE email = p_email $$;
CREATE FUNCTION nova_test.act(p_email text) RETURNS void LANGUAGE sql AS
$$ SELECT set_config('nova.actor_user_id', coalesce(nova_test.uid(p_email)::text, ''), true) $$;
CREATE FUNCTION nova_test.store(p_slug text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT id FROM nova.stores WHERE slug = p_slug $$;
CREATE FUNCTION nova_test.lv(p_store text, p_sku text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT nova_sim.lv(p_store, p_sku) $$;
CREATE FUNCTION nova_test.inv(p_store text, p_sku text, p_col text DEFAULT 'available') RETURNS integer LANGUAGE plpgsql STABLE AS
$$
DECLARE v integer;
BEGIN
    EXECUTE format('SELECT coalesce(sum(%I), 0)::int FROM nova.inventories WHERE listing_variant_id = $1', p_col)
       INTO v USING nova_test.lv(p_store, p_sku);
    RETURN v;
END;
$$;
CREATE FUNCTION nova_test.so(p_order bigint, p_store text) RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT nova_sim.seller_order(p_order, p_store) $$;

-- Checkout shortcut: nova_test.buy('cust.a@test.example.com', 'COD', 'shop-a', 'SKU-1', 1, 'shop-b', 'SKU-1', 2)
CREATE FUNCTION nova_test.buy(p_email text, p_method text, VARIADIC p_spec text[])
RETURNS bigint LANGUAGE plpgsql AS
$$
DECLARE
    v_items jsonb := '[]';
    i integer;
BEGIN
    FOR i IN 1..array_length(p_spec, 1) BY 3 LOOP
        v_items := v_items || jsonb_build_object('lv', nova_test.lv(p_spec[i], p_spec[i + 1]), 'qty', p_spec[i + 2]::int);
    END LOOP;
    PERFORM nova_test.act(p_email);
    RETURN nova_sim.place_order(nova_test.uid(p_email), v_items, p_method, gen_random_uuid(), now());
END;
$$;

-- ---------------------------------------------------------------- real multi-session helpers (dblink)
CREATE FUNCTION nova_test.dbl_open(p_conn text) RETURNS void LANGUAGE plpgsql AS
$$
BEGIN
    IF p_conn = ANY (coalesce(tap.dblink_get_connections(), '{}')) THEN PERFORM tap.dblink_disconnect(p_conn); END IF;
    PERFORM tap.dblink_connect(p_conn, format('dbname=%s user=postgres application_name=nova_test_%s', current_database(), p_conn));
END;
$$;
CREATE FUNCTION nova_test.dbl_value(p_conn text, p_sql text) RETURNS text LANGUAGE sql AS
$$ SELECT v FROM tap.dblink(p_conn, p_sql) AS t(v text) $$;
-- Runs a SELECT (e.g. a void function call) synchronously on a connection.
CREATE FUNCTION nova_test.dbl_run(p_conn text, p_sql text) RETURNS text LANGUAGE sql AS
$$ SELECT v FROM tap.dblink(p_conn, 'SELECT ''done''::text FROM (' || p_sql || ') q') AS t(v text) $$;
CREATE FUNCTION nova_test.dbl_is_blocked(p_conn text) RETURNS boolean LANGUAGE plpgsql AS
$$
BEGIN
    PERFORM pg_sleep(0.4);
    RETURN tap.dblink_is_busy(p_conn) = 1
       AND EXISTS (SELECT 1 FROM pg_stat_activity WHERE application_name = 'nova_test_' || p_conn AND wait_event_type = 'Lock');
END;
$$;
CREATE FUNCTION nova_test.dbl_wait(p_conn text) RETURNS text LANGUAGE plpgsql AS
$$
DECLARE
    v_val text; v_err text; v_state text;
BEGIN
    WHILE tap.dblink_is_busy(p_conn) = 1 LOOP PERFORM pg_sleep(0.05); END LOOP;
    BEGIN
        SELECT v INTO v_val FROM tap.dblink_get_result(p_conn) AS t(v text);
        v_val := 'OK:' || coalesce(v_val, '');
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT, v_state = RETURNED_SQLSTATE;
        v_val := 'ERR:' || v_state || ':' || v_err;
    END;
    PERFORM * FROM tap.dblink_get_result(p_conn, false) AS t(v text);
    RETURN v_val;
END;
$$;

GRANT USAGE ON SCHEMA nova_sim, nova_test, tap TO nova_app, nova_readonly;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA nova_sim, nova_test TO nova_app;
