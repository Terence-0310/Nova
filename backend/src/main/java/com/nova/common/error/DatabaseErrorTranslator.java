package com.nova.common.error;

import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;

import org.postgresql.util.PSQLException;
import org.postgresql.util.ServerErrorMessage;
import org.springframework.stereotype.Component;

/**
 * Maps a PostgreSQL error (SQLSTATE + constraint name) raised by the database's own rules
 * to an API {@link ErrorCode}, following backend-handoff.md §15.
 * <p>
 * The database is the final safety net for invariants (unique keys, CHECKs, trigger rules).
 * The backend validates first for friendly messages, but whatever slips through (races,
 * stale data) still becomes a precise 4xx instead of a 500.
 */
@Component
public class DatabaseErrorTranslator {

    private record Rule(String sqlState, Predicate<String> constraint, ErrorCode code) {
        boolean matches(String state, String name) {
            return sqlState.equals(state) && constraint.test(name);
        }
    }

    private static Predicate<String> is(String... names) {
        List<String> list = List.of(names);
        return name -> name != null && list.contains(name);
    }

    private static Predicate<String> any() {
        return name -> true;
    }

    // First match wins: specific constraints before generic SQLSTATE fallbacks.
    private static final List<Rule> RULES = List.of(
            new Rule("42501", any(), ErrorCode.FORBIDDEN),

            new Rule("23505", is("users_email_uk"), ErrorCode.EMAIL_ALREADY_USED),
            new Rule("23505", is("users_phone_uk"), ErrorCode.PHONE_ALREADY_USED),
            new Rule("23505", is("orders_idempotency_conflict"), ErrorCode.IDEMPOTENCY_CONFLICT),
            new Rule("23505", any(), ErrorCode.DUPLICATE),

            new Rule("23514", is("inventories_reserved_le_on_hand_ck"), ErrorCode.OUT_OF_STOCK),
            new Rule("23514", is("order_items_listing_not_sellable", "seller_orders_store_active"), ErrorCode.NOT_SELLABLE),
            new Rule("23514", is("order_items_price_changed"), ErrorCode.PRICE_CHANGED),
            new Rule("23514", is("payment_allocations_refunded_ck", "payment_allocations_refund_only_collected_ck",
                    "refunds_payment_succeeded"), ErrorCode.REFUND_EXCEEDS_COLLECTED),
            new Rule("23514", name -> name != null && (name.endsWith("_status_transition")
                    || name.equals("seller_orders_cancel_in_transit")
                    || (name.startsWith("seller_orders_") && name.contains("_requires_"))), ErrorCode.INVALID_STATE),
            new Rule("23514", name -> name != null && (name.endsWith("_immutable") || name.endsWith("_append_only")),
                    ErrorCode.IMMUTABLE),
            new Rule("23514", any(), ErrorCode.BUSINESS_RULE_VIOLATION),

            new Rule("23P01", any(), ErrorCode.PERIOD_OVERLAP),
            new Rule("23503", any(), ErrorCode.BUSINESS_RULE_VIOLATION),
            new Rule("23502", any(), ErrorCode.BUSINESS_RULE_VIOLATION),

            new Rule("40P01", any(), ErrorCode.RETRY_LATER),
            new Rule("40001", any(), ErrorCode.RETRY_LATER));

    /** Details of the database error, kept for logging (never sent to the client). */
    public record DatabaseError(ErrorCode code, String sqlState, String constraint) {
    }

    public Optional<DatabaseError> translate(Throwable failure) {
        return findSqlException(failure).flatMap(ex -> {
            String state = ex.getSQLState();
            String constraint = constraintOf(ex);
            return RULES.stream()
                    .filter(rule -> rule.matches(state, constraint))
                    .findFirst()
                    .map(rule -> new DatabaseError(rule.code(), state, constraint));
        });
    }

    private static Optional<SQLException> findSqlException(Throwable failure) {
        for (Throwable t = failure; t != null; t = t.getCause()) {
            if (t instanceof SQLException sql && sql.getSQLState() != null) {
                return Optional.of(sql);
            }
            if (t.getCause() == t) {
                break;
            }
        }
        return Optional.empty();
    }

    private static String constraintOf(SQLException ex) {
        if (ex instanceof PSQLException psql) {
            ServerErrorMessage message = psql.getServerErrorMessage();
            return message == null ? null : message.getConstraint();
        }
        return null;
    }
}
