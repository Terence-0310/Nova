package com.nova.identity.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.nova.identity.application.AuthSession;
import com.nova.identity.application.UserProfile;

/** Response bodies of the identity endpoints. {@code id} is users.public_id; the bigint id is never exposed. */
final class AuthResponses {

    private AuthResponses() {
    }

    record UserResponse(UUID id, String email, String fullName, String phone, String status,
                        boolean emailVerified, List<String> roles, Instant createdAt) {

        static UserResponse from(UserProfile profile) {
            return new UserResponse(profile.publicId(), profile.email(), profile.fullName(), profile.phone(),
                    profile.status().name(), profile.emailVerified(), profile.roles(), profile.createdAt());
        }
    }

    record AuthResponse(String tokenType, String accessToken, Instant accessTokenExpiresAt,
                        String refreshToken, Instant refreshTokenExpiresAt, UserResponse user) {

        static AuthResponse from(AuthSession session) {
            return new AuthResponse("Bearer", session.accessToken(), session.accessTokenExpiresAt(),
                    session.refreshToken(), session.refreshTokenExpiresAt(), UserResponse.from(session.user()));
        }
    }
}
