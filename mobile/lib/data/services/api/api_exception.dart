import 'package:dio/dio.dart';

/// A failed API call, normalised from the backend's RFC 9457 problem body:
///
/// ```json
/// { "status": 409, "code": "EMAIL_ALREADY_USED", "detail": "Email đã được sử dụng",
///   "errors": [ { "field": "email", "message": "…" } ], "remainingAttempts": 4 }
/// ```
///
/// Callers branch on [code] (stable), show [message] (Vietnamese, from the server) and attach
/// [fieldErrors] to form fields. Transport failures get codes of their own ([networkError], [timeout]).
class ApiException implements Exception {
  const ApiException({
    required this.code,
    required this.message,
    this.statusCode,
    this.fieldErrors = const {},
    this.properties = const {},
  });

  static const networkError = 'NETWORK_ERROR';
  static const timeout = 'TIMEOUT';
  static const unknown = 'UNKNOWN';
  static const invalidResponse = 'INVALID_RESPONSE';

  final String code;
  final String message;
  final int? statusCode;

  /// field name → message (first message per field).
  final Map<String, String> fieldErrors;

  /// Extra problem properties (remainingAttempts, retryAfterSeconds, lockedUntil…).
  final Map<String, Object?> properties;

  int? intProperty(String name) => switch (properties[name]) {
        final num value => value.toInt(),
        _ => null,
      };

  factory ApiException.fromDio(DioException e) {
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return const ApiException(code: timeout, message: 'Máy chủ phản hồi quá lâu, vui lòng thử lại.');
      case DioExceptionType.connectionError:
        return const ApiException(
            code: networkError, message: 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.');
      case DioExceptionType.badResponse:
        return ApiException.fromResponse(e.response);
      case DioExceptionType.cancel:
      case DioExceptionType.badCertificate:
      case DioExceptionType.unknown:
        return const ApiException(code: unknown, message: 'Đã có lỗi xảy ra, vui lòng thử lại.');
    }
  }

  factory ApiException.fromResponse(Response<dynamic>? response) {
    final data = response?.data;
    if (data is Map<String, dynamic> && data['code'] is String) {
      final fieldErrors = <String, String>{};
      if (data['errors'] case final List<dynamic> errors) {
        for (final item in errors) {
          if (item case {'field': final String field, 'message': final String message}) {
            fieldErrors.putIfAbsent(field, () => message);
          }
        }
      }
      return ApiException(
        code: data['code'] as String,
        message: (data['detail'] as String?) ?? 'Đã có lỗi xảy ra, vui lòng thử lại.',
        statusCode: response?.statusCode,
        fieldErrors: Map.unmodifiable(fieldErrors),
        properties: Map.unmodifiable(
            Map.fromEntries(data.entries.where((e) => !_standardKeys.contains(e.key)))),
      );
    }
    return ApiException(
      code: unknown,
      message: 'Đã có lỗi xảy ra (HTTP ${response?.statusCode ?? '?'}), vui lòng thử lại.',
      statusCode: response?.statusCode,
    );
  }

  static const _standardKeys = {'type', 'title', 'status', 'detail', 'instance', 'code', 'timestamp', 'errors'};

  @override
  String toString() => 'ApiException($code, $statusCode): $message';
}
