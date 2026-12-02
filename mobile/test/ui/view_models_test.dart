import 'package:flutter_test/flutter_test.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository.dart';
import 'package:nova_mobile/data/services/api/api_exception.dart';
import 'package:nova_mobile/data/services/api/model/auth_api_models.dart';
import 'package:nova_mobile/ui/auth/login/view_models/login_view_model.dart';
import 'package:nova_mobile/ui/auth/register/view_models/register_view_model.dart';
import 'package:nova_mobile/ui/auth/verify_email/view_models/verify_email_view_model.dart';
import 'package:nova_mobile/ui/home/view_models/home_view_model.dart';
import 'package:nova_mobile/utils/result.dart';

import '../testing/fakes.dart';

/// View models are plain Dart: tested with a fake repository, no widgets, no network.
void main() {
  group('LoginViewModel', () {
    test('signs in through the repository', () async {
      final repository = FakeAuthRepository();
      final viewModel = LoginViewModel(authRepository: repository);

      await viewModel.login.execute((email: 'an@example.com', password: 'Secret123'));

      expect(viewModel.login.completed, isTrue);
      expect(repository.isAuthenticated, isTrue);
    });

    test('exposes the lock time of a temporarily locked account', () async {
      final repository = FakeAuthRepository()
        ..loginResult = Result.error(apiError('ACCOUNT_TEMPORARILY_LOCKED',
            status: 423, properties: {'lockedUntil': '2026-12-02T10:15:00Z'}));
      final viewModel = LoginViewModel(authRepository: repository);

      await viewModel.login.execute((email: 'an@example.com', password: 'x'));

      expect(viewModel.login.error, isTrue);
      expect(viewModel.lockedUntil, DateTime.utc(2026, 12, 2, 10, 15).toLocal());
    });

    test('knows when the previous session expired by itself', () {
      final repository = FakeAuthRepository()..reason = SignOutReason.sessionExpired;
      expect(LoginViewModel(authRepository: repository).sessionExpired, isTrue);
    });
  });

  group('RegisterViewModel', () {
    test('maps "email already used" onto the email field', () async {
      final repository = FakeAuthRepository()..registerResult = Result.error(apiError('EMAIL_ALREADY_USED', status: 409));
      final viewModel = RegisterViewModel(authRepository: repository);

      await viewModel.register.execute(const RegisterRequest(email: 'a@b.co', password: 'Secret123', fullName: 'A'));

      expect(viewModel.fieldErrors, {'email': 'msg:EMAIL_ALREADY_USED'});
    });

    test('passes the server validation errors through', () async {
      final repository = FakeAuthRepository()
        ..registerResult = const Result.error(ApiException(
            code: 'VALIDATION_FAILED', message: 'x', fieldErrors: {'password': 'Mật khẩu yếu'}));
      final viewModel = RegisterViewModel(authRepository: repository);

      await viewModel.register.execute(const RegisterRequest(email: 'a@b.co', password: 'x', fullName: 'A'));

      expect(viewModel.fieldErrors, {'password': 'Mật khẩu yếu'});
    });
  });

  group('VerifyEmailViewModel', () {
    late DateTime now;
    late FakeAuthRepository repository;

    VerifyEmailViewModel build() => VerifyEmailViewModel(authRepository: repository, now: () => now);

    setUp(() {
      now = DateTime(2026, 12, 2, 10);
      repository = FakeAuthRepository(status: AuthStatus.authenticated, user: sampleUser());
    });

    test('right after registration the resend waits 60 s from the moment the code was sent', () {
      repository.codeSentAt = now.subtract(const Duration(seconds: 15));
      final viewModel = build();
      expect(viewModel.codeSent, isTrue);
      expect(viewModel.secondsUntilResend, 45);
      expect(viewModel.canResend, isFalse);

      now = now.add(const Duration(seconds: 45));
      expect(viewModel.canResend, isTrue);
      viewModel.dispose();
    });

    test('an unverified account that just signed in has no code yet: sending is possible at once', () {
      final viewModel = build();
      expect(viewModel.codeSent, isFalse);
      expect(viewModel.canResend, isTrue);
      viewModel.dispose();
    });

    test('a wrong code shows the attempts left; the last one exhausts the code', () async {
      final viewModel = build();
      repository.confirmResult = Result.error(apiError('VERIFICATION_CODE_INVALID', properties: {'remainingAttempts': 2}));
      await viewModel.confirm.execute('000000');
      expect(viewModel.remainingAttempts, 2);
      expect(viewModel.codeExhausted, isFalse);

      repository.confirmResult = Result.error(apiError('VERIFICATION_CODE_INVALID', properties: {'remainingAttempts': 0}));
      await viewModel.confirm.execute('000000');
      expect(viewModel.codeExhausted, isTrue);
      viewModel.dispose();
    });

    test('an expired code is exhausted', () async {
      final viewModel = build();
      repository.confirmResult = Result.error(apiError('VERIFICATION_CODE_EXPIRED'));
      await viewModel.confirm.execute('123456');
      expect(viewModel.codeExhausted, isTrue);
      viewModel.dispose();
    });

    test('a new code clears the previous errors and restarts the countdown from the server time', () async {
      final viewModel = build();
      repository.confirmResult = Result.error(apiError('VERIFICATION_CODE_EXPIRED'));
      await viewModel.confirm.execute('123456');
      now = now.add(const Duration(seconds: 61));
      repository.sendCodeResult = Result.ok(CodeDispatch(
          sentTo: 'a***@example.com',
          expiresAt: now.add(const Duration(minutes: 15)),
          resendAvailableAt: now.add(const Duration(seconds: 60))));

      await viewModel.resend.execute();

      expect(viewModel.codeExhausted, isFalse);
      expect(viewModel.confirm.result, isNull);
      expect(viewModel.secondsUntilResend, 60);
      viewModel.dispose();
    });

    test('a 429 from the server sets the countdown to its Retry-After', () async {
      final viewModel = build();
      now = now.add(const Duration(seconds: 61));
      repository.sendCodeResult =
          Result.error(apiError('RATE_LIMITED', status: 429, properties: {'retryAfterSeconds': 1500}));

      await viewModel.resend.execute();

      expect(viewModel.secondsUntilResend, 1500);
      viewModel.dispose();
    });

    test('the right code verifies the user in the repository', () async {
      final viewModel = build();
      await viewModel.confirm.execute('123456');
      expect(repository.currentUser!.emailVerified, isTrue);
      viewModel.dispose();
    });
  });

  group('HomeViewModel', () {
    test('follows the repository user and logs out', () async {
      final repository = FakeAuthRepository(status: AuthStatus.authenticated, user: sampleUser());
      final viewModel = HomeViewModel(authRepository: repository);
      var notified = 0;
      viewModel.addListener(() => notified++);

      expect(viewModel.needsEmailVerification, isTrue);
      await viewModel.logout.execute();

      expect(repository.calls, contains('logout'));
      expect(viewModel.user, isNull);
      expect(notified, greaterThan(0));
      viewModel.dispose();
    });
  });
}
