import 'package:flutter/foundation.dart';

import '../../../../data/repositories/auth/auth_repository.dart';
import '../../../../data/services/api/api_exception.dart';
import '../../../../utils/command.dart';
import '../../../../utils/result.dart';

typedef LoginCredentials = ({String email, String password});

class LoginViewModel extends ChangeNotifier {
  LoginViewModel({required AuthRepository authRepository}) : _auth = authRepository {
    login = Command1<void, LoginCredentials>(_login);
  }

  final AuthRepository _auth;

  /// On success the repository becomes authenticated and the router leaves this screen by itself.
  late final Command1<void, LoginCredentials> login;

  /// Shown once when the user lands here because the session ended on its own.
  bool get sessionExpired => _auth.signOutReason == SignOutReason.sessionExpired;

  /// Lock time of a temporarily locked account (423), to tell the user when to retry.
  DateTime? get lockedUntil {
    if (login.exception case ApiException(code: 'ACCOUNT_TEMPORARILY_LOCKED', :final properties)) {
      return DateTime.tryParse('${properties['lockedUntil']}')?.toLocal();
    }
    return null;
  }

  Future<Result<void>> _login(LoginCredentials credentials) =>
      _auth.login(email: credentials.email, password: credentials.password);

  @override
  void dispose() {
    login.dispose();
    super.dispose();
  }
}
