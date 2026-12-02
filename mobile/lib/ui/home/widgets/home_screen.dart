import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../domain/models/user.dart';
import '../../../routing/routes.dart';
import '../../core/themes/nova_theme.dart';
import '../../core/ui/nova_widgets.dart';
import '../view_models/home_view_model.dart';

/// Home + profile for step 03.1. Catalog and shopping come in later steps.
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key, required this.viewModel});

  final HomeViewModel viewModel;

  @override
  Widget build(BuildContext context) {
    final user = viewModel.user;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Nova', style: TextStyle(fontWeight: FontWeight.w900)),
        actions: [
          ListenableBuilder(
            listenable: viewModel.logout,
            builder: (context, _) => IconButton(
              key: const Key('home.logout'),
              tooltip: 'Đăng xuất',
              icon: const Icon(Icons.logout),
              onPressed: viewModel.logout.running ? null : viewModel.logout.execute,
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: viewModel.reload.execute,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              if (user == null)
                const Center(child: CircularProgressIndicator())
              else ...[
                if (viewModel.needsEmailVerification) ...[
                  _VerifyEmailCard(onVerify: () => context.go(Routes.verifyEmail)),
                  const SizedBox(height: 16),
                ],
                _ProfileCard(user: user),
                const SizedBox(height: 16),
                const InfoBanner('Danh mục sản phẩm và giỏ hàng sẽ có ở các bước tiếp theo.',
                    icon: Icons.storefront_outlined),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _VerifyEmailCard extends StatelessWidget {
  const _VerifyEmailCard({required this.onVerify});

  final VoidCallback onVerify;

  @override
  Widget build(BuildContext context) {
    return Card(
      color: NovaColors.cream,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            const Icon(Icons.mark_email_unread_outlined, color: NovaColors.primary),
            const SizedBox(width: 12),
            const Expanded(child: Text('Email của bạn chưa được xác thực.')),
            TextButton(key: const Key('home.verify'), onPressed: onVerify, child: const Text('Xác thực')),
          ],
        ),
      ),
    );
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.user});

  final User user;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: NovaColors.lavender,
                  child: Text(user.initial,
                      style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: NovaColors.primary)),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(user.fullName, style: text.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
                      Text(user.email, style: text.bodyMedium?.copyWith(color: Colors.black54)),
                    ],
                  ),
                ),
              ],
            ),
            const Divider(height: 32),
            _Row(icon: Icons.verified_user_outlined, label: 'Trạng thái', value: _status(user)),
            _Row(icon: Icons.phone_outlined, label: 'Điện thoại', value: user.phone ?? 'Chưa cập nhật'),
            _Row(icon: Icons.badge_outlined, label: 'Vai trò', value: user.roles.join(', ')),
          ],
        ),
      ),
    );
  }

  static String _status(User user) => switch (user.status) {
        UserStatus.active when user.emailVerified => 'Đã xác thực',
        UserStatus.active => 'Đang hoạt động',
        UserStatus.pendingVerification => 'Chờ xác thực email',
        UserStatus.locked => 'Đang bị khóa',
        UserStatus.disabled => 'Đã vô hiệu hóa',
        UserStatus.deleted || UserStatus.unknown => 'Không xác định',
      };
}

class _Row extends StatelessWidget {
  const _Row({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Icon(icon, size: 20, color: NovaColors.brand),
          const SizedBox(width: 12),
          SizedBox(width: 96, child: Text(label, style: const TextStyle(color: Colors.black54))),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}
