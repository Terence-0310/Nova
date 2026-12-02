import 'package:flutter/foundation.dart';

/// Build-time configuration (`--dart-define`), never hard-coded per developer machine.
///
/// ```
/// flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080
/// ```
class AppConfig {
  const AppConfig({required this.apiBaseUrl});

  final String apiBaseUrl;

  static const _apiBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// Default backend address for local development: the Android emulator reaches the host
  /// machine at 10.0.2.2; web, desktop and the iOS simulator use localhost.
  factory AppConfig.fromEnvironment() {
    if (_apiBaseUrl.isNotEmpty) {
      return const AppConfig(apiBaseUrl: _apiBaseUrl);
    }
    final isAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    return AppConfig(apiBaseUrl: isAndroid ? 'http://10.0.2.2:8080' : 'http://localhost:8080');
  }
}
