package com.nova.identity.domain;

import java.time.Instant;
import java.util.UUID;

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
 * nova.refresh_tokens — one row per issued refresh token (only its SHA-256 is stored).
 * Tokens issued from one login share a {@code familyId}; rotation revokes the presented token
 * and issues the next one in the same family. nova_app may only update last_used_at,
 * revoked_at and revoke_reason, so every other column is {@code updatable = false}.
 */
@Entity
@DynamicUpdate
@Table(name = "refresh_tokens")
public class RefreshToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(name = "token_hash", nullable = false, updatable = false)
    private byte[] tokenHash;

    @Column(name = "family_id", nullable = false, updatable = false)
    private UUID familyId;

    @Column(name = "device_label", length = 120, updatable = false)
    private String deviceLabel;

    @Column(name = "issued_at", nullable = false, updatable = false)
    private Instant issuedAt;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "revoke_reason", length = 32)
    private RevokeReason revokeReason;

    protected RefreshToken() {
    }

    public static RefreshToken issue(Long userId, byte[] tokenHash, UUID familyId, String deviceLabel,
                                     Instant issuedAt, Instant expiresAt) {
        RefreshToken token = new RefreshToken();
        token.userId = userId;
        token.tokenHash = tokenHash.clone();
        token.familyId = familyId;
        token.deviceLabel = deviceLabel;
        token.issuedAt = issuedAt;
        token.expiresAt = expiresAt;
        return token;
    }

    public boolean isRevoked() {
        return revokedAt != null;
    }

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }

    /** Marks this token as exchanged for its successor. */
    public void rotate(Instant now) {
        lastUsedAt = now;
        revoke(RevokeReason.ROTATED, now);
    }

    public void revoke(RevokeReason reason, Instant now) {
        if (revokedAt == null) {
            revokedAt = now;
            revokeReason = reason;
        }
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public UUID getFamilyId() {
        return familyId;
    }

    public String getDeviceLabel() {
        return deviceLabel;
    }

    public RevokeReason getRevokeReason() {
        return revokeReason;
    }
}
