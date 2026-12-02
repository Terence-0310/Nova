package com.nova.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.dao.DataIntegrityViolationException;

import com.nova.common.error.DatabaseErrorTranslator;
import com.nova.common.error.ErrorCode;

/** backend-handoff §15: SQLSTATE + constraint name → API error code. */
class DatabaseErrorTranslatorTest {

    private final DatabaseErrorTranslator translator = new DatabaseErrorTranslator();

    @ParameterizedTest(name = "{0} / {1} → {2}")
    @CsvSource({
            "42501, store_access_denied,                     FORBIDDEN",
            "42501, platform_role_required,                  FORBIDDEN",
            "23505, users_email_uk,                          EMAIL_ALREADY_USED",
            "23505, users_phone_uk,                          PHONE_ALREADY_USED",
            "23505, orders_idempotency_conflict,             IDEMPOTENCY_CONFLICT",
            "23505, listing_variants_store_sku_uk,           DUPLICATE",
            "23514, inventories_reserved_le_on_hand_ck,      OUT_OF_STOCK",
            "23514, order_items_listing_not_sellable,        NOT_SELLABLE",
            "23514, seller_orders_store_active,              NOT_SELLABLE",
            "23514, order_items_price_changed,               PRICE_CHANGED",
            "23514, seller_orders_status_transition,         INVALID_STATE",
            "23514, seller_orders_cancel_in_transit,         INVALID_STATE",
            "23514, seller_orders_shipped_requires_shipment, INVALID_STATE",
            "23514, order_items_immutable,                   IMMUTABLE",
            "23514, seller_ledger_entries_append_only,       IMMUTABLE",
            "23514, payment_allocations_refunded_ck,         REFUND_EXCEEDS_COLLECTED",
            "23514, refunds_payment_succeeded,               REFUND_EXCEEDS_COLLECTED",
            "23514, product_listings_reason_required,        BUSINESS_RULE_VIOLATION",
            "23P01, commission_rules_no_overlap_ck,          PERIOD_OVERLAP",
            "40P01, '',                                      RETRY_LATER",
            "40001, '',                                      RETRY_LATER"
    })
    void mapsDatabaseRulesToApiCodes(String sqlState, String constraint, ErrorCode expected) {
        var wrapped = new DataIntegrityViolationException("wrapped", postgresError(sqlState, constraint));

        assertThat(translator.translate(wrapped)).hasValueSatisfying(error -> {
            assertThat(error.code()).isEqualTo(expected);
            assertThat(error.sqlState()).isEqualTo(sqlState);
        });
    }

    @Test
    void unknownSqlStateIsNotTranslated() {
        assertThat(translator.translate(new RuntimeException(new SQLException("boom", "XX000")))).isEmpty();
    }

    @Test
    void failureWithoutSqlExceptionIsNotTranslated() {
        assertThat(translator.translate(new IllegalStateException("no database involved"))).isEmpty();
    }

    /** Builds the exception the PostgreSQL driver raises (fields: S=severity, C=SQLSTATE, n=constraint, M=message). */
    private static PSQLException postgresError(String sqlState, String constraint) {
        String fields = "SERROR\0C" + sqlState + "\0" + (constraint.isEmpty() ? "" : "n" + constraint + "\0") + "Mtest\0";
        return new PSQLException(new ServerErrorMessage(fields));
    }
}
