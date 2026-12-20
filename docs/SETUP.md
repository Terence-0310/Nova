# Cài đặt và vận hành

## Yêu cầu

- Node.js 20+ (đã thử trên Node 24) và npm 10+.
- PostgreSQL 16+.
  - **Máy dev:** chỉ cần cài PostgreSQL (Windows: bộ cài postgresql.org, mặc định ở `C:\Program Files\PostgreSQL\<phiên bản>`). Không cần biết mật khẩu tài khoản `postgres`.
  - **Production:** một database PostgreSQL bất kỳ có chuỗi kết nối.

## Máy dev: lần đầu

```bash
npm install
npm run setup          # hoặc: npm run setup:demo  (thêm tài khoản demo)
npm run dev
```

`npm run setup` làm các bước sau:

1. Tạo `.env` từ `.env.example` nếu chưa có.
2. Nếu `DATABASE_URL` còn là giá trị mẫu, chạy `npm run db:local`. Lệnh này:
   - dùng `initdb` tạo một cụm PostgreSQL riêng trong `data/pg`, với user `nova` và mật khẩu ngẫu nhiên lưu ở `data/.pg-password`;
   - bật cụm ở cổng **5433**, chỉ nghe trên `localhost` (không đụng tới PostgreSQL mặc định ở cổng 5432);
   - tạo database `nova_academy` và ghi `DATABASE_URL` vào `.env`.
3. `prisma generate` rồi `prisma migrate deploy`.
4. `prisma/seed.ts`: nạp 21 module, 78 bài, 11 chặng lộ trình Nova và định nghĩa huy hiệu. Có `--demo` thì tạo thêm tài khoản demo.

Mở http://localhost:3000, bấm **Đăng ký**. Người đăng ký đầu tiên (khi hệ thống chưa có quản trị viên) được cấp quyền quản trị.

**Sau khi khởi động lại máy**, cụm PostgreSQL local không tự bật. Chạy `npm run db:local` (hoặc `npm run setup`) trước `npm run dev`. Tắt bằng `npm run db:local:stop`.

Không tìm thấy PostgreSQL? Đặt biến `PG_BIN` trỏ tới thư mục `bin` chứa `pg_ctl`, ví dụ `PG_BIN="D:\PostgreSQL\18\bin"`.

## Cấu hình (`.env`)

| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL. Production nên thêm `?sslmode=require` |
| `TZ` | Không bắt buộc. App luôn tính ngày giờ theo `Asia/Ho_Chi_Minh` (UTC+7) trong `src/lib/dates.ts`, bất kể giá trị này; biến chỉ ảnh hưởng log |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Tài khoản quản trị tạo sẵn khi chạy seed. Nếu tài khoản đã tồn tại thì seed chỉ cấp quyền, không đổi mật khẩu |
| `ALLOW_SIGNUP` | `false` để đóng đăng ký công khai |
| `COOKIE_SECURE` | `auto` (mặc định): cookie phiên có cờ Secure khi trang được mở qua HTTPS (kể cả sau Cloudflare/proxy), không có khi mở qua http://localhost. `true`/`false` để ép |
| `APP_PORT` | Chỉ dùng với docker compose: cổng máy host trỏ vào app (mặc định 3000). Đổi khi cổng 3000 đã bị chương trình khác dùng |
| `PUBLIC_URL` | Địa chỉ HTTPS công khai, dùng cho link trong email nhắc học/đặt lại mật khẩu, `sitemap.xml`, `robots.txt` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Gửi email nhắc học, xác nhận email và quên mật khẩu. Để trống `SMTP_USER`/`SMTP_PASS` thì tắt email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Đăng nhập bằng Google (OAuth client loại Web application). Để trống thì ẩn nút Google |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Khóa thông báo đẩy. Để trống thì tự sinh một lần và lưu trong bảng `AppConfig` |
| `SCHEDULER` | `off` để tắt bộ hẹn giờ nhắc học phía máy chủ (chỉ nên tắt khi chạy kiểm thử) |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token tunnel Cloudflare cho địa chỉ HTTPS cố định (xem bên dưới) |
| `POSTGRES_PASSWORD` | Chỉ dùng cho `docker-compose.yml` |

