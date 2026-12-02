package com.nova.identity.application;

import java.time.Duration;

/**
 * Published inside the transaction that stored the code; the email goes out only after that
 * transaction commits. The plain code exists only in this in-memory event and in the email.
 */
record VerificationCodeIssued(String email, String fullName, String code, Duration validFor) {

    @Override
    public String toString() {
        return "VerificationCodeIssued[email=" + email + ", code=******]";   // never log the code
    }
}
