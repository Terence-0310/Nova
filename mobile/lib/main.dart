import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'config/app_config.dart';
import 'config/dependencies.dart';
import 'data/repositories/auth/auth_repository.dart';
import 'routing/router.dart';
import 'ui/core/themes/nova_theme.dart';

void main() {
  final config = AppConfig.fromEnvironment();
  runApp(MultiProvider(providers: providers(config), child: const NovaApp()));
}

class NovaApp extends StatefulWidget {
  const NovaApp({super.key});

  @override
  State<NovaApp> createState() => _NovaAppState();
}

class _NovaAppState extends State<NovaApp> {
  /// Created once: rebuilding the app must not reset navigation.
  late final GoRouter _router = buildRouter(context.read<AuthRepository>());

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Nova',
      debugShowCheckedModeBanner: false,
      theme: NovaTheme.light(),
      routerConfig: _router,
    );
  }
}
