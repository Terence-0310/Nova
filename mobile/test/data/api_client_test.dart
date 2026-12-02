import 'package:flutter_test/flutter_test.dart';
import 'package:nova_mobile/data/services/api/api_client.dart';
import 'package:nova_mobile/data/services/api/api_exception.dart';
import 'package:nova_mobile/data/services/api/model/auth_api_models.dart';
import 'package:nova_mobile/utils/result.dart';

import '../testing/fakes.dart';

/// The real ApiClient + AuthInterceptor against an in-memory server.
void main() {
  late FakeHttpAdapter server;
  late InMemoryTokenStore tokens;
  late ApiClient client;
  late int expiredCalls;

  setUp(() {
    server = FakeHttpAdapter();
    tokens = InMemoryTokenStore(const AuthTokens(accessToken: 'access-1', refreshToken: 'refresh-1'));
    client = ApiClient(baseUrl: 'http://api.test', tokenStore: tokens, adapter: server);
    expiredCalls = 0;
    client.addSessionExpiredListener(() async => expiredCalls++);
  });

  /// /users/me answers 401 unless the request carries [validToken].
  void meAcceptsOnly(String validToken) => server.on('GET', '/api/v1/users/me', (r) {
        return r.headers['Authorization'] == 'Bearer $validToken'
            ? FakeReply(200, userJson())
            : FakeReply(401, problemJson(401, 'UNAUTHORIZED', 'Cần đăng nhập'));
      });

  group('errors', () {
    test('a problem+json body becomes an ApiException with code, message, field errors and properties', () async {
      server.on(
          'POST',
          '/x',
          (_) => FakeReply(
              422,
              problemJson(422, 'VERIFICATION_CODE_INVALID', 'Mã xác thực không đúng', {
                'remainingAttempts': 3,
                'errors': [
                  {'field': 'code', 'message': 'sai'},
                ],
              })));

      final result = await client.post('/x', (d) => d, public: true);

      final error = (result as Error).error as ApiException;
      expect(error.code, 'VERIFICATION_CODE_INVALID');
      expect(error.statusCode, 422);
      expect(error.message, 'Mã xác thực không đúng');
      expect(error.fieldErrors, {'code': 'sai'});
      expect(error.intProperty('remainingAttempts'), 3);
      expect(error.properties.containsKey('timestamp'), isFalse);
    });

    test('a transport failure becomes NETWORK_ERROR with a friendly message', () async {
      server.on('GET', '/x', (_) => const FakeReply.networkError());

      final result = await client.get('/x', (d) => d);

      final error = (result as Error).error as ApiException;
      expect(error.code, ApiException.networkError);
      expect(error.message, contains('Không kết nối được máy chủ'));
    });

    test('a malformed success payload becomes INVALID_RESPONSE instead of a crash', () async {
      server.on('GET', '/api/v1/users/me', (_) => const FakeReply(200, {'unexpected': true}));

      final result = await client.get('/api/v1/users/me', (d) => AuthResponse.fromJson(d as Map<String, dynamic>));

      expect(((result as Error).error as ApiException).code, ApiException.invalidResponse);
    });
  });

  group('access token', () {
    test('is attached to protected calls and never to public ones', () async {
      meAcceptsOnly('access-1');
      server.on('POST', '/api/v1/auth/login', (_) => FakeReply(200, authJson()));

      await client.get('/api/v1/users/me', (d) => d);
      await client.post('/api/v1/auth/login', (d) => d, body: {}, public: true);

      expect(server.requests[0].headers['Authorization'], 'Bearer access-1');
      expect(server.requests[1].headers.containsKey('Authorization'), isFalse);
    });

    test('a 401 triggers one refresh, the new tokens are stored and the call is retried', () async {
      meAcceptsOnly('access-2');
      server.on('POST', '/api/v1/auth/refresh', (_) => FakeReply(200, authJson(access: 'access-2', refresh: 'refresh-2')));

      final result = await client.get('/api/v1/users/me', (d) => d);

      expect(result, isA<Ok>());
      expect(server.count('POST', '/api/v1/auth/refresh'), 1);
      expect(server.requests.firstWhere((r) => r.path == '/api/v1/auth/refresh').data, {'refreshToken': 'refresh-1'});
      expect(tokens.tokens!.accessToken, 'access-2');
      expect(tokens.tokens!.refreshToken, 'refresh-2');
    });

    test('concurrent 401s share ONE refresh (the backend revokes a reused refresh token)', () async {
      meAcceptsOnly('access-2');
      server.on('POST', '/api/v1/auth/refresh', (_) async {
        await Future<void>.delayed(const Duration(milliseconds: 30)); // slow refresh: the others queue up
        return FakeReply(200, authJson(access: 'access-2', refresh: 'refresh-2'));
      });

      final results = await Future.wait(List.generate(3, (_) => client.get('/api/v1/users/me', (d) => d)));

      expect(results, everyElement(isA<Ok>()));
      expect(server.count('POST', '/api/v1/auth/refresh'), 1);
    });

    test('a rejected refresh ends the session and returns the original error', () async {
      meAcceptsOnly('never');
      server.on('POST', '/api/v1/auth/refresh',
          (_) => FakeReply(401, problemJson(401, 'REFRESH_TOKEN_REUSED', 'Phiên đã bị thu hồi')));

      final result = await client.get('/api/v1/users/me', (d) => d);

      expect(((result as Error).error as ApiException).statusCode, 401);
      expect(expiredCalls, 1);
    });

    test('a refresh that fails on the network keeps the session', () async {
      meAcceptsOnly('never');
      server.on('POST', '/api/v1/auth/refresh', (_) => const FakeReply.networkError());

      final result = await client.get('/api/v1/users/me', (d) => d);

      expect(result, isA<Error>());
      expect(expiredCalls, 0);
      expect(tokens.tokens, isNotNull);
    });

    test('a public endpoint answering 401 (wrong password) never triggers a refresh', () async {
      server.on('POST', '/api/v1/auth/login',
          (_) => FakeReply(401, problemJson(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng')));

      final result = await client.post('/api/v1/auth/login', (d) => d, body: {}, public: true);

      expect(((result as Error).error as ApiException).code, 'INVALID_CREDENTIALS');
      expect(server.count('POST', '/api/v1/auth/refresh'), 0);
    });
  });
}
