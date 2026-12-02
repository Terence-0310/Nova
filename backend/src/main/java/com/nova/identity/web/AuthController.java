package com.nova.identity.web;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

import com.nova.identity.application.AuthService;
import com.nova.identity.web.AuthResponses.AuthResponse;

/** Public endpoints: no access token required (see SecurityConfig.PUBLIC_POST). */
@RestController
@RequestMapping("/api/v1/auth")
class AuthController {

    private final AuthService auth;

    AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/register")
    ResponseEntity<AuthResponse> register(@Valid @RequestBody AuthRequests.Register request) {
        return tokens(HttpStatus.CREATED, AuthResponse.from(auth.register(request.toCommand())));
    }

    @PostMapping("/login")
    ResponseEntity<AuthResponse> login(@Valid @RequestBody AuthRequests.Login request) {
        return tokens(HttpStatus.OK, AuthResponse.from(auth.login(request.toCommand())));
    }

    @PostMapping("/refresh")
    ResponseEntity<AuthResponse> refresh(@Valid @RequestBody AuthRequests.RefreshToken request) {
        return tokens(HttpStatus.OK, AuthResponse.from(auth.refresh(request.refreshToken())));
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout(@Valid @RequestBody AuthRequests.RefreshToken request) {
        auth.logout(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    /** Token responses must never be cached by proxies or the client HTTP cache. */
    private static ResponseEntity<AuthResponse> tokens(HttpStatus status, AuthResponse body) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);
    }
}
