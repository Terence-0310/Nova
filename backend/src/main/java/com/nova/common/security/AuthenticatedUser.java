package com.nova.common.security;

import java.util.Set;
import java.util.UUID;

/**
 * The caller of the current request, resolved from the access token and re-checked against
 * the database on every request (a disabled account loses access immediately).
 *
 * @param id       internal users.id — used for queries and nova.actor_user_id, never exposed in APIs
 * @param publicId users.public_id — the JWT subject and the identifier clients see
 * @param roles    platform role codes (CUSTOMER, PLATFORM_ADMIN, PLATFORM_STAFF)
 */
public record AuthenticatedUser(long id, UUID publicId, String email, Set<String> roles) {

    public AuthenticatedUser {
        roles = Set.copyOf(roles);
    }
}
