package com.nova.identity.web;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import com.nova.common.security.AuthenticatedUser;
import com.nova.identity.application.EmailVerificationService;
import com.nova.identity.application.EmailVerificationService.CodeDispatch;
import com.nova.identity.web.AuthResponses.UserResponse;

/**
 * Verifies the caller's own email. Registration already sends the first code; these endpoints
 * resend a code and confirm it. Both require a signed-in (possibly PENDING_VERIFICATION) account.
 */
@RestController
@RequestMapping("/api/v1/users/me/email-verification")
class EmailVerificationController {

    record ConfirmRequest(
            @NotBlank(message = "Mã xác thực là bắt buộc")
            @Pattern(regexp = "^\\s*[0-9]{6}\\s*$", message = "Mã xác thực gồm 6 chữ số")
            String code) {
    }

    private final EmailVerificationService verification;

    EmailVerificationController(EmailVerificationService verification) {
        this.verification = verification;
    }

    /** 202: the code is queued for delivery, not yet in the inbox. */
    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    CodeDispatch sendCode(@AuthenticationPrincipal AuthenticatedUser caller) {
        return verification.sendCode(caller.id());
    }

    @PostMapping("/confirm")
    UserResponse confirm(@AuthenticationPrincipal AuthenticatedUser caller, @Valid @RequestBody ConfirmRequest request) {
        return UserResponse.from(verification.confirm(caller.id(), request.code().strip()));
    }
}
