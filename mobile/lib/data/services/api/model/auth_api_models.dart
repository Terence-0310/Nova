import 'package:flutter/foundation.dart';

import '../../../../domain/models/user.dart';

/// Access + refresh token pair (API model, never shown in the UI).
@immutable
class AuthTokens {
  const AuthTokens({required this.accessToken, required this.refreshToken});

  final String accessToken;
  final String refreshToken;

  @override
  String toString() => 'AuthTokens(***)'; // never print tokens
}

/// Body of register / login / refresh responses.
@immutable
class AuthResponse {
  const AuthResponse({required this.tokens, required this.user});

  final AuthTokens tokens;
  final User user;

  factory AuthResponse.fromJson(Map<String, dynamic> json) {
    try {
      return AuthResponse(
        tokens: AuthTokens(
          accessToken: json['accessToken'] as String,
          refreshToken: json['refreshToken'] as String,
        ),
        user: User.fromJson(json['user'] as Map<String, dynamic>),
      );
    } on TypeError catch (e) {
      throw FormatException('Invalid auth payload: $e');
    }
  }
}

/// Answer of "send verification code": where it went and when the next one may be requested.
@immutable
class CodeDispatch {
  const CodeDispatch({required this.sentTo, required this.expiresAt, required this.resendAvailableAt});

  /// Masked address, e.g. a***@example.com.
  final String sentTo;
  final DateTime expiresAt;
  final DateTime resendAvailableAt;

  factory CodeDispatch.fromJson(Map<String, dynamic> json) {
    try {
      return CodeDispatch(
        sentTo: json['sentTo'] as String,
        expiresAt: DateTime.parse(json['expiresAt'] as String),
        resendAvailableAt: DateTime.parse(json['resendAvailableAt'] as String),
      );
    } on TypeError catch (e) {
      throw FormatException('Invalid code dispatch payload: $e');
    }
  }
}

/// Input of POST /auth/register.
@immutable
class RegisterRequest {
  const RegisterRequest({required this.email, required this.password, required this.fullName, this.phone});

  final String email;
  final String password;
  final String fullName;
  final String? phone;

  Map<String, dynamic> toJson() => {
        'email': email,
        'password': password,
        'fullName': fullName,
        if (phone != null && phone!.isNotEmpty) 'phone': phone,
        'deviceLabel': 'Nova mobile',
      };
}
