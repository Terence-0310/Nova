# Nova Backend — Phase 02

Spring Boot 4.1 (Java 21) modular monolith trên database v3.0 (Flyway V001–V033).
Làm từng phần, phần nào xong phần đó có test tự động + Postman.

| Bước | Phạm vi | Trạng thái |
|---|---|---|
| **02.1** | Nền tảng (cấu hình, lỗi chuẩn, bảo mật JWT, actor context) + **Identity/Auth** | Xong |
| **02.2** | **Sổ địa chỉ giao hàng** của khách | Xong |
| **02.3** | **Xác thực email** bằng mã 6 số (SMTP thật qua Mailpit ở dev), migration V033 | Xong |
| 02.4+ | Catalog công khai, giỏ hàng, checkout… | Chưa làm |

Hiện tại: **101 test JUnit** · Postman **64 request / 184 assertion** — tất cả PASS.

## 1. Chạy

Cần: JDK 21, Maven 3.9+, container `nova-postgres` đang chạy và `nova_dev` đã seed (xem README gốc).

```powershell
# .env (thư mục Nova/) phải có NOVA_APP_PASSWORD và NOVA_JWT_SECRET (base64, >= 32 byte)
cd backend
mvn spring-boot:run                 # http://localhost:8080, database nova_dev, role nova_app
```

Biến tùy chọn: `NOVA_API_DB` (mặc định `nova_dev`), `NOVA_API_PORT` (8080), `NOVA_CORS_ORIGINS`, `NOVA_MAIL_*`.

**Email (02.3).** Mặc định gửi SMTP tới **Mailpit** cục bộ: `docker compose --profile mail up -d mailpit`, xem thư tại
http://localhost:8026. Gửi thật qua Gmail: bỏ comment khối Gmail trong `.env` (host `smtp.gmail.com:465`,
`NOVA_MAIL_SSL=true`, `NOVA_MAIL_AUTH=true`, app password). Không có SMTP nào: `NOVA_MAIL_TRANSPORT=log` (mail ghi ra log).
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
| `EmailVerificationTest` (17) | mã gửi khi đăng ký, chỉ lưu HMAC, escape HTML tên, SMTP lỗi không làm hỏng đăng ký, xác nhận → ACTIVE, sai 5 lần hủy mã, hết hạn 15 phút, mã mới vô hiệu mã cũ, cooldown 60 s + `Retry-After`, tối đa 5 mã/giờ, **đồng thời** (gửi lại song song, đoán song song) |
| `MailTemplatesTest` (4) | điền template, escape HTML, thiếu giá trị là lỗi, che email trong log |
| `AddressBookTest` (19) | tạo/sửa/xóa mềm, luôn đúng một default, thăng cấp khi xóa default, giới hạn 10, cô lập giữa user, validate, **đồng thời** (đổi default song song, tạo song song sát giới hạn) |

Các test đồng thời (địa chỉ và xác thực email) đã được kiểm chứng ngược: tạm bỏ khóa dòng user thì chúng FAIL,
có khóa thì PASS. Email trong test đi vào `CapturingEmailGateway` (không có SMTP), gửi đồng bộ để kết quả xác định.

### Postman

`postman/Nova-API.postman_collection.json` + `postman/Nova-local.postman_environment.json`. Chạy trọn gói:

```powershell
.\scripts\test-api.ps1        # seed lại nova_api_test, bật Mailpit, chạy app cổng 18080, chạy newman, tắt app
```

Chạy tay trong Postman: import cả hai file, chọn environment **Nova local**, app chạy trên một database **đã seed**
(khuyến nghị `NOVA_API_DB=nova_api_test` sau `seed-db.ps1 -Reset -Database nova_api_test`) và Mailpit đang bật.
**Không chạy collection vào `nova_dev`**: mỗi lần chạy đăng ký user mới, làm lệch dữ liệu demo (TC-DAT-003).

64 request / 184 assertion, thư mục 00→08. Thư mục 08 đọc mã OTP thật từ Mailpit qua API của nó
(`/api/v1/search`, `/api/v1/message/{id}`), nên kiểm tra trọn đường SMTP → hộp thư → xác nhận.
Collection được sinh từ `postman/build_collection.py` — sửa file Python rồi chạy lại, không sửa JSON bằng tay.

