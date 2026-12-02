import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../data/repositories/auth/auth_repository.dart';
import '../../../../data/services/api/api_exception.dart';
import '../../../../data/services/api/model/auth_api_models.dart';
import '../../../../domain/models/user.dart';
import '../../../../utils/command.dart';
import '../../../../utils/result.dart';

/// Email verification by 6-digit code (backend 02.3).
///
/// The backend allows one code per [resendCooldown]. The countdown starts from the moment a code was
/// really sent ([AuthRepository.verificationCodeSentAt]): right after registration the button waits,
/// but an unverified account that merely signed in has received nothing yet and may send at once.
/// The server stays the authority: a 429 sets the countdown to its Retry-After.
class VerifyEmailViewModel extends ChangeNotifier {
  VerifyEmailViewModel({
    required AuthRepository authRepository,
    DateTime Function()? now,
    this.resendCooldown = const Duration(seconds: 60),
  })  : _auth = authRepository,
        _now = now ?? DateTime.now {
    confirm = Command1<User, String>(_auth.confirmEmail);
    resend = Command0<CodeDispatch>(_resend);
    final sentAt = _auth.verificationCodeSentAt;
    if (sentAt != null) _startCooldown(sentAt.add(resendCooldown));
  }

  final AuthRepository _auth;
  final DateTime Function() _now;
  final Duration resendCooldown;
  Timer? _ticker;
  DateTime? _resendAvailableAt;

  late final Command1<User, String> confirm;
  late final Command0<CodeDispatch> resend;

  String get email => _auth.currentUser?.email ?? '';

  /// A code was sent in this session, so there is something to type.
  bool get codeSent => _auth.verificationCodeSentAt != null;

  int get secondsUntilResend {
    final at = _resendAvailableAt;
    if (at == null) return 0;
    final seconds = (at.difference(_now()).inMilliseconds / 1000).ceil();
    return seconds > 0 ? seconds : 0;
  }

  bool get canResend => secondsUntilResend == 0 && !resend.running;

  /// Attempts left on the current code after a wrong entry (null when unknown).
  int? get remainingAttempts => switch (confirm.exception) {
        ApiException(code: 'VERIFICATION_CODE_INVALID') && final ApiException e => e.intProperty('remainingAttempts'),
        _ => null,
      };

  /// The current code can no longer be used (expired or too many wrong entries): ask for a new one.
  bool get codeExhausted => switch (confirm.exception) {
        ApiException(code: 'VERIFICATION_CODE_EXPIRED') => true,
        _ => remainingAttempts == 0,
      };

  Future<Result<CodeDispatch>> _resend() async {
    final result = await _auth.sendVerificationCode();
    switch (result) {
      case Ok(:final value):
        confirm.clearResult(); // a fresh code: forget the errors of the previous one
        _startCooldown(value.resendAvailableAt.toLocal());
      case Error(:final error):
        if (error is ApiException && error.code == 'RATE_LIMITED') {
          final seconds = error.intProperty('retryAfterSeconds');
          if (seconds != null) _startCooldown(_now().add(Duration(seconds: seconds)));
        }
    }
    return result;
  }

  void _startCooldown(DateTime availableAt) {
    _resendAvailableAt = availableAt;
    _ticker?.cancel();
    if (secondsUntilResend > 0) {
      _ticker = Timer.periodic(const Duration(seconds: 1), (timer) {
        if (secondsUntilResend == 0) timer.cancel();
        notifyListeners();
      });
    }
    notifyListeners();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    confirm.dispose();
    resend.dispose();
    super.dispose();
  }
}