## Đưa lên production

### Cách 1: Node trực tiếp (VPS, Render, Railway…)

```bash
npm ci
npx prisma migrate deploy     # tạo/cập nhật bảng
npm run db:seed               # nạp nội dung + tài khoản quản trị (chạy lại an toàn)
npm run build
npm start                     # cổng theo biến PORT (mặc định 3000)
```

Đặt app sau một reverse proxy có HTTPS. Proxy cần chuyển tiếp header `Host` và `X-Forwarded-For`:

- `Host` dùng để kiểm tra chống CSRF.
- `X-Forwarded-For` dùng để giới hạn số lần đăng nhập sai theo IP.

### Cách 2: Docker Compose (app + PostgreSQL)

```bash
cp .env.example .env     # đặt POSTGRES_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD
docker compose up -d --build
```

Mỗi lần khởi động, container app tự chạy `prisma migrate deploy`, seed nội dung và nạp dataset tri thức (`knowledge/scripts/import-db.ts`; giữ các quyết định duyệt còn hiệu lực). Duyệt tri thức ở `/admin/knowledge`. Dữ liệu nằm trong volume `nova_pgdata`. Dịch vụ `backup` tự `pg_dump` mỗi ngày (và mỗi lần khởi động) vào `data/backups/nova-docker-*.dump.enc` (`scripts/docker-backup.sh`). Sau mỗi lần sao lưu, nó tự dọn bản cũ của chính nó: mỗi ngày giữ 1 bản (mới nhất) trong `BACKUP_KEEP_DAYS` ngày gần nhất (mặc định 30), luôn giữ 7 bản mới nhất; file `.partial` của lần sao lưu lỗi bị xóa sau 1 ngày. Bản của `npm run backup` (`nova-<ngày>…`) không bị đụng tới.

Bản sao lưu được **mã hóa** (`.dump.enc` + `.hmac`, xem `docs/SECURITY.md`). Khôi phục một bản sao lưu Docker (ghi đè dữ liệu hiện tại; cần `BACKUP_PASSPHRASE` trong môi trường):

```bash
docker compose stop app
f=data/backups/nova-docker-YYYYMMDD-HHMMSS.dump.enc
openssl dgst -sha256 -hmac "$BACKUP_PASSPHRASE" -r "$f" | cut -d' ' -f1 | diff - "$f.hmac" && \
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass env:BACKUP_PASSPHRASE -in "$f" \
  | docker compose exec -T db pg_restore -U nova -d nova_academy --clean --if-exists
docker compose start app
```

### Đưa lên internet bằng Cloudflare Tunnel (HTTPS, không mở port router)

Cần: tài khoản Cloudflare miễn phí và một tên miền đã thêm vào Cloudflare.

1. Cloudflare Dashboard → **Zero Trust → Networks → Tunnels → Create a tunnel** → chọn **Cloudflared** → đặt tên → ở bước cài đặt chọn **Docker** và chép phần token (chuỗi dài sau `--token`).
2. Tab **Public Hostname**: chọn subdomain + tên miền (ví dụ `hoc.ten-mien.com`), Service = `HTTP`, URL = `app:3000`.
3. Trong `.env`: `CLOUDFLARE_TUNNEL_TOKEN="<token>"`, `PUBLIC_URL="https://hoc.ten-mien.com"`.
4. `docker compose --profile tunnel-named up -d` (lệnh này chạy cả app, database, backup và tunnel).

Máy chạy Docker phải bật thì trang mới truy cập được. Có thể đóng đăng ký công khai bằng `ALLOW_SIGNUP="false"` nếu chỉ dùng cho nhóm nhỏ (quản trị viên tạo tài khoản bằng cách tạm mở rồi đóng lại).

Cách khác (đang dùng cho nova.terence.com.vn): tạo tunnel bằng dòng lệnh thay vì Dashboard:

```bash
# đăng nhập (mở link in ra, chọn tên miền, Authorize) → data/cloudflared/cert.pem
docker run --rm -v "<thư mục dự án>/data/cloudflared:/home/nonroot/.cloudflared" cloudflare/cloudflared tunnel login
# tạo tunnel + bản ghi CNAME, lấy token cho CLOUDFLARE_TUNNEL_TOKEN
... cloudflared tunnel create nova-academy
... cloudflared tunnel route dns nova-academy nova.terence.com.vn
... cloudflared tunnel token nova-academy
```

