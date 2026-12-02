package com.nova.identity.domain;

/** users.status (users_status_ck). */
public enum UserStatus {
    PENDING_VERIFICATION,
    ACTIVE,
    LOCKED,
    DISABLED,
    DELETED;

    /** Accounts that may sign in and use the API. Email verification is enforced per feature later. */
    public boolean canSignIn() {
        return this == ACTIVE || this == PENDING_VERIFICATION;
    }
}
