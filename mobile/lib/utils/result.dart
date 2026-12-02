/// Result of an operation that can fail: either [Ok] with a value or [Error] with an exception.
///
/// Recommended by the Flutter architecture case study: services and repositories return a
/// `Result` instead of throwing, so every caller is forced (by `switch` exhaustiveness on this
/// sealed class) to handle the failure branch explicitly.
///
/// ```dart
/// switch (await repository.login(email, password)) {
///   case Ok():    // success
///   case Error(:final error): // show error
/// }
/// ```
sealed class Result<T> {
  const Result();

  const factory Result.ok(T value) = Ok<T>;

  const factory Result.error(Exception error) = Error<T>;
}

/// Successful [Result].
final class Ok<T> extends Result<T> {
  const Ok(this.value);

  final T value;

  @override
  String toString() => 'Result<$T>.ok($value)';
}

/// Failed [Result]. Shadows `dart:core`'s `Error` on purpose, matching the official recipe.
final class Error<T> extends Result<T> {
  const Error(this.error);

  final Exception error;

  @override
  String toString() => 'Result<$T>.error($error)';
}
