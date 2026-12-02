import 'package:flutter/foundation.dart';

import '../../../domain/models/user.dart';
import '../../../utils/result.dart';
import '../../services/api/model/auth_api_models.dart';

/// Where the app stands with the session.
enum AuthStatus {
  /// Startup: the stored session is being checked. The router shows the splash screen.
  unknown,
  authenticated,
  unauthenticated,
}

/// Why the user is signed out — lets the login screen explain an unexpected sign-out.
enum SignOutReason { none, userRequested, sessionExpired }

/// Single source of truth for the session and the signed-in [User].
///
/// It is a [ChangeNotifier]: view models and the router listen to it, and only this repository
/// changes the session (unidirectional data flow). Abstract so the UI can be tested with a fake.
abstract class AuthRepository extends ChangeNotifier {
  AuthStatus get status;

  /// Signed-in account; null unless [status] is [AuthStatus.authenticated].
  User? get currentUser;

  SignOutReason get signOutReason;

  /// When a verification code was last sent to the current user in this app session: at
  /// registration (the backend sends the first code itself) or by [sendVerificationCode].
  /// Null when no code was sent yet — e.g. an unverified account that just signed in.
  DateTime? get verificationCodeSentAt;

  bool get isAuthenticated => status == AuthStatus.authenticated;

  /// Restores the session saved on the device (called once at startup).
  Future<void> restoreSession();

  Future<Result<void>> login({required String email, required String password});

  Future<Result<void>> register(RegisterRequest request);

  /// Ends the session on the server (best effort) and on the device.
  Future<void> logout();

  /// Reloads the profile from the server.
  Future<Result<User>> reloadUser();

  Future<Result<CodeDispatch>> sendVerificationCode();

  /// On success the current user becomes verified (and ACTIVE).
  Future<Result<User>> confirmEmail(String code);
}
