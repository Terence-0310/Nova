import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository.dart';
import 'package:nova_mobile/routing/router.dart';
import 'package:nova_mobile/ui/core/themes/nova_theme.dart';
import 'package:nova_mobile/utils/result.dart';
import 'package:provider/provider.dart';

import '../testing/fakes.dart';

/// The whole UI (real router, real screens and view models) on top of a fake repository.
Future<void> pumpApp(WidgetTester tester, FakeAuthRepository repository) async {
  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.6;
  addTearDown(tester.view.reset);
  final router = buildRouter(repository);
  addTearDown(router.dispose);
  await tester.pumpWidget(ChangeNotifierProvider<AuthRepository>.value(
    value: repository,
    child: MaterialApp.router(theme: NovaTheme.light(), routerConfig: router),
  ));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('signed out: the app opens on the login screen', (tester) async {
    await pumpApp(tester, FakeAuthRepository());

    expect(find.text('Chào mừng trở lại'), findsOneWidget);
  });

  testWidgets('login form validates locally before calling the server', (tester) async {
    final repository = FakeAuthRepository();
    await pumpApp(tester, repository);

    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await tester.pump();

    expect(find.text('Vui lòng nhập email'), findsOneWidget);
    expect(find.text('Vui lòng nhập mật khẩu'), findsOneWidget);
    expect(repository.calls, isEmpty);
  });

  testWidgets('login: button disabled while running, then the router opens home', (tester) async {
    final repository = FakeAuthRepository()..loginGate = Completer<void>();
    await pumpApp(tester, repository);

    await tester.enterText(find.byKey(const Key('login.email')), 'an@example.com');
    await tester.enterText(find.byKey(const Key('login.password')), 'Secret123');
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    final button = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(button.onPressed, isNull);

    repository.loginGate!.complete();
    await tester.pumpAndSettle();

    expect(repository.calls, ['login:an@example.com']);
    expect(find.text('Nguyễn Hoài An'), findsOneWidget); // home profile
  });

  testWidgets('login error from the server is shown', (tester) async {
    final repository = FakeAuthRepository()..loginResult = Result.error(apiError('INVALID_CREDENTIALS', status: 401));
    await pumpApp(tester, repository);

    await tester.enterText(find.byKey(const Key('login.email')), 'an@example.com');
    await tester.enterText(find.byKey(const Key('login.password')), 'wrong');
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await tester.pumpAndSettle();

    expect(find.text('msg:INVALID_CREDENTIALS'), findsOneWidget);
  });

  testWidgets('register: the server error "email already used" appears under the email field', (tester) async {
    final repository = FakeAuthRepository()..registerResult = Result.error(apiError('EMAIL_ALREADY_USED', status: 409));
    await pumpApp(tester, repository);
    await tester.tap(find.text('Chưa có tài khoản? Đăng ký'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('register.fullName')), 'Trần Mai');
    await tester.enterText(find.byKey(const Key('register.email')), 'mai@example.com');
    await tester.enterText(find.byKey(const Key('register.password')), 'Secret123');
    await tester.enterText(find.byKey(const Key('register.confirm')), 'Secret123');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Đăng ký'));
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng ký'));
    await tester.pumpAndSettle();

    expect(repository.calls, ['register:mai@example.com']);
    expect(find.text('msg:EMAIL_ALREADY_USED'), findsOneWidget);
  });

  testWidgets('register success leads to the verification screen, the right code leads home', (tester) async {
    final repository = FakeAuthRepository();
    await pumpApp(tester, repository);
    await tester.tap(find.text('Chưa có tài khoản? Đăng ký'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('register.fullName')), 'Nguyễn Hoài An');
    await tester.enterText(find.byKey(const Key('register.email')), 'an@example.com');
    await tester.enterText(find.byKey(const Key('register.password')), 'Secret123');
    await tester.enterText(find.byKey(const Key('register.confirm')), 'Secret123');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Đăng ký'));
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng ký'));
    await tester.pumpAndSettle();

    expect(find.text('Xác thực email'), findsOneWidget);
    expect(find.textContaining('Gửi lại mã sau'), findsOneWidget); // countdown running

    await tester.enterText(find.byKey(const Key('verify.code')), '123456');
    await tester.tap(find.widgetWithText(FilledButton, 'Xác thực'));
    await tester.pumpAndSettle();

    expect(repository.calls.last, 'confirm:123456');
    expect(find.text('Đã xác thực'), findsOneWidget); // home profile status
  });

  testWidgets('unverified account that signs in: no code was sent yet, so sending is enabled at once',
      (tester) async {
    final repository = FakeAuthRepository(status: AuthStatus.authenticated, user: sampleUser());
    await pumpApp(tester, repository);

    expect(find.textContaining('Bấm "Gửi mã xác thực"'), findsOneWidget);
    final send = find.byKey(const Key('verify.resend'));
    expect(tester.widget<OutlinedButton>(send).onPressed, isNotNull); // the keyed widget is the button itself

    await tester.tap(send);
    await tester.pump();

    expect(repository.calls, ['sendCode']);
    expect(find.textContaining('Gửi lại mã sau'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1)); // let the snackbar timer start
  });

  testWidgets('home: unverified users see a reminder; logout returns to login', (tester) async {
    final repository = FakeAuthRepository(status: AuthStatus.authenticated, user: sampleUser());
    await pumpApp(tester, repository);
    await tester.tap(find.text('Để sau'));
    await tester.pumpAndSettle();

    expect(find.text('Email của bạn chưa được xác thực.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('home.logout')));
    await tester.pumpAndSettle();

    expect(find.text('Chào mừng trở lại'), findsOneWidget);
  });
}
