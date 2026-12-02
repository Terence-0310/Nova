import 'package:provider/provider.dart';
import 'package:provider/single_child_widget.dart';

import '../data/repositories/auth/auth_repository.dart';
import '../data/repositories/auth/auth_repository_remote.dart';
import '../data/services/api/api_client.dart';
import '../data/services/api/auth_api_service.dart';
import '../data/services/storage/token_store.dart';
import 'app_config.dart';

/// Dependency graph of the app (dependency injection with `provider`).
///
/// Services first, then repositories built from them. View models are not registered here:
/// each screen creates its own from these repositories (see routing/router.dart).
List<SingleChildWidget> providers(AppConfig config) => [
      Provider<TokenStore>(create: (_) => SecureTokenStore()),
      Provider<ApiClient>(
        create: (context) => ApiClient(baseUrl: config.apiBaseUrl, tokenStore: context.read()),
      ),
      Provider<AuthApiService>(create: (context) => AuthApiService(context.read())),
      ChangeNotifierProvider<AuthRepository>(
        create: (context) => AuthRepositoryRemote(
          apiClient: context.read(),
          authApi: context.read(),
          tokenStore: context.read(),
        )..restoreSession(),
      ),
    ];
