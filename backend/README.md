# Nova Backend — Phase 02

Spring Boot 4.1 (Java 21) modular monolith trên database v3.0 (Flyway V001–V032).
Làm từng phần, phần nào xong phần đó có test tự động + Postman.

| Bước | Phạm vi | Trạng thái |
|---|---|---|
| **02.1** | Nền tảng (cấu hình, lỗi chuẩn, bảo mật JWT, actor context) + **Identity/Auth** | Xong: 61 test JUnit, 111 assertion Postman |
| 02.2+ | Địa chỉ, xác thực email, catalog công khai, giỏ hàng, checkout… | Chưa làm |

## 1. Chạy

Cần: JDK 21, Maven 3.9+, container `nova-postgres` đang chạy và `nova_dev` đã seed (xem README gốc).

```powershell
# .env (thư mục Nova/) phải có NOVA_APP_PASSWORD và NOVA_JWT_SECRET (base64, >= 32 byte)
cd backend
mvn spring-boot:run                 # http://localhost:8080, database nova_dev, role nova_app
```

Biến tùy chọn: `NOVA_API_DB` (mặc định `nova_dev`), `NOVA_API_PORT` (8080), `NOVA_CORS_ORIGINS`.
Ứng dụng **không** chạy migration (`spring.flyway.enabled=false`); schema chỉ đổi qua `scripts/migrate-db.ps1`.
`ddl-auto=validate`: entity lệch schema thật thì app từ chối khởi động.

## 2. Kiểm thử

```powershell
.\scripts\test-backend.ps1            # tạo lại nova_api_test + migrate + mvn verify (không đụng nova_dev)
.\scripts\test-backend.ps1 -SkipDbReset
```

Integration test chạy toàn bộ ứng dụng trên PostgreSQL thật (trigger, CHECK, grant cột của `nova_app`).
Mỗi test tự đăng ký user với email ngẫu nhiên nên độc lập, không cần dọn dữ liệu. Thời gian được
điều khiển bằng `MutableClock` (hết hạn khóa, hết hạn refresh token) — không có `sleep`.

| Lớp test | Nội dung |
|---|---|
| `RegisterTest` (10) | đăng ký, chuẩn hóa email, trùng email/phone, validate, chính sách mật khẩu, JSON hỏng |
| `LoginTest` (8) | đăng nhập, sai mật khẩu = email không tồn tại, khóa sau 5 lần sai, reset bộ đếm, DISABLED/LOCKED/PENDING |
| `SessionLifecycleTest` (8) | xoay vòng refresh, phát hiện dùng lại (thu hồi cả phiên), hết hạn, logout idempotent, cô lập thiết bị |
| `AccessTokenTest` (9) | /me, thiếu/sai chữ ký/hết hạn/sai issuer/user không tồn tại/tài khoản bị khóa → 401 |
| `ActorContextTest` (3) | `nova.actor_user_id` có trong transaction của user, không rò sang transaction kế tiếp |
| `DatabaseErrorTranslatorTest` (23) | ánh xạ SQLSTATE + constraint → mã lỗi API (handoff §15) |

### Postman

`postman/Nova-API.postman_collection.json` + `postman/Nova-local.postman_environment.json`
(import cả hai vào Postman, chọn environment **Nova local**, Run collection). Chạy bằng dòng lệnh:

```powershell
npx newman run backend/postman/Nova-API.postman_collection.json -e backend/postman/Nova-local.postman_environment.json
```

36 request / 111 assertion, chạy theo thứ tự thư mục 00→06, chạy lại nhiều lần được (email sinh theo thời gian).
Collection được sinh từ `postman/build_collection.py` — sửa file Python rồi chạy lại, không sửa JSON bằng tay.

## 3. API (bước 02.1)

| Method | Path | Auth | Thành công | Lỗi chính |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | — | 201 + token | 400 `VALIDATION_FAILED`, 409 `EMAIL_ALREADY_USED` / `PHONE_ALREADY_USED` |
| POST | `/api/v1/auth/login` | — | 200 + token | 401 `INVALID_CREDENTIALS`, 423 `ACCOUNT_TEMPORARILY_LOCKED`, 403 `ACCOUNT_LOCKED` / `ACCOUNT_DISABLED` |
| POST | `/api/v1/auth/refresh` | — | 200 + token mới | 401 `INVALID_REFRESH_TOKEN` / `REFRESH_TOKEN_REUSED`, 403 tài khoản bị khóa |
| POST | `/api/v1/auth/logout` | — | 204 (idempotent) | 400 |
| GET | `/api/v1/users/me` | Bearer | 200 hồ sơ | 401 `UNAUTHORIZED` |
| GET | `/actuator/health` | — | 200 `UP` | |

