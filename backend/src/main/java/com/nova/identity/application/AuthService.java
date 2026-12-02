package com.nova.identity.application;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;
import com.nova.identity.domain.RefreshToken;
import com.nova.identity.domain.RefreshTokenRepository;
import com.nova.identity.domain.RevokeReason;
import com.nova.identity.domain.Role;
import com.nova.identity.domain.RoleRepository;
import com.nova.identity.domain.User;
import com.nova.identity.domain.UserRepository;
import com.nova.identity.domain.UserStatus;

/**
 * Account sign-up and session lifecycle: register, login, refresh (rotation), logout.
 * One public method = one use case = one transaction.
 */
@Service
public class AuthService {

    /** BCrypt only reads the first 72 bytes; longer inputs are rejected rather than silently truncated. */
    static final int BCRYPT_MAX_BYTES = 72;

    private final UserRepository users;
    private final RoleRepository roles;
    private final RefreshTokenRepository refreshTokens;
    private final RefreshTokenCodec codec;
    private final SessionIssuer sessions;
    private final LoginAttemptRecorder loginAttempts;
    private final EmailVerificationService emailVerification;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    /** Compared against when the email is unknown, so response time does not reveal which emails exist. */
    private final String dummyHash;

    AuthService(UserRepository users, RoleRepository roles, RefreshTokenRepository refreshTokens,
                RefreshTokenCodec codec, SessionIssuer sessions, LoginAttemptRecorder loginAttempts,
                EmailVerificationService emailVerification, PasswordEncoder passwordEncoder, Clock clock) {
        this.users = users;
        this.roles = roles;
        this.refreshTokens = refreshTokens;
        this.codec = codec;
        this.sessions = sessions;
        this.loginAttempts = loginAttempts;
        this.emailVerification = emailVerification;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.dummyHash = passwordEncoder.encode("nova-timing-equalizer");
    }

    @Transactional
    public AuthSession register(Commands.Register command) {
        String email = EmailNormalizer.normalize(command.email());
        String phone = blankToNull(command.phone());
        if (users.existsByEmail(email)) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_USED);
        }
        if (phone != null && users.existsByPhoneAndDeletedAtIsNull(phone)) {
            throw new BusinessException(ErrorCode.PHONE_ALREADY_USED);
        }
        Role customer = roles.findByCode(Role.CUSTOMER)
                .orElseThrow(() -> new IllegalStateException("Reference role CUSTOMER is missing (V018)"));

        // A concurrent registration of the same email/phone still ends as 409: users_email_uk /
        // users_phone_uk raise 23505, which DatabaseErrorTranslator maps to the same codes.
        User user = users.save(User.registerCustomer(email, passwordEncoder.encode(command.password()),
                command.fullName().strip(), phone, customer));
        // The first verification code goes out with the account; the email is sent only after commit.
        emailVerification.issueForNewAccount(user);
        return sessions.start(user, blankToNull(command.deviceLabel()), clock.instant());
    }

    /**
     * Check order matters:
     * <ol>
     *   <li>unknown/deleted email → same answer and timing as a wrong password (no account enumeration);</li>
     *   <li>temporary brute-force lock is checked <em>before</em> the password, otherwise a locked
     *       account would still act as a password oracle;</li>
     *   <li>account status (LOCKED / DISABLED) is revealed only to someone who knows the password.</li>
     * </ol>
     */
    @Transactional
    public AuthSession login(Commands.Login command) {
        Instant now = clock.instant();
        User user = users.findByEmail(EmailNormalizer.normalize(command.email()))
                .filter(found -> found.getStatus() != UserStatus.DELETED)
                .orElse(null);
        if (user == null) {
            passwordMatches(command.password(), dummyHash);
            throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
        }
        if (user.getStatus().canSignIn() && user.isTemporarilyLocked(now)) {
            throw new BusinessException(ErrorCode.ACCOUNT_TEMPORARILY_LOCKED,
                    ErrorCode.ACCOUNT_TEMPORARILY_LOCKED.defaultMessage(),
                    Map.of("lockedUntil", user.getLockedUntil()));
        }
        if (!passwordMatches(command.password(), user.getPasswordHash())) {
            loginAttempts.recordFailure(user.getId(), now);
            throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
        }
        ensureCanSignIn(user);

        user.recordSuccessfulLogin(now);
        return sessions.start(user, blankToNull(command.deviceLabel()), now);
    }

    /**
     * Refresh-token rotation with reuse detection: the presented token is revoked (ROTATED) and a
     * successor is issued in the same family. Presenting an already-rotated token revokes the whole
     * family (REUSE_DETECTED) — the thief and the victim both have to sign in again.
     */
    @Transactional(noRollbackFor = RefreshTokenReuseDetectedException.class)
    public AuthSession refresh(String rawRefreshToken) {
        Instant now = clock.instant();
        RefreshToken token = refreshTokens.findByTokenHash(codec.hash(rawRefreshToken))
                .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN));

        if (token.isRevoked()) {
            if (token.getRevokeReason() == RevokeReason.ROTATED) {
                refreshTokens.revokeFamily(token.getFamilyId(), RevokeReason.REUSE_DETECTED, now);
                throw new RefreshTokenReuseDetectedException();
            }
            throw new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN);
        }
        if (token.isExpired(now)) {
            throw new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN);
        }
        User user = users.findWithRolesById(token.getUserId())
                .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_REFRESH_TOKEN));
        ensureCanSignIn(user);

        token.rotate(now);
        return sessions.rotate(user, token, now);
    }

    /** Ends the session the token belongs to. Idempotent: unknown or already revoked tokens are ignored. */
    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokens.findByTokenHash(codec.hash(rawRefreshToken))
                .ifPresent(token -> refreshTokens.revokeFamily(token.getFamilyId(), RevokeReason.LOGOUT, clock.instant()));
    }

    private static void ensureCanSignIn(User user) {
        switch (user.getStatus()) {
            case ACTIVE, PENDING_VERIFICATION -> { }
            case LOCKED -> throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
            case DISABLED -> throw new BusinessException(ErrorCode.ACCOUNT_DISABLED);
            case DELETED -> throw new BusinessException(ErrorCode.INVALID_CREDENTIALS);
        }
    }

    private boolean passwordMatches(String raw, String hash) {
        if (raw.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES) {
            return false;   // can never have been registered; BCrypt would reject it anyway
        }
        return passwordEncoder.matches(raw, hash);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
