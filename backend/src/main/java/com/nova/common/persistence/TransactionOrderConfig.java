package com.nova.common.persistence;

import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Fixes the advice order explicitly: the transaction interceptor wraps the actor-context
 * aspect, so the aspect always runs on the transaction's own connection.
 */
@Configuration
@EnableTransactionManagement(order = TransactionOrderConfig.TRANSACTION_ORDER)
class TransactionOrderConfig {

    static final int TRANSACTION_ORDER = 0;
    static final int ACTOR_CONTEXT_ORDER = 10;
}
