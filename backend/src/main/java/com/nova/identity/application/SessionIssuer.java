package com.nova.identity.application;

import java.time.Instant;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.nova.common.security.AccessTokenIssuer;
import com.nova.common.security.AccessTokenIssuer.AccessToken;
import com.nova.common.security.SecurityProperties;
import com.nova.identity.domain.RefreshToken;
import com.nova.identity.domain.RefreshTokenRepository;
import com.nova.identity.domain.User;

/** Issues an access token + a persisted refresh token. Must be called inside a transaction. */
@Component
class SessionIssuer {

    private final RefreshTokenRepository refreshTokens;
    private final RefreshTokenCodec codec;
    private final AccessTokenIssuer accessTokens;
    private final SecurityProperties.Jwt settings;

    SessionIssuer(RefreshTokenRepository refreshTokens, RefreshTokenCodec codec,
                  AccessTokenIssuer accessTokens, SecurityProperties properties) {
        this.refreshTokens = refreshTokens;
        this.codec = codec;
        this.accessTokens = accessTokens;
        this.settings = properties.jwt();
    }

    /** New login: starts a new rotation family. */
    AuthSession start(User user, String deviceLabel, Instant now) {
        return issue(user, UUID.randomUUID(), deviceLabel, now);
    }

    /** Refresh: the successor stays in the presented token's family and keeps its device label. */
    AuthSession rotate(User user, RefreshToken previous, Instant now) {
        return issue(user, previous.getFamilyId(), previous.getDeviceLabel(), now);
    }

    private AuthSession issue(User user, UUID familyId, String deviceLabel, Instant now) {
        String rawRefresh = codec.newToken();
        Instant refreshExpiresAt = now.plus(settings.refreshTokenTtl());
        refreshTokens.save(RefreshToken.issue(user.getId(), codec.hash(rawRefresh), familyId, deviceLabel,
                now, refreshExpiresAt));
        UserProfile profile = UserProfile.of(user);
        AccessToken access = accessTokens.issue(user.getPublicId(), profile.roles());
        return new AuthSession(profile, access.value(), access.expiresAt(), rawRefresh, refreshExpiresAt);
    }
}
