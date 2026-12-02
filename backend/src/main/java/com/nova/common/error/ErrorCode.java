package com.nova.common.error;

import org.springframework.http.HttpStatus;

/**
 * Stable, machine-readable error codes returned in the {@code code} field of every error body.
 * Clients branch on the code, never on the human-readable {@code detail}.
 */
public enum ErrorCode {

    // 400 — request shape
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Dữ liệu gửi lên không hợp lệ"),
    MALFORMED_REQUEST(HttpStatus.BAD_REQUEST, "Yêu cầu không đúng định dạng"),

    // 401 — who are you
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "Cần đăng nhập để thực hiện thao tác này"),
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Email hoặc mật khẩu không đúng"),
    INVALID_REFRESH_TOKEN(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn"),
    REFRESH_TOKEN_REUSED(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã bị thu hồi vì phát hiện dùng lại token cũ"),

    // 403 / 423 — you may not
    FORBIDDEN(HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này"),
    ACCOUNT_DISABLED(HttpStatus.FORBIDDEN, "Tài khoản đã bị vô hiệu hóa"),
    ACCOUNT_LOCKED(HttpStatus.FORBIDDEN, "Tài khoản đang bị khóa"),
    ACCOUNT_TEMPORARILY_LOCKED(HttpStatus.LOCKED, "Đăng nhập sai quá nhiều lần, tài khoản tạm khóa"),

    // 404 / 405 / 415
    NOT_FOUND(HttpStatus.NOT_FOUND, "Không tìm thấy tài nguyên"),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "Phương thức không được hỗ trợ"),
    UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Định dạng nội dung không được hỗ trợ"),

    // 409 — conflicts with current state (backend-handoff §15)
    EMAIL_ALREADY_USED(HttpStatus.CONFLICT, "Email đã được sử dụng"),
    PHONE_ALREADY_USED(HttpStatus.CONFLICT, "Số điện thoại đã được sử dụng"),
    DUPLICATE(HttpStatus.CONFLICT, "Dữ liệu đã tồn tại"),
    IDEMPOTENCY_CONFLICT(HttpStatus.CONFLICT, "Idempotency-Key đã được dùng với nội dung khác"),
    OUT_OF_STOCK(HttpStatus.CONFLICT, "Sản phẩm không đủ tồn kho"),
    NOT_SELLABLE(HttpStatus.CONFLICT, "Sản phẩm hiện không thể bán"),
    PRICE_CHANGED(HttpStatus.CONFLICT, "Giá sản phẩm đã thay đổi, vui lòng tải lại giỏ hàng"),
    INVALID_STATE(HttpStatus.CONFLICT, "Thao tác không hợp lệ với trạng thái hiện tại"),
    IMMUTABLE(HttpStatus.CONFLICT, "Dữ liệu này không được phép thay đổi"),
    PERIOD_OVERLAP(HttpStatus.CONFLICT, "Khoảng thời gian bị chồng lấn"),
    CONCURRENT_MODIFICATION(HttpStatus.CONFLICT, "Dữ liệu vừa được thay đổi bởi thao tác khác, vui lòng thử lại"),
    EMAIL_ALREADY_VERIFIED(HttpStatus.CONFLICT, "Email đã được xác thực"),

    // 422 — well-formed but breaks a business rule
    REFUND_EXCEEDS_COLLECTED(HttpStatus.UNPROCESSABLE_CONTENT, "Số tiền hoàn vượt quá số đã thu"),
    ADDRESS_LIMIT_REACHED(HttpStatus.UNPROCESSABLE_CONTENT, "Sổ địa chỉ đã đủ số lượng tối đa"),
    VERIFICATION_CODE_INVALID(HttpStatus.UNPROCESSABLE_CONTENT, "Mã xác thực không đúng"),
    VERIFICATION_CODE_EXPIRED(HttpStatus.UNPROCESSABLE_CONTENT, "Mã xác thực đã hết hạn hoặc không còn hiệu lực, vui lòng yêu cầu mã mới"),
    BUSINESS_RULE_VIOLATION(HttpStatus.UNPROCESSABLE_CONTENT, "Yêu cầu vi phạm quy tắc nghiệp vụ"),

    // 429 — slow down
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "Bạn thao tác quá nhanh, vui lòng thử lại sau"),

    // 5xx
    RETRY_LATER(HttpStatus.SERVICE_UNAVAILABLE, "Hệ thống đang bận, vui lòng thử lại"),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "Đã có lỗi xảy ra, vui lòng thử lại sau");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
