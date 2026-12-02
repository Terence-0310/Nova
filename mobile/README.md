# Nova Mobile — Flutter (Phase 03)

App khách hàng của Nova, viết bằng **Flutter 3.50 / Dart 3.14**, chạy trên **Android và iOS** (kiểm thử thêm
trên web). Kiến trúc theo **hướng dẫn chính thức của Flutter** (MVVM, repository, `provider`, `go_router`).
Lý thuyết và lý do của từng lựa chọn: [docs/03.1-ly-thuyet-va-kien-truc.md](docs/03.1-ly-thuyet-va-kien-truc.md).

| Bước | Phạm vi | Trạng thái |
|---|---|---|
| **03.1** | Khung app, theme Nova, mạng (Dio + JWT + refresh xoay vòng), lưu token an toàn; đăng ký, đăng nhập, xác thực email OTP, hồ sơ, đăng xuất | Xong: 53 test + 1 test E2E trên emulator |
| 03.2 | Sổ địa chỉ + SQLite cục bộ | Chưa làm |

## 1. Chạy

Cần: Flutter 3.50+, backend đang chạy (xem `../backend/README.md`), Mailpit nếu muốn nhận mã OTP
(`docker compose --profile mail up -d mailpit`, hộp thư http://localhost:8026).

```powershell
cd mobile
flutter pub get
flutter run -d chrome                                   # web: backend http://localhost:8080
flutter run -d emulator-5554                            # Android emulator: backend http://10.0.2.2:8080
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080   # điện thoại thật cùng mạng LAN
```

**Windows + đường dẫn có dấu:** Gradle wrapper không chạy được từ thư mục có ký tự tiếng Việt
("Thiết bị di động"). Build Android từ một ổ ảo: `subst N: "<đường dẫn tới thư mục Nova>"` rồi `cd N:\mobile`
(gỡ bằng `subst N: /d`). `scripts/test-mobile.ps1` tự làm việc này.

**iOS** cần macOS + Xcode (`flutter run -d ios`). Phần cấu hình iOS đã có sẵn (tên app, App Transport Security
cho mạng cục bộ khi dev).

Tài khoản demo (mật khẩu `NovaDemo@2026`): `an.nguyen@example.com` (đã xác thực), `new.user@example.com`
(chưa xác thực), `locked.user@example.com` (bị khóa).

## 2. Kiểm thử

```powershell
.\scripts\test-mobile.ps1                          # flutter analyze + 53 unit/widget test (không cần thiết bị)
.\scripts\test-mobile.ps1 -Device emulator-5554    # + test E2E trên emulator với backend thật và Mailpit
```

Chế độ có thiết bị: seed lại `nova_api_test` (không đụng `nova_dev`), chạy backend ở cổng 18080, test đăng ký →
đọc mã OTP thật từ Mailpit → xác thực → đăng xuất → đăng nhập lại → sai mật khẩu.

| File test | Nội dung |
|---|---|
| `test/utils/command_test.dart` (3) | Command: running/completed/error, chặn bấm hai lần |
| `test/data/api_client_test.dart` (9) | lỗi `problem+json` → `ApiException`, mất mạng, payload hỏng, gắn token, **401 → refresh một lần → gửi lại**, **3 request 401 cùng lúc → đúng 1 lần refresh**, refresh bị từ chối → hết phiên, refresh lỗi mạng → giữ phiên |
| `test/data/auth_repository_remote_test.dart` (12) | khôi phục phiên (không token / hợp lệ / bị thu hồi / mất mạng), đăng nhập, đăng ký, đăng xuất (kể cả mất mạng), xác thực email, mốc gửi mã, hết phiên từ interceptor |
| `test/ui/validators_and_routing_test.dart` (8) | luật form giống backend, bảng `redirect` theo trạng thái đăng nhập |
| `test/ui/view_models_test.dart` (13) | ViewModel với repository giả: khóa tạm, lỗi theo ô nhập, đếm ngược gửi lại, số lần thử, 429 |
| `test/ui/screens_test.dart` (8) | widget test toàn app (router + màn hình thật): validate, nút khóa khi đang gửi, lỗi server, đăng ký → xác thực → trang chủ, đăng xuất |
| `integration_test/auth_flow_test.dart` (1) | E2E trên thiết bị với backend + Mailpit thật |

## 3. Cấu trúc

```
lib/
  main.dart                    MultiProvider (DI) + MaterialApp.router
  config/                      AppConfig (--dart-define), danh sách provider
  routing/                     go_router + authRedirect (hàm thuần, có test)
  utils/                       Result<T> (sealed), Command0/Command1
  domain/models/               User (bất biến)
  data/services/api/           ApiClient (Dio), AuthInterceptor (QueuedInterceptor), AuthApiService, ApiException
  data/services/storage/       TokenStore → flutter_secure_storage (Keystore / Keychain)
  data/repositories/auth/      AuthRepository (trừu tượng, ChangeNotifier) ← AuthRepositoryRemote
  ui/core/                     theme Nova, validators, widget dùng chung
  ui/auth/{login,register,verify_email}/   view_models/ + widgets/
  ui/home/, ui/splash/
test/                          mirror lib/ + testing/fakes.dart (HTTP giả, token store, repository giả)
integration_test/              E2E trên thiết bị
```

Thư viện (đều đã phát hành > 2 tuần): `provider` 6.1.5, `go_router` 18.1.4, `dio` 5.11.1,
`flutter_secure_storage` 11.2.0, `material_ui` 1.11.1 (Material tách thành package từ Flutter 3.50).
