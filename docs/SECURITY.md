# Bảo mật Nova Academy

## Tóm tắt

| Lớp | Cách bảo vệ |
|---|---|
| Mật khẩu | Băm bằng scrypt (N=2^17, r=8, p=1; theo khuyến nghị OWASP), muối ngẫu nhiên, so sánh hằng thời gian. Không lưu và không giải ngược được |
| Phiên đăng nhập | Token ngẫu nhiên 256 bit trong cookie `httpOnly`, `SameSite=Lax`, `Secure` khi chạy HTTPS. DB chỉ lưu SHA-256 của token. Phiên hết hạn sau 30 ngày |
| Mã đặt lại mật khẩu | Chỉ lưu SHA-256, dùng một lần, hết hạn sau 1 giờ |
| Dữ liệu nhạy cảm trong DB | **Mã hóa AES-256-GCM** (xem bên dưới) |
| Bản sao lưu | **Mã hóa** AES-256-CBC + PBKDF2-SHA256 600.000 vòng, kèm HMAC-SHA256 để phát hiện file bị sửa |
| Đường truyền | HTTPS qua Cloudflare Tunnel; HSTS 2 năm; `upgrade-insecure-requests` |
| Chống XSS | Content-Security-Policy dùng nonce riêng cho mỗi request (`script-src 'nonce-…' 'strict-dynamic'`), `object-src 'none'`, `base-uri 'self'` |
| Chống clickjacking | `frame-ancestors 'none'` và `X-Frame-Options: DENY` |
| Chống CSRF | Mọi request ghi dữ liệu tới `/api` phải cùng nguồn (kiểm `Origin` và `Sec-Fetch-Site`), kèm cookie `SameSite=Lax` |
| Dò mật khẩu | Giới hạn số lần thử khi đăng nhập, đăng ký, quên mật khẩu, đặt lại và đổi mật khẩu |
| Phân quyền | Kiểm quyền ở phía server cho từng API (`requirePermission`) |
| Database | Không mở cổng ra ngoài Docker; mật khẩu ngẫu nhiên 48 ký tự |
| Thư viện | `npm audit`: 0 lỗ hổng. Các bản vá được ép qua `overrides` trong `package.json` |

## Mã hóa dữ liệu khi lưu (encryption at rest)

Module: `src/lib/crypto/field.ts`, dùng AES-256-GCM (mã hóa có xác thực).

- Mỗi giá trị có IV ngẫu nhiên riêng.
- Bản mã gắn với ngữ cảnh (AAD = tên bảng.cột): chép bản mã sang cột khác thì không giải mã được.
- Bản mã bị sửa một bit cũng bị phát hiện.

| Dữ liệu | Lý do |
|---|---|
| Khóa riêng VAPID (`AppConfig.vapid`) | Ai có khóa này có thể gửi thông báo đẩy giả danh Nova |
| Khóa `p256dh`/`auth` và trình duyệt của thiết bị nhận thông báo (`PushSubscription`) | Khóa mã hóa nội dung thông báo của từng thiết bị |
| IP và trình duyệt của phiên đăng nhập (`AuthSession`) | Dữ liệu cá nhân |

Một số dữ liệu **không** mã hóa theo từng trường, vì ứng dụng cần tra cứu hoặc tìm kiếm trực tiếp trong database:
- **Email:** đăng nhập phải tìm tài khoản theo email.
- **Ghi chú, nhật ký học:** có chức năng tìm kiếm không dấu.

Các dữ liệu này được bảo vệ bằng phân quyền phía server, bằng bản sao lưu mã hóa, và nên được bảo vệ thêm bằng mã hóa toàn ổ đĩa (BitLocker, xem bên dưới).

### Khóa

Hai khóa nằm trong `.env`. File này không commit; docker compose truyền khóa vào container:

| Biến | Dùng cho |
|---|---|
| `DATA_ENCRYPTION_KEY` | Khóa AES-256 (32 byte, base64) cho dữ liệu trong DB |
| `BACKUP_PASSPHRASE` | Mật khẩu mã hóa bản sao lưu |

- Tạo khóa còn thiếu: `npm run security:keygen -- --write`. Lệnh không bao giờ ghi đè khóa đã có; `npm run setup` cũng tự gọi lệnh này.
- **Lưu bản sao hai giá trị này NGOÀI máy chủ**, ví dụ trong trình quản lý mật khẩu. Mất khóa thì không giải mã được dữ liệu và bản sao lưu đã mã hóa, và không có cách khôi phục.
- Thiếu `DATA_ENCRYPTION_KEY` thì container dừng, không mở web. Ứng dụng không bao giờ lặng lẽ lưu bản rõ.

### Mã hóa dữ liệu đang có / xoay khóa

```bash
npm run security:encrypt -- --check   # đếm số giá trị còn ở dạng rõ
npm run security:encrypt              # mã hóa (container production tự chạy mỗi lần khởi động)
```

Xoay khóa (đổi khóa định kỳ hoặc khi nghi bị lộ):
1. Chuyển khóa hiện tại sang `DATA_ENCRYPTION_KEYS_OLD`.
2. Đặt khóa mới, tạo bằng `npm run security:keygen`, vào `DATA_ENCRYPTION_KEY`.
3. Khởi động lại app hoặc chạy `npm run security:encrypt` để mã hóa lại bằng khóa mới.
4. Sau đó xóa khóa cũ khỏi `DATA_ENCRYPTION_KEYS_OLD`.

## Bản sao lưu mã hóa

| Lệnh / nơi | Kết quả |
|---|---|
| `npm run backup` | `data/backups/nova-*.dump.enc` + `.hmac`. Kiểm tra giải mã được trước khi xóa bản rõ tạm |
| Dịch vụ `backup` trong Docker | `data/backups/nova-docker-*.dump.enc` + `.hmac`, chạy mỗi ngày và mỗi lần khởi động |
| `npm run restore -- latest` | Kiểm tra HMAC, giải mã ra file tạm, `pg_restore`, rồi xóa file tạm |
| `npm run backup:encrypt-old` | Mã hóa các bản `.dump` cũ còn ở dạng rõ |

Giải mã thủ công, không cần Node (ví dụ để khôi phục vào Docker):

```bash
openssl dgst -sha256 -hmac "$BACKUP_PASSPHRASE" -r x.dump.enc   # so với nội dung file x.dump.enc.hmac
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass env:BACKUP_PASSPHRASE -in x.dump.enc -out x.dump
```

## Việc nên làm thêm ở phía máy chủ (ngoài phạm vi code)

1. **Bật BitLocker** cho ổ chứa dự án và Docker (Windows: *Settings → Privacy & security → Device encryption* hoặc *Manage BitLocker*). Lớp này mã hóa toàn bộ database, kể cả email và ghi chú, khi máy bị lấy cắp hoặc ổ đĩa bị tháo ra.
2. Lưu `DATA_ENCRYPTION_KEY`, `BACKUP_PASSPHRASE`, `POSTGRES_PASSWORD`, `CLOUDFLARE_TUNNEL_TOKEN` trong trình quản lý mật khẩu.
3. Định kỳ chép `data/backups/*.dump.enc` (kèm `.hmac`) ra nơi khác. Bản sao lưu đã mã hóa nên có thể lưu lên cloud.
4. Cloudflare Dashboard: bật *Always Use HTTPS*, *Minimum TLS 1.2*. Có thể bật WAF / Bot Fight Mode.
5. Đóng đăng ký công khai (`ALLOW_SIGNUP="false"`) nếu chỉ dùng cho nhóm nhỏ.
