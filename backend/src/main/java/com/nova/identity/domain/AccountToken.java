package com.nova.identity.domain;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.DynamicUpdate;

/**
 * nova.account_tokens — single-use secrets sent by email (verification code, later password reset).
 * Only a keyed hash is stored. nova_app may update just consumed_at and failed_attempts (V017, V033).
 */
@Entity
@DynamicUpdate
@Table(name = "account_tokens")
public class AccountToken {

    public enum Purpose {
        EMAIL_VERIFICATION,
        PASSWORD_RESET
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "purpose", nullable = false, length = 24, updatable = false)
    private Purpose purpose;

    @Column(name = "token_hash", nullable = false, updatable = false)
    private byte[] tokenHash;

    /** Written by the application (not the column default) so it shares one clock with expires_at. */
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    @Column(name = "failed_attempts", nullable = false)
    private short failedAttempts;

    protected AccountToken() {
    }

    public static AccountToken issue(long userId, Purpose purpose, byte[] tokenHash, Instant now, Instant expiresAt) {
        AccountToken token = new AccountToken();
        token.userId = userId;
        token.purpose = purpose;
        token.tokenHash = tokenHash.clone();
        token.createdAt = now;
        token.expiresAt = expiresAt;
        return token;
    }

    /** Still accepts guesses: not used, not expired, not burned by too many wrong codes. */
    public boolean isUsable(Instant now, int maxAttempts) {
        return consumedAt == null && expiresAt.isAfter(now) && failedAttempts < maxAttempts;
    }

    public void recordFailedAttempt() {
        failedAttempts++;
    }

    public void consume(Instant now) {
        consumedAt = now;
    }

    public byte[] getTokenHash() {
        return tokenHash.clone();
    }

    public short getFailedAttempts() {
        return failedAttempts;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }
}
