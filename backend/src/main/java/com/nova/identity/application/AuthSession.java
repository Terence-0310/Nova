package com.nova.identity.application;

import java.time.Instant;

/** Result of register / login / refresh: a token pair plus the account it belongs to. */
public record AuthSession(UserProfile user, String accessToken, Instant accessTokenExpiresAt,
                          String refreshToken, Instant refreshTokenExpiresAt) {
}
