package com.nova.identity.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.nova.identity.application.Commands;

/** Request bodies of /api/v1/auth. Limits mirror the CHECK constraints of nova.users. */
final class AuthRequests {

    /**
     * Same rule as the CHECK users_email_format_ck. Surrounding spaces (common from mobile keyboards)
     * are tolerated here because the service trims and lower-cases before storing.
     */
    static final String EMAIL_PATTERN = "^\\s*[^@\\s]+@[^@\\s]+\\.[^@\\s]+\\s*$";

    private AuthRequests() {
    }

    record Register(
            @NotBlank(message = "Email là bắt buộc")
            @Pattern(regexp = EMAIL_PATTERN, message = "Email không hợp lệ")
            @Size(max = 254, message = "Email tối đa 254 ký tự")
            String email,

            @NotNull(message = "Mật khẩu là bắt buộc")
            @StrongPassword
            String password,

            @NotBlank(message = "Họ tên là bắt buộc")
            @Size(max = 120, message = "Họ tên tối đa 120 ký tự")
            String fullName,

            @Pattern(regexp = "^\\+?[0-9]{9,14}$", message = "Số điện thoại gồm 9–14 chữ số, có thể bắt đầu bằng +")
            String phone,

            @Size(max = 120, message = "Tên thiết bị tối đa 120 ký tự")
            String deviceLabel) {

        Commands.Register toCommand() {
            return new Commands.Register(email, password, fullName, phone, deviceLabel);
        }
    }

    record Login(
            @NotBlank(message = "Email là bắt buộc")
            @Size(max = 254, message = "Email tối đa 254 ký tự")
            String email,

            @NotBlank(message = "Mật khẩu là bắt buộc")
            @Size(max = 256, message = "Mật khẩu quá dài")
            String password,

            @Size(max = 120, message = "Tên thiết bị tối đa 120 ký tự")
            String deviceLabel) {

        Commands.Login toCommand() {
            return new Commands.Login(email, password, deviceLabel);
        }
    }

    /** Body of /refresh and /logout. */
    record RefreshToken(
            @NotBlank(message = "refreshToken là bắt buộc")
            @Size(max = 128, message = "refreshToken không hợp lệ")
            String refreshToken) {
    }
}
