package com.nova.identity.application;

import java.time.Instant;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.security.SecurityProperties;
import com.nova.identity.domain.UserRepository;

/**
 * Records a failed sign-in in its own transaction: the login transaction then fails with
 * INVALID_CREDENTIALS and rolls back, but the counter must survive that rollback.
 */
@Component
class LoginAttemptRecorder {

    private final UserRepository users;
    private final SecurityProperties.Login policy;

    LoginAttemptRecorder(UserRepository users, SecurityProperties properties) {
        this.users = users;
        this.policy = properties.login();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(long userId, Instant now) {
        users.recordFailedLogin(userId, policy.maxFailedAttempts(), now.plus(policy.lockDuration()));
    }
}
