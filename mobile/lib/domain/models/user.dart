import 'package:flutter/foundation.dart';

/// Account status as returned by the backend (users.status).
enum UserStatus {
  pendingVerification,
  active,
  locked,
  disabled,
  deleted,

  /// A value this app version does not know yet (forward compatibility).
  unknown;

  static UserStatus fromApi(String? value) => switch (value) {
        'PENDING_VERIFICATION' => pendingVerification,
        'ACTIVE' => active,
        'LOCKED' => locked,
        'DISABLED' => disabled,
        'DELETED' => deleted,
        _ => unknown,
      };
}

/// The signed-in account. Immutable: a change produces a new instance ([copyWith]).
@immutable
class User {
  const User({
    required this.id,
    required this.email,
    required this.fullName,
    required this.status,
    required this.emailVerified,
    required this.roles,
    required this.createdAt,
    this.phone,
  });

  /// users.public_id (UUID). The backend never exposes its numeric id.
  final String id;
  final String email;
  final String fullName;
  final String? phone;
  final UserStatus status;
  final bool emailVerified;
  final List<String> roles;
  final DateTime createdAt;

  /// Parses the backend's UserResponse. Throws [FormatException] on a malformed payload.
  factory User.fromJson(Map<String, dynamic> json) {
    try {
      return User(
        id: json['id'] as String,
        email: json['email'] as String,
        fullName: json['fullName'] as String,
        phone: json['phone'] as String?,
        status: UserStatus.fromApi(json['status'] as String?),
        emailVerified: json['emailVerified'] as bool,
        roles: List<String>.unmodifiable(json['roles'] as List<dynamic>),
        createdAt: DateTime.parse(json['createdAt'] as String),
      );
    } on TypeError catch (e) {
      throw FormatException('Invalid user payload: $e');
    }
  }

  /// First letter of the name, for an avatar placeholder.
  String get initial => fullName.trim().isEmpty ? '?' : fullName.trim()[0].toUpperCase();

  User copyWith({bool? emailVerified, UserStatus? status}) => User(
        id: id,
        email: email,
        fullName: fullName,
        phone: phone,
        status: status ?? this.status,
        emailVerified: emailVerified ?? this.emailVerified,
        roles: roles,
        createdAt: createdAt,
      );

  @override
  bool operator ==(Object other) =>
      other is User &&
      other.id == id &&
      other.email == email &&
      other.fullName == fullName &&
      other.phone == phone &&
      other.status == status &&
      other.emailVerified == emailVerified &&
      listEquals(other.roles, roles) &&
      other.createdAt == createdAt;

  @override
  int get hashCode =>
      Object.hash(id, email, fullName, phone, status, emailVerified, Object.hashAll(roles), createdAt);

  @override
  String toString() => 'User($email, $status, verified: $emailVerified)';
}
