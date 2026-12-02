import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../routing/routes.dart';
import '../../../core/themes/nova_theme.dart';
import '../../../core/ui/nova_widgets.dart';
import '../../../core/validators.dart';
import '../view_models/verify_email_view_model.dart';

class VerifyEmailScreen extends StatefulWidget {
  const VerifyEmailScreen({super.key, required this.viewModel});

  final VerifyEmailViewModel viewModel;

  @override
  State<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends State<VerifyEmailScreen> {
  final _formKey = GlobalKey<FormState>();
  final _code = TextEditingController();

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    widget.viewModel.confirm.execute(_code.text.trim());
  }

  Future<void> _resend() async {
    await widget.viewModel.resend.execute();
    if (!mounted) return;
    final resend = widget.viewModel.resend;
    _code.clear();
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(resend.completed ? 'Đã gửi mã mới tới ${widget.viewModel.email}.' : errorMessage(resend.exception)),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final viewModel = widget.viewModel;
    return ListenableBuilder(
      listenable: Listenable.merge([viewModel, viewModel.confirm, viewModel.resend]),
      builder: (context, _) => AuthScaffold(
        title: 'Xác thực email',
        subtitle: viewModel.codeSent
            ? 'Nhập mã 6 số vừa được gửi tới ${viewModel.email}.'
            : 'Bấm "Gửi mã xác thực" để nhận mã 6 số qua ${viewModel.email}.',
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (viewModel.confirm.error) ...[
                ErrorBanner(_confirmError(viewModel)),
                const SizedBox(height: 16),
              ],
              TextFormField(
                key: const Key('verify.code'),
                controller: _code,
                enabled: !viewModel.codeExhausted,
                keyboardType: TextInputType.number,
                textAlign: TextAlign.center,
                maxLength: 6,
                autofillHints: const [AutofillHints.oneTimeCode],
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                style: const TextStyle(fontSize: 28, letterSpacing: 12, fontWeight: FontWeight.w700),
                validator: Validators.otp,
                onFieldSubmitted: (_) => _submit(),
                decoration: const InputDecoration(counterText: '', hintText: '••••••'),
              ),
              const SizedBox(height: 20),
              if (!viewModel.codeExhausted)
                CommandButton(command: viewModel.confirm, label: 'Xác thực', onPressed: _submit),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                key: const Key('verify.resend'),
                onPressed: viewModel.canResend ? _resend : null,
                icon: const Icon(Icons.refresh),
                label: Text(switch ((viewModel.codeSent, viewModel.secondsUntilResend)) {
                  (_, final s) when s > 0 => 'Gửi lại mã sau $s giây',
                  (true, _) => 'Gửi lại mã',
                  (false, _) => 'Gửi mã xác thực',
                }),
              ),
              const SizedBox(height: 12),
              TextButton(
                onPressed: () => context.go(Routes.home),
                child: const Text('Để sau'),
              ),
              const SizedBox(height: 8),
              Text(
                'Không thấy email? Kiểm tra thư mục Spam. Mã có hiệu lực 15 phút.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(color: NovaColors.primary),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static String _confirmError(VerifyEmailViewModel viewModel) {
    if (viewModel.codeExhausted) {
      return 'Mã đã hết hiệu lực. Hãy bấm "Gửi lại mã" để nhận mã mới.';
    }
    final remaining = viewModel.remainingAttempts;
    final message = errorMessage(viewModel.confirm.exception);
    return remaining == null ? message : '$message. Còn $remaining lần thử.';
  }
}
