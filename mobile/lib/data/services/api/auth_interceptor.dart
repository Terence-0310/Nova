import 'package:dio/dio.dart';

import '../../../utils/result.dart';
import '../storage/token_store.dart';
import 'api_exception.dart';
import 'model/auth_api_models.dart';

typedef TokenRefresher = Future<Result<AuthTokens>> Function(String refreshToken);

/// Attaches the access token and recovers from its expiry.
///
/// On a 401 the access token is refreshed **once** and the request is sent again. The backend
/// rotates refresh tokens and revokes the whole session when an old one is reused, so two
/// refreshes must never run in parallel. [QueuedInterceptor] handles errors one at a time: when
/// several requests fail together, the first refreshes, the next ones see that the stored token
/// already changed and simply retry with it.
///
/// Retries and refreshes go through [_retryClient], a Dio *without* this interceptor: re-entering a
/// queued interceptor from its own error handler would deadlock the queue.
class AuthInterceptor extends QueuedInterceptor {
  AuthInterceptor({
    required this._tokenStore,
    required this._retryClient,
    required this._refresh,
    required this._onSessionExpired,
  });

  /// `Options(extra: {AuthInterceptor.public: true})` marks an endpoint that needs no token.
  static const public = 'nova.public';

  final TokenStore _tokenStore;
  final Dio _retryClient;
  final TokenRefresher _refresh;
  final Future<void> Function() _onSessionExpired;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (options.extra[public] != true) {
      final tokens = await _tokenStore.read();
      if (tokens != null) {
        options.headers['Authorization'] = _bearer(tokens.accessToken);
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final request = err.requestOptions;
    if (err.response?.statusCode != 401 || request.extra[public] == true) {
      return handler.next(err);
    }
    final current = await _tokenStore.read();
    if (current == null) {
      return handler.next(err); // signed out in the meantime
    }

    String accessToken;
    if (request.headers['Authorization'] != _bearer(current.accessToken)) {
      accessToken = current.accessToken; // already refreshed by an earlier queued error
    } else {
      switch (await _refresh(current.refreshToken)) {
        case Ok(:final value):
          await _tokenStore.save(value);
          accessToken = value.accessToken;
        case Error(:final error):
          if (error is ApiException && (error.statusCode == 401 || error.statusCode == 403)) {
            await _onSessionExpired(); // refresh token revoked/expired or account blocked
          }
          return handler.next(err); // network trouble: keep the session, report the failure
      }
    }

    try {
      final retried = await _retryClient.fetch<dynamic>(
          request.copyWith(headers: {...request.headers, 'Authorization': _bearer(accessToken)}));
      handler.resolve(retried);
    } on DioException catch (e) {
      handler.next(e);
    }
  }

  static String _bearer(String token) => 'Bearer $token';
}