Dịch vụ `tunnel-named` chạy `cloudflared tunnel run --url http://app:3000 --token …`, nên không cần khai báo Public Hostname trên Dashboard. Sau khi đã có token, `cert.pem` (quyền quản lý tên miền) không còn cần cho việc chạy.

Thử nhanh không cần tài khoản: `docker compose --profile tunnel up -d` rồi `npm run tunnel:url` để xem địa chỉ `*.trycloudflare.com`. Địa chỉ này đổi mỗi lần khởi động lại (người dùng phải đăng nhập và bật thông báo lại), không có cam kết hoạt động, và đôi khi bị Cloudflare giới hạn (lỗi 429) – chỉ dùng để thử.

### Nhắc học và thông báo

- **Máy chủ tự xét lời nhắc mỗi phút** (`src/server/scheduler.ts`, khởi động qua `src/instrumentation.ts`), kể cả khi không ai mở app. Mỗi lời nhắc tối đa 1 lần/ngày, không vượt số lần/ngày người dùng chọn, và bỏ qua nếu đã trễ quá 3 tiếng (ví dụ máy vừa bật lại).
- **Thông báo đẩy**: người dùng bật ở **Nhắc nhở → Kênh nhận nhắc** trên từng thiết bị. Cần HTTPS (hoặc localhost). iPhone/iPad (iOS 16.4+): phải **Thêm vào Màn hình chính** rồi mở từ biểu tượng đó mới bật được.
- **Email**: cần `SMTP_USER`/`SMTP_PASS`. Với Gmail: bật xác minh 2 bước → tạo **Mật khẩu ứng dụng** tại myaccount.google.com/apppasswords → dán 16 ký tự vào `SMTP_PASS`, `SMTP_USER` là địa chỉ Gmail đó. Gmail cá nhân gửi tối đa khoảng 500 email/ngày.
- **Quên mật khẩu** qua email chỉ hoạt động khi đã cấu hình SMTP; nếu chưa, quản trị viên đặt lại mật khẩu tạm trong `/admin`.
- **Xác nhận email**: khi đăng ký, Nova gửi thư xác nhận qua SMTP. Nhắc học qua email chỉ gửi tới địa chỉ đã xác nhận. Người dùng gửi lại thư ở **Cài đặt → Bảo mật đăng nhập**.
- **Đăng nhập bằng Google**: Google Cloud Console → APIs & Services → Credentials → *Create OAuth client ID* → *Web application*. Thêm **Authorized redirect URIs** đúng địa chỉ trang, ví dụ `https://nova.terence.com.vn/api/auth/google/callback` (và `http://localhost:3000/api/auth/google/callback` khi chạy máy dev). Dán Client ID/Secret vào `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`. Màn hình đồng ý (*OAuth consent screen*) hiện tên ứng dụng khai báo ở Google Cloud – nên đặt "Nova Academy".
- **Xác thực hai lớp**: mỗi người tự bật ở **Cài đặt → Bảo mật đăng nhập**; quản trị viên **bắt buộc** bật trước khi vào `/admin` (xem docs/SECURITY.md).
- Kiểm tra: **Nhắc nhở → Gửi thông báo thử** gửi qua mọi kênh đang bật.

### Database được quản lý (Neon, Supabase…)

Chỉ cần đặt `DATABASE_URL` của nhà cung cấp. Nếu nhà cung cấp có connection pooler (PgBouncer), dùng URL pooler cho app. Riêng `prisma migrate deploy` nên dùng URL kết nối trực tiếp.

## Cập nhật nội dung bài học

- Sửa file trong `prisma/content/` (bài nền tảng) hoặc `legacy/*.html` rồi chạy `npm run content:extract` (bài đồ án Nova).
- Sau đó chạy `npm run db:seed`. Nội dung được upsert theo `slug`/`key`, nên tài khoản và tiến độ học giữ nguyên.

## Sao lưu và khôi phục