## 3. API

| Method | Path | Auth | Thành công | Lỗi chính |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | — | 201 + token | 400 `VALIDATION_FAILED`, 409 `EMAIL_ALREADY_USED` / `PHONE_ALREADY_USED` |
| POST | `/api/v1/auth/login` | — | 200 + token | 401 `INVALID_CREDENTIALS`, 423 `ACCOUNT_TEMPORARILY_LOCKED`, 403 `ACCOUNT_LOCKED` / `ACCOUNT_DISABLED` |
| POST | `/api/v1/auth/refresh` | — | 200 + token mới | 401 `INVALID_REFRESH_TOKEN` / `REFRESH_TOKEN_REUSED`, 403 tài khoản bị khóa |
| POST | `/api/v1/auth/logout` | — | 204 (idempotent) | 400 |
| GET | `/api/v1/users/me` | Bearer | 200 hồ sơ | 401 `UNAUTHORIZED` |
| GET | `/actuator/health` | — | 200 `UP` | |
| POST | `/api/v1/users/me/email-verification` | Bearer | 202 `{sentTo, expiresAt, resendAvailableAt}` | 409 `EMAIL_ALREADY_VERIFIED`, 429 `RATE_LIMITED` + `Retry-After` |
| POST | `/api/v1/users/me/email-verification/confirm` | Bearer | 200 hồ sơ (`emailVerified: true`, `ACTIVE`) | 400, 409, 422 `VERIFICATION_CODE_INVALID` (+`remainingAttempts`) / `VERIFICATION_CODE_EXPIRED` |
| GET | `/api/v1/users/me/addresses` | Bearer | 200 danh sách (default trước, rồi mới nhất) | 401 |
| POST | `/api/v1/users/me/addresses` | Bearer | 201 + `Location` | 400, 422 `ADDRESS_LIMIT_REACHED` |
| GET | `/api/v1/users/me/addresses/{id}` | Bearer | 200 | 404 `NOT_FOUND` (không tồn tại / đã xóa / của người khác) |
| PUT | `/api/v1/users/me/addresses/{id}` | Bearer | 200 (thay toàn bộ nội dung, giữ cờ default) | 400, 404 |
| POST | `/api/v1/users/me/addresses/{id}/default` | Bearer | 200 (idempotent) | 404 |
| DELETE | `/api/v1/users/me/addresses/{id}` | Bearer | 204 (xóa mềm) | 404 |

Body đăng ký: `{ "email", "password", "fullName", "phone"?, "deviceLabel"? }`. Đăng nhập: `{ "email", "password", "deviceLabel"? }`.
Refresh/Logout: `{ "refreshToken" }`.
Địa chỉ: `{ "label"?, "recipientName", "recipientPhone", "province", "ward", "addressLine", "isDefault"? }`
(`isDefault` chỉ dùng khi tạo; đổi default qua `POST …/{id}/default`). Phản hồi token:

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
  common/mail         EmailGateway (SMTP | log), MailDispatcher (gửi nền, nuốt lỗi + log), MailTemplates (escape HTML)
  identity/domain     User, Role, RefreshToken, Address, AccountToken + repository
  identity/application AuthService, AccountService, AddressBookService, EmailVerificationService
  identity/web        controller + DTO request/response (tách khỏi entity)
resources/templates/mail   template HTML email (màu Nova)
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

## 6. Quyết định thiết kế (bước 02.2 — sổ địa chỉ)

1. **Chỉ sổ địa chỉ của chính người gọi** (`/users/me/addresses`); không có `userId` trong request. Mọi truy vấn
   lọc `user_id = người gọi`, nên id của người khác trả **404** (không phải 403 — không xác nhận id đó tồn tại).
2. **Luôn đúng một default khi sổ không rỗng:** địa chỉ đầu tiên tự thành default; xóa default thì địa chỉ được
   tạo gần nhất còn lại được thăng cấp; sổ rỗng thì không có default. PUT không đổi cờ default.
