package com.nova.common.persistence;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.nova.common.security.AuthenticatedUser;

/**
 * backend-handoff §5.3: every transaction started on behalf of a user must run
 * {@code SET LOCAL nova.actor_user_id = <users.id>} so database triggers can re-check
 * store permissions (BR-01) and stamp history/audit rows with the actor.
 * <p>
 * Runs <em>inside</em> the transaction ({@link TransactionOrderConfig} puts the transaction
 * interceptor first). {@code set_config(..., true)} is transaction-local, so the value can never
 * leak to the next borrower of the pooled connection. Anonymous requests and background jobs
 * set nothing, which the database treats as a trusted system actor — so this must only be
 * skipped when there really is no user.
 */
@Aspect
@Component
@Order(TransactionOrderConfig.ACTOR_CONTEXT_ORDER)
class ActorContextAspect {

    private static final String APPLIED_KEY = ActorContextAspect.class.getName() + ".applied";

    private final JdbcTemplate jdbc;

    ActorContextAspect(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Around("@within(org.springframework.transaction.annotation.Transactional)"
            + " || @annotation(org.springframework.transaction.annotation.Transactional)")
    Object applyActor(ProceedingJoinPoint call) throws Throwable {
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && !TransactionSynchronizationManager.hasResource(APPLIED_KEY)) {
            Long actorId = currentUserId();
            if (actorId != null) {
                jdbc.queryForObject("SELECT set_config('nova.actor_user_id', ?, true)", String.class, actorId.toString());
                TransactionSynchronizationManager.bindResource(APPLIED_KEY, actorId);
                TransactionSynchronizationManager.registerSynchronization(new UnbindOnCompletion(APPLIED_KEY));
            }
        }
        return call.proceed();
    }

    private static Long currentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser user) {
            return user.id();
        }
        return null;
    }

    private record UnbindOnCompletion(String key)
            implements TransactionSynchronization, Ordered {

        @Override
        public void afterCompletion(int status) {
            TransactionSynchronizationManager.unbindResourceIfPossible(key);
        }

        @Override
        public int getOrder() {
            return Ordered.LOWEST_PRECEDENCE;
        }
    }
}