Body đăng ký: `{ "email", "password", "fullName", "phone"?, "deviceLabel"? }`. Đăng nhập: `{ "email", "password", "deviceLabel"? }`.
Refresh/Logout: `{ "refreshToken" }`. Phản hồi token:

```json
{ "tokenType": "Bearer", "accessToken": "<JWT 15 phút>", "accessTokenExpiresAt": "…Z",
  "refreshToken": "<43 ký tự, 30 ngày>", "refreshTokenExpiresAt": "…Z",
  "user": { "id": "<public_id uuid>", "email": "…", "fullName": "…", "phone": null,
            "status": "ACTIVE", "emailVerified": true, "roles": ["CUSTOMER"], "createdAt": "…Z" } }
```

### Định dạng lỗi (mọi endpoint)

RFC 9457 `application/problem+json`; client rẽ nhánh theo `code`, không theo `detail` (tiếng Việt, để hiển thị):

```json
{ "status": 400, "title": "Bad Request", "code": "VALIDATION_FAILED", "detail": "Dữ liệu gửi lên không hợp lệ",
  "instance": "/api/v1/auth/register", "timestamp": "…Z",
  "errors": [ { "field": "email", "message": "Email không hợp lệ" } ] }
```

Danh sách mã: `common/error/ErrorCode.java`. Lỗi do database chặn (unique, CHECK, trigger) được dịch theo
SQLSTATE + tên constraint ở `DatabaseErrorTranslator` — không bao giờ thành 500.

## 4. Cấu trúc

```
com.nova
  common/error        ErrorCode, BusinessException, GlobalExceptionHandler, DatabaseErrorTranslator
  common/security     SecurityConfig (JWT HS256, stateless), AccessTokenIssuer, AuthenticatedUser (principal)
  common/persistence  ActorContextAspect: SET LOCAL nova.actor_user_id trong mọi transaction của user
  identity/domain     User, Role, RefreshToken + repository
  identity/application AuthService (register/login/refresh/logout), AccountService (/me, nạp principal)
  identity/web        controller + DTO request/response (tách khỏi entity)
```

Quy tắc phụ thuộc: `web → application → domain`; `common` không phụ thuộc module nghiệp vụ
(`AuthenticatedUserLoader` là cổng do identity cài đặt).

## 5. Quyết định thiết kế (bước 02.1)

1. **Access token JWT HS256 15 phút, subject = `users.public_id`.** Id bigint không rời server.
   Mỗi request nạp lại user từ DB: vô hiệu hóa tài khoản hoặc đổi role có hiệu lực ngay, không chờ token hết hạn.
2. **Refresh token mờ (256 bit ngẫu nhiên), DB chỉ lưu SHA-256.** Xoay vòng mỗi lần refresh; token cùng một
   lần đăng nhập chung `family_id`. Dùng lại token đã xoay → thu hồi cả family (`REUSE_DETECTED`) và việc thu hồi
   được commit dù request thất bại (`noRollbackFor`). Dòng token bị khóa `FOR UPDATE` nên hai refresh đồng thời
   được tuần tự hóa: request thứ hai bị coi là dùng lại → client phải tuần tự hóa việc refresh.
3. **Chống dò mật khẩu:** sai 5 lần → `locked_until = now + 15 phút` (cập nhật nguyên tử bằng một câu UPDATE, ghi
   trong transaction riêng để không bị rollback). Khóa tạm được kiểm tra *trước* mật khẩu (không thành oracle);
   trạng thái LOCKED/DISABLED chỉ lộ cho người nhập đúng mật khẩu; email không tồn tại trả lời giống hệt sai mật khẩu
   và vẫn tốn một lần BCrypt (không lộ qua thời gian phản hồi).
4. **`PENDING_VERIFICATION` được đăng nhập.** Xác thực email (bảng `account_tokens`) để bước sau; khi đó các
   chức năng cần email đã xác thực (ví dụ checkout) sẽ tự kiểm tra. Status `LOCKED` (khóa bởi quản trị) luôn chặn,
   bất kể `locked_until`.
5. **Actor context:** `ActorContextAspect` chạy *bên trong* transaction (thứ tự advice cố định ở
   `TransactionOrderConfig`) và dùng `set_config(…, true)` — giá trị chỉ sống trong transaction, không rò sang lần
   mượn connection kế tiếp. Ghi dữ liệu nhân danh user phải đi qua method `@Transactional` của service.
6. **Thời gian UTC** ở JVM, JDBC và JSON (`Instant`). JVM mặc định `Asia/Saigon` bị PostgreSQL 18 từ chối,
   nên `main` và surefire ép `UTC`.
7. **Mật khẩu:** 8–64 ký tự, ≤ 72 byte UTF-8 (giới hạn BCrypt — không cắt ngầm), có chữ và số, BCrypt cost 10
   (cùng cost với dữ liệu seed).
