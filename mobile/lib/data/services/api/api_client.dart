import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../../utils/result.dart';
import '../storage/token_store.dart';
import 'api_exception.dart';
import 'auth_interceptor.dart';
import 'model/auth_api_models.dart';

/// HTTP gateway to the Nova backend. Stateless apart from configuration: it turns every call
/// into a [Result] — never throws [DioException] at callers.
class ApiClient {
  ApiClient({required String baseUrl, required TokenStore tokenStore, HttpClientAdapter? adapter})
      : _tokenStore = tokenStore {
    final options = BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 15),
      contentType: Headers.jsonContentType,
      responseType: ResponseType.json,
    );
    _plain = Dio(options);
    _authorized = Dio(options);
    if (adapter != null) {
      _plain.httpClientAdapter = adapter;
      _authorized.httpClientAdapter = adapter;
    }
    _authorized.interceptors.add(AuthInterceptor(
      tokenStore: tokenStore,
      retryClient: _plain,
      refresh: (refreshToken) async => switch (await refreshSession(refreshToken)) {
        Ok(:final value) => Result.ok(value.tokens),
        Error(:final error) => Result.error(error),
      },
      onSessionExpired: _notifySessionExpired,
    ));
  }

  final TokenStore _tokenStore;
  late final Dio _plain;
  late final Dio _authorized;
  final List<AsyncCallback> _sessionExpiredListeners = [];

  TokenStore get tokenStore => _tokenStore;

  /// Called when the server rejects the refresh token: the session is over.
  void addSessionExpiredListener(AsyncCallback listener) => _sessionExpiredListeners.add(listener);

  Future<void> _notifySessionExpired() async {
    for (final listener in List.of(_sessionExpiredListeners)) {
      await listener();
    }
  }

  /// POST /auth/refresh without the auth interceptor (used by the interceptor itself and at startup).
  Future<Result<AuthResponse>> refreshSession(String refreshToken) => send(
        () => _plain.post<dynamic>('/api/v1/auth/refresh', data: {'refreshToken': refreshToken}),
        (data) => AuthResponse.fromJson(data as Map<String, dynamic>),
      );

  Future<Result<T>> get<T>(String path, T Function(dynamic data) parse, {bool public = false}) =>
      send(() => _authorized.get<dynamic>(path, options: _options(public)), parse);

  Future<Result<T>> post<T>(String path, T Function(dynamic data) parse, {Object? body, bool public = false}) =>
      send(() => _authorized.post<dynamic>(path, data: body, options: _options(public)), parse);

  static Options _options(bool public) => Options(extra: {AuthInterceptor.public: public});

  /// Runs [call] and maps both transport and payload failures to [ApiException].
  @visibleForTesting
  Future<Result<T>> send<T>(Future<Response<dynamic>> Function() call, T Function(dynamic data) parse) async {
    try {
      final response = await call();
      return Result.ok(parse(response.data));
    } on DioException catch (e) {
      return Result.error(ApiException.fromDio(e));
    } on FormatException catch (e) {
      debugPrint('Unexpected response payload: $e');
      return const Result.error(ApiException(
          code: ApiException.invalidResponse, message: 'Dữ liệu từ máy chủ không hợp lệ, vui lòng thử lại.'));
    }
  }
}
