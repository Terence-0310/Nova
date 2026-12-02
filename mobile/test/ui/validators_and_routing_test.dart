import 'package:flutter_test/flutter_test.dart';
import 'package:nova_mobile/data/repositories/auth/auth_repository.dart';
import 'package:nova_mobile/routing/router.dart';
import 'package:nova_mobile/routing/routes.dart';
import 'package:nova_mobile/ui/core/validators.dart';

import '../testing/fakes.dart';

void main() {
  group('Validators (same rules as the backend)', () {
    test('email', () {
      expect(Validators.email('  an@example.com '), isNull);
      expect(Validators.email(''), isNotNull);
      expect(Validators.email('not-an-email'), isNotNull);
      expect(Validators.email('a@b'), isNotNull);
    });

    test('new password policy', () {
      expect(Validators.newPassword('Secret123'), isNull);
      expect(Validators.newPassword('Mật khẩu 123'), isNull); // Vietnamese letters count as letters
      expect(Validators.newPassword('short1'), contains('8–64'));
      expect(Validators.newPassword('onlyletters'), contains('chữ số'));
      expect(Validators.newPassword('12345678'), contains('chữ cái'));
      expect(Validators.newPassword(' Secret123'), contains('khoảng trắng'));
      expect(Validators.newPassword('${'ệ' * 24}1'), contains('72 byte')); // 25 chars, 73 bytes
    });

    test('sign-in password only needs to be present', () {
      expect(Validators.requiredPassword('x'), isNull);
      expect(Validators.requiredPassword(''), isNotNull);
    });

    test('optional phone, OTP, full name, confirmation', () {
      expect(Validators.phone(''), isNull);
      expect(Validators.phone('+84901234567'), isNull);
      expect(Validators.phone('09-123'), isNotNull);
      expect(Validators.otp(' 042317 '), isNull);
      expect(Validators.otp('12ab56'), isNotNull);
      expect(Validators.fullName('  '), isNotNull);
      expect(Validators.confirmPassword(() => 'a')('b'), isNotNull);
      expect(Validators.confirmPassword(() => 'a')('a'), isNull);
    });
  });

  group('authRedirect', () {
    final unverified = sampleUser();
    final verified = sampleUser(verified: true);

    test('while the session is being restored everything waits on the splash screen', () {
      expect(authRedirect(AuthStatus.unknown, null, Routes.home), Routes.splash);
      expect(authRedirect(AuthStatus.unknown, null, Routes.splash), isNull);
    });

    test('signed out: only login and register are reachable', () {
      expect(authRedirect(AuthStatus.unauthenticated, null, Routes.home), Routes.login);
      expect(authRedirect(AuthStatus.unauthenticated, null, Routes.verifyEmail), Routes.login);
      expect(authRedirect(AuthStatus.unauthenticated, null, Routes.splash), Routes.login);
      expect(authRedirect(AuthStatus.unauthenticated, null, Routes.login), isNull);
      expect(authRedirect(AuthStatus.unauthenticated, null, Routes.register), isNull);
    });

    test('signed in and verified: auth screens lead home', () {
      expect(authRedirect(AuthStatus.authenticated, verified, Routes.login), Routes.home);
      expect(authRedirect(AuthStatus.authenticated, verified, Routes.splash), Routes.home);
      expect(authRedirect(AuthStatus.authenticated, verified, Routes.verifyEmail), Routes.home);
      expect(authRedirect(AuthStatus.authenticated, verified, Routes.home), isNull);
    });

    test('signed in but unverified: lands on verification, may still open home', () {
      expect(authRedirect(AuthStatus.authenticated, unverified, Routes.register), Routes.verifyEmail);
      expect(authRedirect(AuthStatus.authenticated, unverified, Routes.verifyEmail), isNull);
      expect(authRedirect(AuthStatus.authenticated, unverified, Routes.home), isNull);
    });
  });
}
