package com.nova.common.security;

import java.util.Collection;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

/** Authentication whose principal is the {@link AuthenticatedUser} (inject with {@code @AuthenticationPrincipal}). */
public class NovaAuthenticationToken extends AbstractAuthenticationToken {

    private final AuthenticatedUser user;
    private final Jwt jwt;

    public NovaAuthenticationToken(AuthenticatedUser user, Jwt jwt, Collection<? extends GrantedAuthority> authorities) {
        super(authorities);
        this.user = user;
        this.jwt = jwt;
        setAuthenticated(true);
    }

    @Override
    public AuthenticatedUser getPrincipal() {
        return user;
    }

    @Override
    public Jwt getCredentials() {
        return jwt;
    }

    @Override
    public String getName() {
        return user.publicId().toString();
    }
}
