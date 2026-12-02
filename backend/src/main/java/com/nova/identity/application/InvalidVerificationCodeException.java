package com.nova.identity.application;

import java.util.Map;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;

/**
 * Wrong code. The failed attempt has been counted on the token and that count must be committed
 * although the request fails — hence a dedicated type used in {@code noRollbackFor}.
 */
public class InvalidVerificationCodeException extends BusinessException {

    public InvalidVerificationCodeException(int remainingAttempts) {
        super(ErrorCode.VERIFICATION_CODE_INVALID,
                remainingAttempts > 0
                        ? ErrorCode.VERIFICATION_CODE_INVALID.defaultMessage()
                        : "Mã xác thực không đúng. Đã hết số lần thử, vui lòng yêu cầu mã mới",
                Map.of("remainingAttempts", remainingAttempts));
    }
}
