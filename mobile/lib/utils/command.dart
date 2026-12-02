import 'package:flutter/foundation.dart';

import 'result.dart';

typedef CommandAction0<T> = Future<Result<T>> Function();
typedef CommandAction1<T, A> = Future<Result<T>> Function(A argument);

/// A user action exposed by a view model (Command pattern, Flutter architecture guide).
///
/// The view listens to it and renders one of three states:
/// * [running] — show progress, ignore further taps (a second [execute] while running is a no-op);
/// * [error]   — the last run failed, [result] holds the exception;
/// * [completed] — the last run succeeded.
abstract class Command<T> extends ChangeNotifier {
  bool _running = false;
  Result<T>? _result;

  bool get running => _running;

  /// Last result, or null if the command has not finished a run since the last [clearResult].
  Result<T>? get result => _result;

  bool get error => _result is Error;

  bool get completed => _result is Ok;

  /// The exception of the last failed run, if any.
  Exception? get exception => switch (_result) {
        Error(:final error) => error,
        _ => null,
      };

  /// Forgets the last result (e.g. after the view has shown the error).
  void clearResult() {
    _result = null;
    notifyListeners();
  }

  Future<void> _execute(CommandAction0<T> action) async {
    if (_running) return;
    _running = true;
    _result = null;
    notifyListeners();
    try {
      _result = await action();
    } finally {
      _running = false;
      notifyListeners();
    }
  }
}

/// Command without argument.
class Command0<T> extends Command<T> {
  Command0(this._action);

  final CommandAction0<T> _action;

  Future<void> execute() => _execute(_action);
}

/// Command with one argument.
class Command1<T, A> extends Command<T> {
  Command1(this._action);

  final CommandAction1<T, A> _action;

  Future<void> execute(A argument) => _execute(() => _action(argument));
}