3. **Xóa mềm** (`deleted_at`): `nova_app` không có quyền DELETE; đơn hàng dùng snapshot riêng nên xóa/sửa
   địa chỉ không ảnh hưởng đơn cũ. Xóa lần hai → 404.
4. **Tối đa 10 địa chỉ đang dùng** mỗi tài khoản (quy tắc backend, handoff §18 — database không giới hạn) → 422.
5. **Chống race:** mọi thao tác ghi khóa dòng `users` của chủ sổ (`SELECT … FOR NO KEY UPDATE`) trước khi đọc/ghi,
   nên các request song song của cùng user được tuần tự hóa. Đổi default chạy *một* câu UPDATE bỏ default cũ trước
   khi đặt default mới, nên unique index `addresses_one_default_per_user_uk` không bao giờ thấy hai default.
   Index đó và CHECK `addresses_default_not_deleted_ck` vẫn là lưới an toàn cuối.
6. **Id địa chỉ là `bigint`** trên URL: bảng không có `public_id`, và việc luôn lọc theo chủ sổ khiến id của người
   khác không dùng được. Nếu sau này cần giấu số lượng bản ghi, thêm `public_id` bằng migration mới (V033+).
7. **Tỉnh/phường là văn bản tự do** (theo cấu trúc 2 cấp từ 01/07/2025), chưa kiểm tra theo danh mục hành chính —
   sẽ làm khi có bảng danh mục chính thức.

## 7. Quyết định thiết kế (bước 02.3 — xác thực email)

1. **Mã OTP 6 số nhập trong app**, không dùng link như TERENCE: app Flutter không phải web, link cần deep link.
   Đăng ký tự gửi mã đầu tiên; `POST /email-verification` để gửi lại.
2. **Chỉ lưu HMAC-SHA256** của mã, khóa bí mật suy ra từ `NOVA_JWT_SECRET` với nhãn riêng (hai mục đích không dùng chung
   khóa), gắn với user + mục đích. SHA-256 thường của 6 chữ số bị dò ngược trong mili giây nếu lộ DB.
3. **Chống dò:** sai 5 lần thì mã chết (cột mới `account_tokens.failed_attempts`, **migration V033**, chỉ thêm cột).
   Lần sai được commit dù request lỗi (`noRollbackFor`). Chỉ mã **mới nhất** có hiệu lực; hết hạn sau **15 phút**.
4. **Giới hạn gửi:** cách nhau ≥ 60 s và tối đa 5 mã/giờ → 429 `RATE_LIMITED`, có `retryAfterSeconds` + header `Retry-After`.
   Mọi thao tác khóa dòng user nên request song song không vượt được giới hạn.
5. **Mail gửi sau commit, chạy nền:** `@TransactionalEventListener(AFTER_COMMIT)` → `MailDispatcher` (pool 2 luồng).
   Rollback thì không gửi; SMTP lỗi chỉ ghi log, không làm hỏng đăng ký (user bấm gửi lại). Log che địa chỉ (`a***@…`),
   không bao giờ ghi mã.
6. **Xác nhận thành công:** `email_verified_at = now`; `PENDING_VERIFICATION` → `ACTIVE`. Trạng thái khác (LOCKED…) giữ nguyên.
   Tài khoản chưa xác thực vẫn đăng nhập được; chức năng cần email đã xác thực (checkout) sẽ kiểm tra ở bước sau.
7. **Tận dụng từ TERENCE:** Mailpit cho dev (cổng 1026/8026 để chạy song song với Mailpit của TERENCE), cấu hình SMTP
   465 = TLS ngầm định / 587 = STARTTLS, chế độ "không có SMTP thì ghi log", bố cục email dạng bảng (đổi sang màu Nova),
   và tài khoản Gmail SMTP (đặt sẵn dạng comment trong `.env`, mặc định tắt). Khác TERENCE: mọi giá trị chèn vào email
   đều được escape HTML.
8. **Đồng hồ ứng dụng chính xác tới micro giây** (`Clock.tick` 1 µs), khớp `timestamptz`. Trước đây thời điểm lưu vào DB bị
   làm tròn lên nên cooldown 60 s vẫn "đang chạy" ở đúng giây 60 — test biên đã bắt được lỗi này.
