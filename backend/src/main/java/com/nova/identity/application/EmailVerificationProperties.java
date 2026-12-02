package com.nova.identity.application;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * {@code nova.security.email-verification.*}. The code TTL must stay within the 7 days allowed by
 * account_tokens_expiry_ck, and max-attempts within account_tokens_failed_attempts_ck (0–10).
 */
@Validated
@ConfigurationProperties("nova.security.email-verification")
public record EmailVerificationProperties(@NotNull Duration codeTtl, @NotNull Duration resendCooldown,
                                          @Min(1) int maxCodesPerHour, @Min(1) @Max(10) int maxAttempts) {

    public EmailVerificationProperties {
        if (codeTtl != null && (codeTtl.isNegative() || codeTtl.isZero() || codeTtl.compareTo(Duration.ofDays(7)) > 0)) {
            throw new IllegalArgumentException("nova.security.email-verification.code-ttl must be between 1 s and 7 days");
        }
    }
}
