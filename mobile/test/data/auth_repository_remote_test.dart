import 'package:flutter_test/flutter_test.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository_remote.dart';
import 'package:nova_mobile/data/services/api/api_client.dart';
import 'package:nova_mobile/data/services/api/api_exception.dart';
import 'package:nova_mobile/data/services/api/auth_api_service.dart';
import 'package:nova_mobile/data/services/api/model/auth_api_models.dart';
import 'package:nova_mobile/utils/result.dart';

import '../testing/fakes.dart';

void main() {
  late FakeHttpAdapter server;
  late InMemoryTokenStore tokens;
  late AuthRepositoryRemote repository;
  late int notifications;

  void build([AuthTokens? stored]) {
    server = FakeHttpAdapter();
    tokens = InMemoryTokenStore(stored);
    final client = ApiClient(baseUrl: 'http://api.test', tokenStore: tokens, adapter: server);
    repository = AuthRepositoryRemote(apiClient: client, authApi: AuthApiService(client), tokenStore: tokens);
    notifications = 0;
    repository.addListener(() => notifications++);
  }

  const stored = AuthTokens(accessToken: 'old-access', refreshToken: 'old-refresh');

  group('restoreSession', () {
    test('without saved tokens the user is signed out', () async {
      build();
      await repository.restoreSession();

      expect(repository.status, AuthStatus.unauthenticated);
      expect(server.requests, isEmpty);
    });

    test('a saved session is refreshed and the user is signed in', () async {
      build(stored);
      server.on('POST', '/api/v1/auth/refresh', (_) => FakeReply(200, authJson(access: 'a2', refresh: 'r2', verified: true)));

      await repository.restoreSession();

      expect(repository.status, AuthStatus.authenticated);
      expect(repository.currentUser!.emailVerified, isTrue);
      expect(tokens.tokens!.refreshToken, 'r2');
      expect(notifications, 1);
    });

    test('a revoked session is wiped', () async {
      build(stored);
      server.on('POST', '/api/v1/auth/refresh',
          (_) => FakeReply(401, problemJson(401, 'INVALID_REFRESH_TOKEN', 'Phiên không hợp lệ')));

      await repository.restoreSession();

      expect(repository.status, AuthStatus.unauthenticated);
      expect(tokens.tokens, isNull);
    });

    test('no network at startup: signed out for now, but the saved session is kept', () async {
      build(stored);
      server.on('POST', '/api/v1/auth/refresh', (_) => const FakeReply.networkError());

      await repository.restoreSession();

      expect(repository.status, AuthStatus.unauthenticated);
      expect(tokens.tokens, isNotNull);
    });
  });

  group('login / register / logout', () {
    test('login stores the tokens and exposes the user', () async {
      build();
      server.on('POST', '/api/v1/auth/login', (_) => FakeReply(200, authJson(verified: true)));

      final result = await repository.login(email: '  an@example.com ', password: 'Secret123');

      expect(result, isA<Ok>());
      expect(repository.isAuthenticated, isTrue);
      expect(repository.currentUser!.email, 'an@example.com');
      expect(tokens.tokens!.accessToken, 'access-1');
      expect(server.requests.single.data, containsPair('email', 'an@example.com'));
    });

    test('a failed login keeps the user signed out and returns the server error', () async {
      build();
      server.on('POST', '/api/v1/auth/login',
          (_) => FakeReply(401, problemJson(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng')));

      final result = await repository.login(email: 'an@example.com', password: 'wrong');

      expect(((result as Error).error as ApiException).code, 'INVALID_CREDENTIALS');
      expect(repository.isAuthenticated, isFalse);
      expect(tokens.tokens, isNull);
    });

    test('register signs the new, unverified user in', () async {
      build();
      server.on('POST', '/api/v1/auth/register', (_) => FakeReply(201, authJson()));

      await repository.register(const RegisterRequest(email: 'an@example.com', password: 'Secret123', fullName: 'An'));

      expect(repository.isAuthenticated, isTrue);
      expect(repository.currentUser!.emailVerified, isFalse);
      expect(server.requests.single.data, isNot(contains('phone')));
    });

    test('logout revokes the session on the server and wipes the device', () async {
      build(stored);
      server.on('POST', '/api/v1/auth/logout', (_) => const FakeReply(204));

      await repository.logout();

      expect(server.requests.single.data, {'refreshToken': 'old-refresh'});
      expect(tokens.tokens, isNull);
      expect(repository.status, AuthStatus.unauthenticated);
      expect(repository.signOutReason, SignOutReason.userRequested);
    });

    test('logout still signs out locally when the server is unreachable', () async {
      build(stored);
      server.on('POST', '/api/v1/auth/logout', (_) => const FakeReply.networkError());

      await repository.logout();

      expect(tokens.tokens, isNull);
      expect(repository.status, AuthStatus.unauthenticated);
    });
  });

  test('registration records that a verification code was emailed; a plain login does not', () async {
    build();
    server.on('POST', '/api/v1/auth/register', (_) => FakeReply(201, authJson()));
    server.on('POST', '/api/v1/auth/login', (_) => FakeReply(200, authJson()));
    server.on('POST', '/api/v1/auth/logout', (_) => const FakeReply(204));

    await repository.register(const RegisterRequest(email: 'an@example.com', password: 'Secret123', fullName: 'An'));
    expect(repository.verificationCodeSentAt, isNotNull);

    await repository.logout();
    expect(repository.verificationCodeSentAt, isNull);

    await repository.login(email: 'an@example.com', password: 'Secret123');
    expect(repository.verificationCodeSentAt, isNull);
  });

  test('confirmEmail replaces the user with the verified one', () async {
    build(stored);
    server.on('POST', '/api/v1/auth/refresh', (_) => FakeReply(200, authJson()));
    server.on('POST', '/api/v1/users/me/email-verification/confirm', (_) => FakeReply(200, userJson(verified: true)));
    await repository.restoreSession();

    await repository.confirmEmail(' 123456 ');

    expect(repository.currentUser!.emailVerified, isTrue);
    expect(server.requests.last.data, {'code': '123456'});
  });

  test('when the interceptor reports an expired session the user is signed out with the reason', () async {
    build(stored);
    var refreshCalls = 0;
    server.on('POST', '/api/v1/auth/refresh', (_) {
      refreshCalls++;
      // first call (startup) succeeds, the second (after a 401) is rejected
      return refreshCalls == 1
          ? FakeReply(200, authJson(access: 'a2', refresh: 'r2'))
          : FakeReply(401, problemJson(401, 'REFRESH_TOKEN_REUSED', 'Phiên đã bị thu hồi'));
    });
    server.on('GET', '/api/v1/users/me', (_) => FakeReply(401, problemJson(401, 'UNAUTHORIZED', 'x')));
    await repository.restoreSession();

    await repository.reloadUser();

    expect(repository.status, AuthStatus.unauthenticated);
    expect(repository.signOutReason, SignOutReason.sessionExpired);
    expect(tokens.tokens, isNull);
  });
}
