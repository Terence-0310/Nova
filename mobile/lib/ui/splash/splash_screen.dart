import 'package:material_ui/material_ui.dart';

import '../core/ui/nova_widgets.dart';

/// Shown while the saved session is checked at startup (AuthStatus.unknown).
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [NovaLogo(), SizedBox(height: 32), CircularProgressIndicator()],
        ),
      ),
    );
  }
}
