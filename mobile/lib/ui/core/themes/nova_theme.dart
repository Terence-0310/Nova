import 'package:material_ui/material_ui.dart';

/// Colour tokens of the Nova blueprint v3.0 ("cute minimalism").
abstract final class NovaColors {
  static const primary = Color(0xFF244D5B); // Primary CTA — text, buttons
  static const brand = Color(0xFF659DBD); // Brand identity
  static const mist = Color(0xFFE2F3F1); // Backgrounds
  static const surface = Color(0xFFF5FAF8);
  static const cream = Color(0xFFFBEEC1); // Accents
  static const peach = Color(0xFFF4C9B4);
  static const lavender = Color(0xFFE6E0F1);
  static const error = Color(0xFFB3261E);
}

/// Material 3 theme built from the tokens: rounded 16–24 dp, touch targets ≥ 48 dp.
abstract final class NovaTheme {
  static const radius = 16.0;
  static const largeRadius = 24.0;
  static const minTouchTarget = 48.0;

  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: NovaColors.primary,
      primary: NovaColors.primary,
      secondary: NovaColors.brand,
      tertiary: NovaColors.peach,
      surface: NovaColors.surface,
      error: NovaColors.error,
    );
    final rounded = RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius));
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: NovaColors.surface,
      appBarTheme: const AppBarTheme(
        backgroundColor: NovaColors.surface,
        foregroundColor: NovaColors.primary,
        elevation: 0,
        centerTitle: true,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radius),
          borderSide: const BorderSide(color: NovaColors.mist, width: 1.5),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(radius),
          borderSide: const BorderSide(color: NovaColors.brand, width: 2),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          shape: rounded,
          textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), shape: rounded),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(minimumSize: const Size(minTouchTarget, minTouchTarget)),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(largeRadius),
          side: const BorderSide(color: NovaColors.mist),
        ),
      ),
      snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, shape: rounded),
    );
  }
}
