import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../data/services/api/model/auth_api_models.dart';
import '../../../../routing/routes.dart';
import '../../../core/ui/nova_widgets.dart';
import '../../../core/validators.dart';
import '../view_models/register_view_model.dart';

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key, required this.viewModel});

  final RegisterViewModel viewModel;

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _fullName = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();

  @override
  void dispose() {
    for (final c in [_fullName, _email, _phone, _password, _confirm]) {
      c.dispose();
    }
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    widget.viewModel.register.execute(RegisterRequest(
      email: _email.text.trim(),
      password: _password.text,
      fullName: _fullName.text.trim(),
      phone: _phone.text.trim().isEmpty ? null : _phone.text.trim(),
    ));
  }

  /// Editing a field the server rejected clears that server error.
  void _clearServerError(String field) {
    if (widget.viewModel.fieldErrors.containsKey(field)) widget.viewModel.register.clearResult();
  }

  @override
  Widget build(BuildContext context) {
    final viewModel = widget.viewModel;
    return ListenableBuilder(
      listenable: viewModel.register,
      builder: (context, _) {
        final serverErrors = viewModel.fieldErrors;
        final showBanner = viewModel.register.error && serverErrors.isEmpty;
        return AuthScaffold(
          title: 'Tạo tài khoản',
          subtitle: 'Chỉ mất một phút. Mã xác thực sẽ được gửi tới email của bạn.',
          child: AutofillGroup(
            child: Form(
              key: _formKey,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (showBanner) ...[
                    ErrorBanner(errorMessage(viewModel.register.exception)),
                    const SizedBox(height: 16),
                  ],
                  TextFormField(
                    key: const Key('register.fullName'),
                    controller: _fullName,
                    textInputAction: TextInputAction.next,
                    textCapitalization: TextCapitalization.words,
                    autofillHints: const [AutofillHints.name],
                    validator: Validators.fullName,
                    forceErrorText: serverErrors['fullName'],
                    decoration: const InputDecoration(labelText: 'Họ tên', prefixIcon: Icon(Icons.person_outline)),
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    key: const Key('register.email'),
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [AutofillHints.email],
                    validator: Validators.email,
                    forceErrorText: serverErrors['email'],
                    onChanged: (_) => _clearServerError('email'),
                    decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    key: const Key('register.phone'),
                    controller: _phone,
                    keyboardType: TextInputType.phone,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [AutofillHints.telephoneNumber],
                    validator: Validators.phone,
                    forceErrorText: serverErrors['phone'],
                    onChanged: (_) => _clearServerError('phone'),
                    decoration: const InputDecoration(
                        labelText: 'Số điện thoại (không bắt buộc)', prefixIcon: Icon(Icons.phone_outlined)),
                  ),
                  const SizedBox(height: 16),
                  PasswordField(
                    key: const Key('register.password'),
                    controller: _password,
                    label: 'Mật khẩu',
                    validator: Validators.newPassword,
                    autofillHints: const [AutofillHints.newPassword],
                  ),
                  const SizedBox(height: 6),
                  Text('8–64 ký tự, có ít nhất một chữ cái và một chữ số.',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(color: Colors.black54)),
                  const SizedBox(height: 16),
                  PasswordField(
                    key: const Key('register.confirm'),
                    controller: _confirm,
                    label: 'Nhập lại mật khẩu',
                    validator: Validators.confirmPassword(() => _password.text),
                    textInputAction: TextInputAction.done,
                    autofillHints: const [AutofillHints.newPassword],
                    onSubmitted: (_) => _submit(),
                  ),
                  const SizedBox(height: 24),
                  CommandButton(command: viewModel.register, label: 'Đăng ký', onPressed: _submit),
                  const SizedBox(height: 12),
                  TextButton(
                    onPressed: () => context.go(Routes.login),
                    child: const Text('Đã có tài khoản? Đăng nhập'),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
