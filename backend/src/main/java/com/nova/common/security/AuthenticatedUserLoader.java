package com.nova.common.security;

import java.util.Optional;
import java.util.UUID;

/**
 * Port implemented by the identity module: loads the caller behind a token subject,
 * or empty when the account no longer exists or may not use the API.
 */
public interface AuthenticatedUserLoader {

    Optional<AuthenticatedUser> loadActive(UUID publicId);
}
