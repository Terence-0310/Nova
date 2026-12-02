import '../../../domain/models/user.dart';
import '../../../utils/result.dart';
import '../../services/api/api_client.dart';
import '../../services/api/api_exception.dart';
import '../../services/api/auth_api_service.dart';
import '../../services/api/model/auth_api_models.dart';
import '../../services/storage/token_store.dart';
import 'auth_repository.dart';

/// [AuthRepository] backed by the Nova backend and the device's secure storage.
class AuthRepositoryRemote extends AuthRepository {
  AuthRepositoryRemote({required ApiClient apiClient, required AuthApiService authApi, required TokenStore tokenStore})
      : _api = authApi,
        _tokens = tokenStore {
    apiClient.addSessionExpiredListener(_onSessionExpired);
  }

  final AuthApiService _api;
  final TokenStore _tokens;

  AuthStatus _status = AuthStatus.unknown;
  User? _user;
  SignOutReason _signOutReason = SignOutReason.none;
  DateTime? _codeSentAt;

  /// Codes meaning the stored session can never work again (vs. a temporary network failure).
  static const _deadSessionCodes = {
    'INVALID_REFRESH_TOKEN',
    'REFRESH_TOKEN_REUSED',
    'ACCOUNT_LOCKED',
    'ACCOUNT_DISABLED',
  };

  @override
  AuthStatus get status => _status;

  @override
  User? get currentUser => _user;

  @override
  SignOutReason get signOutReason => _signOutReason;

  @override
  DateTime? get verificationCodeSentAt => _codeSentAt;

  @override
  Future<void> restoreSession() async {
    final tokens = await _tokens.read();
    if (tokens == null) {
      return _setSignedOut(SignOutReason.none);
    }
    switch (await _api.refresh(tokens.refreshToken)) {
      case Ok(:final value):
        await _startSession(value);
      case Error(:final error):
        if (error is ApiException && _deadSessionCodes.contains(error.code)) {
          await _tokens.clear();
        }
        // Network failure: keep the stored tokens, the user can still sign in again.
        _setSignedOut(SignOutReason.none);
    }
  }

  @override
  Future<Result<void>> login({required String email, required String password}) async {
    final result = await _api.login(email.trim(), password);
    return switch (result) {
      Ok(:final value) => _startSession(value).then((_) => const Result.ok(null)),
      Error(:final error) => Result.error(error),
    };
  }

  @override
  Future<Result<void>> register(RegisterRequest request) async {
    final result = await _api.register(request);
    return switch (result) {
      Ok(:final value) => _startSession(value, codeSent: true).then((_) => const Result.ok(null)),
      Error(:final error) => Result.error(error),
    };
  }

  @override
  Future<void> logout() async {
    final tokens = await _tokens.read();
    if (tokens != null) {
      await _api.logout(tokens.refreshToken); // best effort: signing out locally must always work
    }
    await _tokens.clear();
    _setSignedOut(SignOutReason.userRequested);
  }

  @override
  Future<Result<User>> reloadUser() async {
    final result = await _api.me();
    if (result case Ok(:final value)) {
      _setUser(value);
    }
    return result;
  }

  @override
  Future<Result<CodeDispatch>> sendVerificationCode() async {
    final result = await _api.sendVerificationCode();
    if (result is Ok) {
      _codeSentAt = DateTime.now();
      notifyListeners();
    }
    return result;
  }

  @override
  Future<Result<User>> confirmEmail(String code) async {
    final result = await _api.confirmEmail(code.trim());
    if (result case Ok(:final value)) {
      _setUser(value);
    }
    return result;
  }

  /// [codeSent]: registration — the backend has just emailed the first verification code.
  Future<void> _startSession(AuthResponse response, {bool codeSent = false}) async {
    await _tokens.save(response.tokens);
    _user = response.user;
    _codeSentAt = codeSent ? DateTime.now() : null;
    _status = AuthStatus.authenticated;
    _signOutReason = SignOutReason.none;
    notifyListeners();
  }

  Future<void> _onSessionExpired() async {
    await _tokens.clear();
    _setSignedOut(SignOutReason.sessionExpired);
  }

  void _setUser(User user) {
    _user = user;
    notifyListeners();
  }

  void _setSignedOut(SignOutReason reason) {
    _user = null;
    _codeSentAt = null;
    _status = AuthStatus.unauthenticated;
    _signOutReason = reason;
    notifyListeners();
  }
}
