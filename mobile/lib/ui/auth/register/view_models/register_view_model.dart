import 'package:flutter/foundation.dart';

import '../../../../data/repositories/auth/auth_repository.dart';
import '../../../../data/services/api/api_exception.dart';
import '../../../../data/services/api/model/auth_api_models.dart';
import '../../../../utils/command.dart';
import '../../../../utils/result.dart';

class RegisterViewModel extends ChangeNotifier {
  RegisterViewModel({required AuthRepository authRepository}) : _auth = authRepository {
    register = Command1<void, RegisterRequest>(_register);
  }

  final AuthRepository _auth;

  /// On success the backend has emailed a verification code; the router opens the verify screen.
  late final Command1<void, RegisterRequest> register;

  /// Server-side field errors of the last attempt (e.g. email already used → shown under "email").
  Map<String, String> get fieldErrors {
    final error = register.exception;
    if (error is! ApiException) return const {};
    return switch (error.code) {
      'EMAIL_ALREADY_USED' => {'email': error.message},
      'PHONE_ALREADY_USED' => {'phone': error.message},
      _ => error.fieldErrors,
    };
  }

  Future<Result<void>> _register(RegisterRequest request) => _auth.register(request);

  @override
  void dispose() {
    register.dispose();
    super.dispose();
  }
}
