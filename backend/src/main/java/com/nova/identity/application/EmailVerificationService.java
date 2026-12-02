package com.nova.identity.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;
import com.nova.common.error.GlobalExceptionHandler;
import com.nova.common.mail.MailDispatcher;
import com.nova.identity.domain.AccountToken;
import com.nova.identity.domain.AccountTokenRepository;
import com.nova.identity.domain.User;
import com.nova.identity.domain.UserRepository;

/**
 * Proves that the account owner controls the email address with a 6-digit code sent by email.
 * <ul>
 *   <li>Only the newest code is valid; asking for a new one retires the previous code.</li>
 *   <li>A code expires after {@code code-ttl} and dies after {@code max-attempts} wrong guesses.</li>
 *   <li>Sending is rate limited: one code per {@code resend-cooldown}, {@code max-codes-per-hour} per hour.</li>
 *   <li>Success sets users.email_verified_at and turns PENDING_VERIFICATION into ACTIVE.</li>
 * </ul>
 * Every operation locks the user's row first, so concurrent requests are serialized: two parallel
 * sends cannot both pass the cooldown, two parallel guesses cannot both use the last attempt.
 */
@Service
public class EmailVerificationService {

    private static final AccountToken.Purpose PURPOSE = AccountToken.Purpose.EMAIL_VERIFICATION;
    private static final Duration RATE_WINDOW = Duration.ofHours(1);
    private static final int MAX_HASH_COLLISION_RETRIES = 5;

    /** What the client may show after a code was sent. */
    public record CodeDispatch(String sentTo, Instant expiresAt, Instant resendAvailableAt) {
    }

    private final UserRepository users;
    private final AccountTokenRepository tokens;
    private final VerificationCodes codes;
    private final ApplicationEventPublisher events;
    private final EmailVerificationProperties policy;
    private final Clock clock;

    EmailVerificationService(UserRepository users, AccountTokenRepository tokens, VerificationCodes codes,
                             ApplicationEventPublisher events, EmailVerificationProperties policy, Clock clock) {
        this.users = users;
        this.tokens = tokens;
        this.codes = codes;
        this.events = events;
        this.policy = policy;
        this.clock = clock;
    }

    /** Sends a new code to the caller's address (resend). */
    @Transactional
    public CodeDispatch sendCode(long userId) {
        users.lockRow(userId);
        User user = users.findById(userId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (user.isEmailVerified()) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_VERIFIED);
        }
        Instant now = clock.instant();
        enforceRateLimit(userId, now);
        return issue(user, now);
    }

    /** First code, sent as part of registration (inside the registration transaction). */
    CodeDispatch issueForNewAccount(User user) {
        return issue(user, clock.instant());
    }

    @Transactional(noRollbackFor = InvalidVerificationCodeException.class)
    public UserProfile confirm(long userId, String code) {
        users.lockRow(userId);
        User user = users.findWithRolesById(userId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (user.isEmailVerified()) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_VERIFIED);
        }
        Instant now = clock.instant();
        AccountToken token = tokens.findLatest(userId, PURPOSE)
                .filter(latest -> latest.isUsable(now, policy.maxAttempts()))
                .orElseThrow(() -> new BusinessException(ErrorCode.VERIFICATION_CODE_EXPIRED));

        if (!codes.matches(token.getTokenHash(), userId, PURPOSE, code)) {
            token.recordFailedAttempt();
            tokens.saveAndFlush(token);
            throw new InvalidVerificationCodeException(policy.maxAttempts() - token.getFailedAttempts());
        }
        token.consume(now);
        user.verifyEmail(now);
        tokens.saveAndFlush(token);
        return UserProfile.of(users.saveAndFlush(user));
    }

    private void enforceRateLimit(long userId, Instant now) {
        List<Instant> recent = tokens.findIssueTimesSince(userId, PURPOSE, now.minus(RATE_WINDOW));
        if (recent.isEmpty()) {
            return;
        }
        Instant cooldownEnds = recent.getLast().plus(policy.resendCooldown());
        if (cooldownEnds.isAfter(now)) {
            throw rateLimited(now, cooldownEnds);
        }
        if (recent.size() >= policy.maxCodesPerHour()) {
            throw rateLimited(now, recent.getFirst().plus(RATE_WINDOW));
        }
    }

    private CodeDispatch issue(User user, Instant now) {
        String code;
        byte[] hash;
        int attempts = 0;
        do {   // token_hash is unique: the same user drawing the same 6 digits twice is rare but possible
            code = codes.newCode();
            hash = codes.hash(user.getId(), PURPOSE, code);
        } while (tokens.existsByTokenHash(hash) && ++attempts < MAX_HASH_COLLISION_RETRIES);

        Instant expiresAt = now.plus(policy.codeTtl());
        tokens.save(AccountToken.issue(user.getId(), PURPOSE, hash, now, expiresAt));
        events.publishEvent(new VerificationCodeIssued(user.getEmail(), user.getFullName(), code, policy.codeTtl()));
        return new CodeDispatch(MailDispatcher.mask(user.getEmail()), expiresAt, now.plus(policy.resendCooldown()));
    }

    private static BusinessException rateLimited(Instant now, Instant availableAt) {
        long seconds = Math.max(1, (Duration.between(now, availableAt).toMillis() + 999) / 1000);
        return new BusinessException(ErrorCode.RATE_LIMITED,
                "Vui lòng đợi " + seconds + " giây trước khi yêu cầu mã mới",
                Map.of(GlobalExceptionHandler.RETRY_AFTER_SECONDS, seconds, "availableAt", availableAt));
    }
}
