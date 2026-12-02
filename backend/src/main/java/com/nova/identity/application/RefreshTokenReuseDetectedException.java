package com.nova.identity.application;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;

/**
 * A token that was already rotated was presented again: either the client retried badly or the
 * token was stolen. The whole family is revoked, and that revocation must be committed even
 * though the request fails — hence a dedicated type used in {@code noRollbackFor}.
 */
public class RefreshTokenReuseDetectedException extends BusinessException {

    public RefreshTokenReuseDetectedException() {
        super(ErrorCode.REFRESH_TOKEN_REUSED);
    }
}
