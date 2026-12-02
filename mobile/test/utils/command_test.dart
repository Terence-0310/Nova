import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:nova_mobile/utils/command.dart';
import 'package:nova_mobile/utils/result.dart';

void main() {
  group('Command', () {
    test('reports running while the action is in flight, then completed', () async {
      final gate = Completer<void>();
      final command = Command0<int>(() async {
        await gate.future;
        return const Result.ok(42);
      });
      final states = <bool>[];
      command.addListener(() => states.add(command.running));

      final run = command.execute();
      expect(command.running, isTrue);
      gate.complete();
      await run;

      expect(command.running, isFalse);
      expect(command.completed, isTrue);
      expect(command.error, isFalse);
      expect((command.result as Ok<int>).value, 42);
      expect(states, [true, false]);
    });

    test('a second execute while running is ignored', () async {
      var calls = 0;
      final gate = Completer<void>();
      final command = Command0<void>(() async {
        calls++;
        await gate.future;
        return const Result.ok(null);
      });

      final first = command.execute();
      await command.execute(); // ignored: returns immediately
      gate.complete();
      await first;

      expect(calls, 1);
    });

    test('exposes the exception of a failed run and can forget it', () async {
      final failure = Exception('boom');
      final command = Command1<void, String>((arg) async => Result.error(failure));

      await command.execute('x');
      expect(command.error, isTrue);
      expect(command.exception, same(failure));

      command.clearResult();
      expect(command.error, isFalse);
      expect(command.result, isNull);
    });
  });
}
