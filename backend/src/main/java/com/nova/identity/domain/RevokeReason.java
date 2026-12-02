package com.nova.identity.domain;

/** refresh_tokens.revoke_reason (refresh_tokens_revoke_reason_ck). */
public enum RevokeReason {
    LOGOUT,
    ROTATED,
    REUSE_DETECTED,
    PASSWORD_CHANGED,
    ADMIN
}
