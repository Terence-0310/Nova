import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository.dart';
import 'package:nova_mobile/data/services/api/api_exception.dart';
import 'package:nova_mobile/data/services/api/model/auth_api_models.dart';
import 'package:nova_mobile/data/services/storage/token_store.dart';
import 'package:nova_mobile/domain/models/user.dart';
import 'package:nova_mobile/utils/result.dart';

// ------------------------------------------------------------------ sample data

Map<String, dynamic> userJson({bool verified = false, String email = 'an@example.com'}) => {
      'id': '01a23332-7414-7caa-ab95-f96827f7c442',
      'email': email,
      'fullName': 'Nguyễn Hoài An',
      'phone': null,
      'status': verified ? 'ACTIVE' : 'PENDING_VERIFICATION',
      'emailVerified': verified,
      'roles': ['CUSTOMER'],
      'createdAt': '2026-12-02T10:00:00Z',
    };

Map<String, dynamic> authJson({String access = 'access-1', String refresh = 'refresh-1', bool verified = false}) => {
      'tokenType': 'Bearer',
      'accessToken': access,
      'accessTokenExpiresAt': '2026-12-02T10:15:00Z',
      'refreshToken': refresh,
      'refreshTokenExpiresAt': '2027-01-01T10:00:00Z',
      'user': userJson(verified: verified),
    };

Map<String, dynamic> problemJson(int status, String code, String detail, [Map<String, dynamic> extra = const {}]) =>
    {'status': status, 'title': 'x', 'code': code, 'detail': detail, 'instance': '/x', 'timestamp': 'now', ...extra};

User sampleUser({bool verified = false}) => User.fromJson(userJson(verified: verified));

// ------------------------------------------------------------------ HTTP

/// A reply of the fake server.
class FakeReply {
  const FakeReply(this.status, [this.body]);

  /// Transport failure instead of an HTTP answer.
  const FakeReply.networkError()
      : status = -1,
        body = null;

  final int status;
  final Object? body;
}

/// In-memory HTTP server for Dio: lets tests exercise the real ApiClient, JSON parsing and
/// interceptors without a backend. Records every request.
class FakeHttpAdapter implements HttpClientAdapter {
  final List<RequestOptions> requests = [];
  final Map<String, FutureOr<FakeReply> Function(RequestOptions request)> _routes = {};

  /// [method] + [path], e.g. `on('POST', '/api/v1/auth/login', (_) => FakeReply(200, {...}))`.
  void on(String method, String path, FutureOr<FakeReply> Function(RequestOptions request) handler) =>
      _routes['$method $path'] = handler;

  int count(String method, String path) => requests.where((r) => r.method == method && r.path == path).length;

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    requests.add(options);
    final handler = _routes['${options.method} ${options.path}'];
    if (handler == null) {
      return ResponseBody.fromString('{"code":"NOT_FOUND","detail":"no route"}', 404, headers: _json);
    }
    final reply = await handler(options);
    if (reply.status == -1) {
      throw DioException.connectionError(requestOptions: options, reason: 'fake network error');
    }
    return ResponseBody.fromString(reply.body == null ? '' : jsonEncode(reply.body), reply.status,
        headers: reply.body == null ? {} : _json);
  }

  static const _json = {
    Headers.contentTypeHeader: [Headers.jsonContentType],
  };

  @override
  void close({bool force = false}) {}
}

// ------------------------------------------------------------------ storage

class InMemoryTokenStore implements TokenStore {
  InMemoryTokenStore([this.tokens]);

  AuthTokens? tokens;

  @override
  Future<AuthTokens?> read() async => tokens;

  @override
  Future<void> save(AuthTokens value) async => tokens = value;

  @override
  Future<void> clear() async => tokens = null;
}

// ------------------------------------------------------------------ repository

/// Fake [AuthRepository] for view-model and widget tests: outcomes are set by the test.
class FakeAuthRepository extends AuthRepository {
  FakeAuthRepository({this._status = AuthStatus.unauthenticated, this._user});

  AuthStatus _status;
  User? _user;
  SignOutReason reason = SignOutReason.none;
  DateTime? codeSentAt;

  Result<void> loginResult = const Result.ok(null);
  Result<void> registerResult = const Result.ok(null);
  Result<CodeDispatch>? sendCodeResult;
  Result<User>? confirmResult;
  Completer<void>? loginGate; // when set, login waits for it (to observe "running")

  final List<String> calls = [];

  @override
  AuthStatus get status => _status;

  @override
  User? get currentUser => _user;

  @override
  SignOutReason get signOutReason => reason;

  @override
  DateTime? get verificationCodeSentAt => codeSentAt;

  void signIn(User user) {
    _user = user;
    _status = AuthStatus.authenticated;
    notifyListeners();
  }

  @override
  Future<void> restoreSession() async => calls.add('restore');

  @override
  Future<Result<void>> login({required String email, required String password}) async {
    calls.add('login:$email');
    await loginGate?.future;
    if (loginResult is Ok) signIn(sampleUser(verified: true));
    return loginResult;
  }

  @override
  Future<Result<void>> register(RegisterRequest request) async {
    calls.add('register:${request.email}');
    if (registerResult is Ok) {
      codeSentAt = DateTime.now(); // the backend emails the first code at registration
      signIn(sampleUser());
    }
    return registerResult;
  }

  @override
  Future<void> logout() async {
    calls.add('logout');
    _user = null;
    _status = AuthStatus.unauthenticated;
    reason = SignOutReason.userRequested;
    notifyListeners();
  }

  @override
  Future<Result<User>> reloadUser() async => Result.ok(_user!);

  @override
  Future<Result<CodeDispatch>> sendVerificationCode() async {
    calls.add('sendCode');
    if (sendCodeResult == null || sendCodeResult is Ok) codeSentAt = DateTime.now();
    return sendCodeResult ??
        Result.ok(CodeDispatch(
          sentTo: 'a***@example.com',
          expiresAt: DateTime.now().add(const Duration(minutes: 15)),
          resendAvailableAt: DateTime.now().add(const Duration(seconds: 60)),
        ));
  }

  @override
  Future<Result<User>> confirmEmail(String code) async {
    calls.add('confirm:$code');
    final result = confirmResult ?? Result.ok(_user!.copyWith(emailVerified: true, status: UserStatus.active));
    if (result case Ok(:final value)) {
      _user = value;
      notifyListeners();
    }
    return result;
  }
}

ApiException apiError(String code, {int status = 422, Map<String, Object?> properties = const {}}) =>
    ApiException(code: code, message: 'msg:$code', statusCode: status, properties: properties);
