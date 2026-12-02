import 'package:flutter/foundation.dart';

import '../../../data/repositories/auth/auth_repository.dart';
import '../../../domain/models/user.dart';
import '../../../utils/command.dart';
import '../../../utils/result.dart';

/// Home + profile. Re-exposes the repository's user, so it notifies whenever the user changes.
class HomeViewModel extends ChangeNotifier {
  HomeViewModel({required AuthRepository authRepository}) : _auth = authRepository {
    _auth.addListener(notifyListeners);
    reload = Command0<User>(_auth.reloadUser);
    logout = Command0<void>(_logout);
  }

  final AuthRepository _auth;

  late final Command0<User> reload;

  /// After it completes the repository is signed out and the router shows the login screen.
  late final Command0<void> logout;

  User? get user => _auth.currentUser;

  bool get needsEmailVerification => user != null && !user!.emailVerified;

  Future<Result<void>> _logout() async {
    await _auth.logout();
    return const Result.ok(null);
  }

  @override
  void dispose() {
    _auth.removeListener(notifyListeners);
    reload.dispose();
    logout.dispose();
    super.dispose();
  }
}
