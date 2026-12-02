package com.nova.identity.web;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.nova.common.security.AuthenticatedUser;
import com.nova.identity.application.AccountService;
import com.nova.identity.web.AuthResponses.UserResponse;

@RestController
@RequestMapping("/api/v1/users")
class AccountController {

    private final AccountService accounts;

    AccountController(AccountService accounts) {
        this.accounts = accounts;
    }

    @GetMapping("/me")
    UserResponse me(@AuthenticationPrincipal AuthenticatedUser caller) {
        return UserResponse.from(accounts.profile(caller.id()));
    }
}
