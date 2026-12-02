package com.nova.common.security;

import java.util.List;
import java.util.UUID;

import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.stereotype.Component;

/**
 * Signature and expiry are already verified by the JWT decoder; this step maps the subject
 * (users.public_id) to a live account. Roles come from the database, not from the token,
 * so revoking a role or disabling a user takes effect on the next request.
 */
@Component
class JwtUserAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final AuthenticatedUserLoader users;

    JwtUserAuthenticationConverter(AuthenticatedUserLoader users) {
        this.users = users;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        UUID publicId = parseSubject(jwt.getSubject());
        AuthenticatedUser user = users.loadActive(publicId)
                .orElseThrow(() -> new InvalidBearerTokenException("Account is not active"));
        List<SimpleGrantedAuthority> authorities = user.roles().stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                .toList();
        return new NovaAuthenticationToken(user, jwt, authorities);
    }

    private static UUID parseSubject(String subject) {
        try {
            return UUID.fromString(subject);
        } catch (IllegalArgumentException | NullPointerException ex) {
            throw new InvalidBearerTokenException("Invalid subject");
        }
    }
}
