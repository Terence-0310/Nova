package com.nova.common.security;

import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

/** {@code nova.security.*} — validated at startup so a missing secret fails fast. */
@Validated
@ConfigurationProperties("nova.security")
public record SecurityProperties(@Valid @NotNull Jwt jwt, @Valid @NotNull Login login, @Valid @NotNull Cors cors) {

    public record Jwt(@NotBlank String secret, @NotBlank String issuer,
                      @NotNull Duration accessTokenTtl, @NotNull Duration refreshTokenTtl) {
    }

    public record Login(@Min(1) int maxFailedAttempts, @NotNull Duration lockDuration) {
    }

    public record Cors(@NotEmpty List<String> allowedOrigins) {
    }
}
