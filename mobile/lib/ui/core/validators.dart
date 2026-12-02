import 'dart:convert';

/// Form rules, identical to the backend's (AuthRequests / StrongPassword / users CHECKs).
/// The server still decides — these only give instant feedback. Pure functions: easy to unit test.
/// Each returns an error message, or null when the value is valid (the `FormField.validator` contract).
abstract final class Validators {
  static final _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
  static final _phone = RegExp(r'^\+?[0-9]{9,14}$');
  static final _letter = RegExp(r'\p{L}', unicode: true);
  static final _digit = RegExp(r'[0-9]');
  static final _otp = RegExp(r'^[0-9]{6}$');

  static String? email(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return 'Vui lòng nhập email';
    if (v.length > 254 || !_email.hasMatch(v)) return 'Email không hợp lệ';
    return null;
  }

  /// Sign-in only checks presence: old passwords may predate the current policy.
  static String? requiredPassword(String? value) =>
      (value == null || value.isEmpty) ? 'Vui lòng nhập mật khẩu' : null;

  /// Policy for a new password: 8–64 characters, ≤ 72 UTF-8 bytes (BCrypt), a letter and a digit,
  /// no leading/trailing spaces.
  static String? newPassword(String? value) {
    final v = value ?? '';
    if (v.isEmpty) return 'Vui lòng nhập mật khẩu';
    final length = v.runes.length;
    if (length < 8 || length > 64) return 'Mật khẩu dài 8–64 ký tự';
    if (utf8.encode(v).length > 72) return 'Mật khẩu quá dài (tối đa 72 byte)';
    if (v.trim() != v) return 'Mật khẩu không được có khoảng trắng ở đầu/cuối';
    if (!_letter.hasMatch(v) || !_digit.hasMatch(v)) return 'Mật khẩu cần có ít nhất một chữ cái và một chữ số';
    return null;
  }

  static String? Function(String?) confirmPassword(String Function() original) =>
      (value) => value != original() ? 'Mật khẩu nhập lại không khớp' : null;

  static String? fullName(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return 'Vui lòng nhập họ tên';
    if (v.length > 120) return 'Họ tên tối đa 120 ký tự';
    return null;
  }

  /// Optional.
  static String? phone(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return null;
    return _phone.hasMatch(v) ? null : 'Số điện thoại gồm 9–14 chữ số, có thể bắt đầu bằng +';
  }

  static String? otp(String? value) =>
      _otp.hasMatch(value?.trim() ?? '') ? null : 'Mã xác thực gồm 6 chữ số';
}
