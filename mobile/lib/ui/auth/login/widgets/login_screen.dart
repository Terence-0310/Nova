import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../routing/routes.dart';
import '../../../core/ui/nova_widgets.dart';
import '../../../core/validators.dart';
import '../view_models/login_view_model.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.viewModel});

  final LoginViewModel viewModel;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    widget.viewModel.login.execute((email: _email.text, password: _password.text));
  }

  @override
  Widget build(BuildContext context) {
    final viewModel = widget.viewModel;
    return AuthScaffold(
      title: 'Chào mừng trở lại',
      subtitle: 'Đăng nhập để mua đúng món, sống đúng gu.',
      child: AutofillGroup(
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (viewModel.sessionExpired) ...[
                const InfoBanner('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', icon: Icons.schedule),
                const SizedBox(height: 16),
              ],
              ListenableBuilder(
                listenable: viewModel.login,
                builder: (context, _) {
                  if (!viewModel.login.error) return const SizedBox.shrink();
                  final until = viewModel.lockedUntil;
                  final message = until == null
                      ? errorMessage(viewModel.login.exception)
                      : '${errorMessage(viewModel.login.exception)} (đến ${_time(until)}).';
                  return Padding(padding: const EdgeInsets.only(bottom: 16), child: ErrorBanner(message));
                },
              ),
              TextFormField(
                key: const Key('login.email'),
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.email],
                validator: Validators.email,
                decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
              ),
              const SizedBox(height: 16),
              PasswordField(
                key: const Key('login.password'),
                controller: _password,
                label: 'Mật khẩu',
                validator: Validators.requiredPassword,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submit(),
              ),
              const SizedBox(height: 24),
              CommandButton(command: viewModel.login, label: 'Đăng nhập', onPressed: _submit),
              const SizedBox(height: 12),
              TextButton(
                onPressed: () => context.go(Routes.register),
                child: const Text('Chưa có tài khoản? Đăng ký'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static String _time(DateTime t) =>
      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';
}
