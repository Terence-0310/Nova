// End-to-end test on a real device/emulator against the real backend and Mailpit.
//
//   scripts/test-mobile.ps1  (starts everything), or manually:
//   flutter test integration_test -d emulator-5554
//
// Needs: backend on the host port 8080 (seeded database, NOT nova_dev), Mailpit on 8026.
// From the Android emulator the host is 10.0.2.2.
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nova_mobile/config/app_config.dart';
import 'package:nova_mobile/config/dependencies.dart';
import 'package:nova_mobile/data/services/storage/token_store.dart';
import 'package:nova_mobile/main.dart';
import 'package:provider/provider.dart';

const _mailpitUrl = String.fromEnvironment('MAILPIT_URL', defaultValue: 'http://10.0.2.2:8026');

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('register → code by email → verify → logout → login', (tester) async {
    await SecureTokenStore().clear(); // start signed out, whatever the previous run left
    final email = 'mobile.${DateTime.now().millisecondsSinceEpoch}@example.com';

    await tester.pumpWidget(MultiProvider(providers: providers(AppConfig.fromEnvironment()), child: const NovaApp()));
    await pumpUntilFound(tester, find.text('Chào mừng trở lại'));

    // ---- register
    await tester.tap(find.text('Chưa có tài khoản? Đăng ký'));
    await pumpUntilFound(tester, find.text('Tạo tài khoản'));
    await tester.enterText(find.byKey(const Key('register.fullName')), 'Thiết Bị Di Động');
    await tester.enterText(find.byKey(const Key('register.email')), email);
    await tester.enterText(find.byKey(const Key('register.password')), 'Secret123');
    await tester.enterText(find.byKey(const Key('register.confirm')), 'Secret123');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Đăng ký'));
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng ký'));
    await pumpUntilFound(tester, find.text('Xác thực email'));

    // ---- the code really travelled through SMTP to the inbox
    final code = await readCodeFromMailpit(email);
    expect(code, matches(RegExp(r'^[0-9]{6}$')));

    await tester.enterText(find.byKey(const Key('verify.code')), code);
    await tester.tap(find.widgetWithText(FilledButton, 'Xác thực'));
    await pumpUntilFound(tester, find.text('Đã xác thực'));
    expect(find.text('Thiết Bị Di Động'), findsOneWidget);

    // ---- logout, then sign in again with the same account
    await tester.tap(find.byKey(const Key('home.logout')));
    await pumpUntilFound(tester, find.text('Chào mừng trở lại'));
    await tester.enterText(find.byKey(const Key('login.email')), email);
    await tester.enterText(find.byKey(const Key('login.password')), 'Secret123');
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await pumpUntilFound(tester, find.text('Đã xác thực'));

    // ---- wrong password is reported by the server
    await tester.tap(find.byKey(const Key('home.logout')));
    await pumpUntilFound(tester, find.text('Chào mừng trở lại'));
    await tester.enterText(find.byKey(const Key('login.email')), email);
    await tester.enterText(find.byKey(const Key('login.password')), 'Wrong12345');
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await pumpUntilFound(tester, find.text('Email hoặc mật khẩu không đúng'));
  });
}

/// Pumps frames (real time on a device) until [finder] matches, or fails after [timeout].
Future<void> pumpUntilFound(WidgetTester tester, Finder finder,
    {Duration timeout = const Duration(seconds: 30)}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 200));
    if (finder.evaluate().isNotEmpty) return;
  }
  throw TestFailure('Timed out after $timeout waiting for $finder');
}

/// Polls Mailpit's API for the verification email and extracts the 6-digit code.
Future<String> readCodeFromMailpit(String email) async {
  final mailpit = Dio(BaseOptions(baseUrl: _mailpitUrl));
  for (var attempt = 0; attempt < 30; attempt++) {
    final search = await mailpit.get<Map<String, dynamic>>('/api/v1/search', queryParameters: {'query': 'to:$email'});
    final messages = (search.data?['messages'] as List<dynamic>?) ?? const [];
    if (messages.isNotEmpty) {
      final id = (messages.first as Map<String, dynamic>)['ID'] as String;
      final message = await mailpit.get<Map<String, dynamic>>('/api/v1/message/$id');
      final match = RegExp(r'[0-9]{6}').firstMatch(message.data!['Text'] as String);
      if (match != null) return match.group(0)!;
    }
    await Future<void>.delayed(const Duration(milliseconds: 500));
  }
  throw TestFailure('No verification email for $email in Mailpit');
}
