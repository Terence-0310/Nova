package com.nova.identity.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.nova.identity.domain.User;
import com.nova.identity.domain.UserStatus;

/** Read model of the signed-in account. Built inside the transaction, safe to use after it. */
public record UserProfile(UUID publicId, String email, String fullName, String phone, UserStatus status,
                          boolean emailVerified, List<String> roles, Instant createdAt) {

    static UserProfile of(User user) {
        return new UserProfile(user.getPublicId(), user.getEmail(), user.getFullName(), user.getPhone(),
                user.getStatus(), user.getEmailVerifiedAt() != null,
                user.roleCodes().stream().sorted().toList(), user.getCreatedAt());
    }
}
