package com.nova.identity.web;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/**
 * Password policy for new passwords: 8–64 characters, at most 72 UTF-8 bytes (BCrypt limit),
 * at least one letter and one digit, no leading/trailing spaces. Null is left to {@code @NotNull}.
 */
@Documented
@Constraint(validatedBy = StrongPasswordValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface StrongPassword {

    String message() default "Mật khẩu phải dài 8–64 ký tự, có ít nhất một chữ cái và một chữ số, không có khoảng trắng ở đầu/cuối";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
