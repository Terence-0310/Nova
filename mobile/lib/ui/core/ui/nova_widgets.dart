import 'package:material_ui/material_ui.dart';

import '../../../data/services/api/api_exception.dart';
import '../../../utils/command.dart';
import '../themes/nova_theme.dart';

/// Human-readable message for any failure coming out of the data layer.
String errorMessage(Exception? error) => switch (error) {
      ApiException(:final message) => message,
      _ => 'Đã có lỗi xảy ra, vui lòng thử lại.',
    };

/// Page scaffold for the auth screens: centred, scrollable (keyboard never hides the form),
/// width-limited on tablets, web and desktop.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({super.key, required this.title, required this.subtitle, required this.child, this.appBar});

  final String title;
  final String subtitle;
  final Widget child;
  final PreferredSizeWidget? appBar;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: appBar,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const NovaLogo(),
                  const SizedBox(height: 24),
                  Text(title,
                      textAlign: TextAlign.center,
                      style: text.headlineSmall?.copyWith(color: NovaColors.primary, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 8),
                  Text(subtitle, textAlign: TextAlign.center, style: text.bodyMedium?.copyWith(color: Colors.black54)),
                  const SizedBox(height: 28),
                  child,
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class NovaLogo extends StatelessWidget {
  const NovaLogo({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          width: 72,
          height: 72,
          decoration: BoxDecoration(color: NovaColors.mist, borderRadius: BorderRadius.circular(NovaTheme.largeRadius)),
          child: const Icon(Icons.auto_awesome, color: NovaColors.primary, size: 36),
        ),
        const SizedBox(height: 12),
        Text('Nova',
            style: Theme.of(context)
                .textTheme
                .headlineMedium
                ?.copyWith(color: NovaColors.primary, fontWeight: FontWeight.w900, letterSpacing: -0.5)),
      ],
    );
  }
}

/// Filled button bound to a [Command]: shows a spinner and ignores taps while it runs.
class CommandButton extends StatelessWidget {
  const CommandButton({super.key, required this.command, required this.label, required this.onPressed});

  final Command<Object?> command;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: command,
      builder: (context, _) => FilledButton(
        onPressed: command.running ? null : onPressed,
        child: command.running
            ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
            : Text(label),
      ),
    );
  }
}

/// Error message box shown above a form.
class ErrorBanner extends StatelessWidget {
  const ErrorBanner(this.message, {super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: NovaColors.peach.withValues(alpha: 0.45),
          borderRadius: BorderRadius.circular(NovaTheme.radius),
        ),
        child: Row(
          children: [
            const Icon(Icons.error_outline, color: NovaColors.error),
            const SizedBox(width: 10),
            Expanded(child: Text(message, style: const TextStyle(color: Color(0xFF5B1A14)))),
          ],
        ),
      ),
    );
  }
}

/// Neutral information box (e.g. "your session expired").
class InfoBanner extends StatelessWidget {
  const InfoBanner(this.message, {super.key, this.icon = Icons.info_outline});

  final String message;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: NovaColors.cream, borderRadius: BorderRadius.circular(NovaTheme.radius)),
      child: Row(
        children: [
          Icon(icon, color: NovaColors.primary),
          const SizedBox(width: 10),
          Expanded(child: Text(message, style: const TextStyle(color: NovaColors.primary))),
        ],
      ),
    );
  }
}

/// Password input with a show/hide toggle. The toggle is *ephemeral* state, so it lives in this
/// widget's [State], not in a view model.
class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    required this.label,
    required this.validator,
    this.textInputAction = TextInputAction.next,
    this.onSubmitted,
    this.autofillHints = const [AutofillHints.password],
  });

  final TextEditingController controller;
  final String label;
  final FormFieldValidator<String> validator;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onSubmitted;
  final Iterable<String> autofillHints;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _obscured = true;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: widget.controller,
      obscureText: _obscured,
      validator: widget.validator,
      textInputAction: widget.textInputAction,
      onFieldSubmitted: widget.onSubmitted,
      autofillHints: widget.autofillHints,
      decoration: InputDecoration(
        labelText: widget.label,
        prefixIcon: const Icon(Icons.lock_outline),
        suffixIcon: IconButton(
          tooltip: _obscured ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
          icon: Icon(_obscured ? Icons.visibility_outlined : Icons.visibility_off_outlined),
          onPressed: () => setState(() => _obscured = !_obscured),
        ),
      ),
    );
  }
}