| Lệnh | Việc |
|---|---|
| `npm run backup` | `pg_dump` toàn bộ database rồi **mã hóa** vào `data/backups/nova-YYYYMMDD-HHMMSS.dump.enc` (+ `.hmac`). Giữ 20 bản gần nhất |
| `npm run backup -- D:\noi-khac\nova.dump` | Sao lưu ra đường dẫn tùy chọn |
| `npm run restore` | Liệt kê các bản sao lưu |
| `npm run backup:encrypt-old` | Mã hóa các bản `.dump` cũ còn ở dạng rõ |
| `npm run restore -- latest` | Khôi phục bản mới nhất. **Ghi đè** toàn bộ dữ liệu hiện tại; nên tắt app trước |

Script tự tìm `pg_dump`/`pg_restore` trong `C:\Program Files\PostgreSQL\*\bin`, trong `PG_BIN` hoặc trong `PATH`. Với database trên mây, nên bật thêm tính năng backup/PITR của nhà cung cấp.

Mỗi người dùng cũng tự tải được toàn bộ dữ liệu của mình (JSON) ở **Cài đặt → Tài khoản**.

## Kiểm thử

```bash
npm test            # unit test
npm run test:e2e    # E2E
```

Test E2E tự tạo lại database `nova_e2e` trên cùng cụm PostgreSQL của `DATABASE_URL`. Database này có tài khoản demo, nên test **không đụng** vào dữ liệu thật. Lần đầu chạy cần `npx playwright install chromium`.

Mặc định, test chạy trên **bản build production** (`next build` rồi `next start`) ở cổng **3100**, thư mục build riêng `.next-e2e-prod`. Bước build mất khoảng 1–2 phút, nhưng kết quả ổn định.

Khi đang viết test và cần lặp nhanh, có thể chạy trên dev server (thư mục build `.next-e2e`):

```bash
E2E_DEV=1 npx playwright test tests/e2e/<file>.spec.ts
```

Không dùng chế độ dev để đánh giá cả bộ test. Khi nhiều worker chạy song song, dev server của Next có lúc đọc manifest hoặc chunk đang ghi dở. Khi đó request trả 500 ("Unexpected end of JSON input"), chunk JS hỏng, và test fail ngẫu nhiên dù code không có lỗi.

## Xử lý sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| `Can't reach database server at localhost:5433` | Cụm local đang tắt → `npm run db:local` |
| `npm run db:local` báo không tìm thấy `pg_ctl` | Cài PostgreSQL hoặc đặt `PG_BIN` |
| Đăng nhập xong vẫn bị đưa về `/login` khi chạy `npm start` qua http trên IP/LAN | Cookie `Secure` chỉ gửi qua HTTPS → dùng HTTPS, hoặc đặt `COOKIE_SECURE="false"` |
| `Sai quá nhiều lần` khi đăng nhập | Bị giới hạn 8 lần / 15 phút theo IP + email. Đợi, hoặc khởi động lại server |
| Quản trị viên mất điện thoại và mã khôi phục 2FA | Trên máy chủ: `npm run mfa:reset -- <email>` (Docker: `docker compose exec app npx tsx scripts/mfa-reset.ts <email>`), rồi đăng nhập và bật lại 2FA |
| Bấm "Đăng nhập với Google" báo `redirect_uri_mismatch` | Chưa thêm `<địa chỉ trang>/api/auth/google/callback` vào Authorized redirect URIs của OAuth client |
| Quên mật khẩu quản trị | Nếu đã cấu hình email: dùng “Quên mật khẩu”. Nếu không: một quản trị viên khác thu quyền rồi đặt lại mật khẩu ở `/admin`; hoặc trên máy chủ chạy `npm run role -- <email-khác> ADMIN` cho một tài khoản bạn đăng nhập được |
| Bản cài chưa có quản trị viên | `npm run role -- <email> ADMIN` (xem vai trò: `npm run role -- <email>`). Chỉ tài khoản đầu tiên của bản cài trống tự thành quản trị viên khi đăng ký |
| Muốn xóa sạch và làm lại | `npm run db:reset` (xóa **mọi** tài khoản), sau đó `npm run db:seed` |
