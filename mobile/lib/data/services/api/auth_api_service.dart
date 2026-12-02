import '../../../domain/models/user.dart';
import '../../../utils/result.dart';
import 'api_client.dart';
import 'model/auth_api_models.dart';

/// Identity endpoints of the backend (steps 02.1 and 02.3). Stateless: one method per endpoint.
class AuthApiService {
  AuthApiService(this._client);

  final ApiClient _client;

  Future<Result<AuthResponse>> register(RegisterRequest request) => _client.post(
        '/api/v1/auth/register',
        _authResponse,
        body: request.toJson(),
        public: true,
      );

  Future<Result<AuthResponse>> login(String email, String password) => _client.post(
        '/api/v1/auth/login',
        _authResponse,
        body: {'email': email, 'password': password, 'deviceLabel': 'Nova mobile'},
        public: true,
      );

  Future<Result<AuthResponse>> refresh(String refreshToken) => _client.refreshSession(refreshToken);

  Future<Result<void>> logout(String refreshToken) => _client.post(
        '/api/v1/auth/logout',
        (_) {},
        body: {'refreshToken': refreshToken},
        public: true,
      );

  Future<Result<User>> me() => _client.get('/api/v1/users/me', _user);

  Future<Result<CodeDispatch>> sendVerificationCode() => _client.post(
        '/api/v1/users/me/email-verification',
        (data) => CodeDispatch.fromJson(data as Map<String, dynamic>),
      );

  Future<Result<User>> confirmEmail(String code) => _client.post(
        '/api/v1/users/me/email-verification/confirm',
        _user,
        body: {'code': code},
      );

  static AuthResponse _authResponse(dynamic data) => AuthResponse.fromJson(data as Map<String, dynamic>);

  static User _user(dynamic data) => User.fromJson(data as Map<String, dynamic>);
}
