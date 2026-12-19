# Nova Academy

Nền tảng học IT nhiều người dùng. Mỗi người có **tài khoản riêng** (email + mật khẩu). Tiến độ, điểm quiz, flashcards (SRS), sổ lỗi sai, ghi chú, streak và nhắc học của từng người được lưu trong **PostgreSQL** trên máy chủ, nên đăng nhập ở máy nào cũng học tiếp được.

Toàn bộ nội dung trước đây nằm rải rác ở 3 trang HTML (`Nova-Academy.html`, `nova-database-academy.html`, `lo-trinh-hoc-nova.html`) giờ đã được gom vào app này:

| Nội dung | Ở đâu trong app |
|---|---|
| 13 module lập trình nền tảng (33 bài, gồm "JavaScript thực hành – Tự làm lịch học" và 3 bài mẫu SQL · Git · Dart "Lịch học thực chiến"), vào thẳng bài "Chương trình là gì?" | `/roadmap`, `/modules` |
| 30 bài đồ án Nova (7 module: nghiệp vụ, SQL, Docker/Flyway, DB chuyên sâu, Spring Boot, Flutter, triển khai) | `/modules` → "Nova 01…07" |
| 15 bài Database Nova chuyên sâu L00–L14 (giữ nguyên định dạng HTML gốc) | `/modules` → "Nova DB" |
| Lộ trình 11 chặng V00–V10: lab, boss cuối chặng, vấn đáp, XP và cấp độ, lịch theo số ngày | `/path` |

Tổng cộng: 21 module, 78 bài, 11 chặng lộ trình, chia thành **2 lộ trình** (Nền tảng lập trình · Đồ án Nova) – người học chọn lộ trình khi bắt đầu và đổi bất cứ lúc nào. Ba file HTML gốc được giữ trong `legacy/` để đối chiếu; mỗi trang có thêm nút **⬇ Xuất tiến độ** để mang tiến độ cũ (localStorage) vào tài khoản qua trang `/import`.

Cách học được thiết kế quanh một vòng lặp rõ ràng (đoán trước → học bước nhỏ → thực hành → quiz có chấm → dạy lại → ôn ngắt quãng), giải thích ở `/method` kèm điểm thói quen cá nhân; trang Tổng quan gộp **lịch hôm nay** (việc đã xếp giờ, việc cần chú ý, thời gian rảnh còn lại, phút học thật so với mục tiêu) từ cùng dữ liệu với `/planner`.

## Chạy trên máy dev

Cần **Node.js 20+** và **PostgreSQL 16+** đã cài trên máy (ở Windows là bộ cài từ postgresql.org). Không cần mật khẩu tài khoản `postgres`: script tự tạo một cụm database riêng cho dự án ở `data/pg`, cổng 5433.

```bash
cd nova-academy
npm install
npm run setup        # tạo PostgreSQL local + migrate + nạp nội dung
npm run dev          # http://localhost:3000 → bấm "Đăng ký"
```

- **Tài khoản đăng ký đầu tiên trở thành quản trị viên** (có thêm trang `/admin`).
- Muốn có sẵn tài khoản mẫu với 16 ngày dữ liệu học: `npm run setup:demo`, sau đó đăng nhập bằng `demo@nova.academy` / `NovaDemo2026`. **Đừng dùng tài khoản demo trên máy chủ thật.**
- Sau khi khởi động lại máy, bật lại database bằng `npm run db:local`.

## Đưa lên mạng (production)

1. Tạo một database PostgreSQL thật (Neon, Supabase, Railway, RDS hoặc VPS của bạn) và lấy chuỗi kết nối.
2. Đặt biến môi trường (xem `.env.example`): `DATABASE_URL` (nên có `?sslmode=require`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ALLOW_SIGNUP`. Ngày giờ luôn theo giờ Việt Nam (UTC+7), không phụ thuộc `TZ`.
3. Build và chạy:
   ```bash
   npm ci
   npx prisma migrate deploy
   npm run db:seed        # nạp/cập nhật nội dung, tạo tài khoản quản trị từ ADMIN_EMAIL
   npm run build
   npm start              # cổng theo biến PORT, mặc định 3000
   ```
   Hoặc dùng Docker: đặt `POSTGRES_PASSWORD` trong `.env`, rồi chạy `docker compose up -d --build`.
4. Đặt app sau HTTPS (Nginx, Caddy, hoặc nền tảng hosting). Cookie đăng nhập chỉ được gửi qua HTTPS khi chạy production.

Chi tiết: [docs/SETUP.md](docs/SETUP.md).

## Lệnh hay dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Dev server ở cổng 3000 |
| `npm run build` / `npm start` | Build và chạy production |
| `npm run setup` / `npm run setup:demo` | Thiết lập lần đầu (thêm tài khoản demo với `:demo`) |
| `npm run db:local` / `npm run db:local:stop` | Bật/tắt PostgreSQL local (cổng 5433) |
| `npm run db:seed` | Cập nhật nội dung bài học, **giữ nguyên** tài khoản và tiến độ |
| `npm run db:migrate` | Tạo migration mới sau khi sửa `prisma/schema.prisma` |
| `npm run db:studio` | Xem dữ liệu bằng Prisma Studio |
| `npm run backup` | Sao lưu toàn bộ DB (`pg_dump`) vào `data/backups/` |
| `npm run restore -- latest` | Khôi phục từ bản sao lưu mới nhất |
| `npm run content:extract` | Trích lại nội dung từ `legacy/*.html` (chỉ cần khi sửa file HTML gốc) |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | E2E (Playwright, database riêng `nova_e2e`) |
| `npm run lint` | Kiểm tra kiểu TypeScript |

## Tài liệu

- [docs/SETUP.md](docs/SETUP.md): cài đặt, cấu hình, triển khai, sao lưu, xử lý sự cố
- [docs/SECURITY.md](docs/SECURITY.md): bảo mật, mã hóa dữ liệu và bản sao lưu, quản lý khóa
- [docs/FEATURES.md](docs/FEATURES.md): tính năng, giới hạn, cách thêm bài học
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): kiến trúc, xác thực, logic streak, tiến độ và nhắc học
- [docs/DATABASE.md](docs/DATABASE.md): cấu trúc database

## Công nghệ

Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4. Dữ liệu đi qua Prisma 6 và PostgreSQL. Đăng nhập tự viết: mật khẩu băm bằng scrypt, phiên lưu trong bảng `AuthSession` (cookie httpOnly chỉ chứa token ngẫu nhiên; DB lưu SHA-256 của token). Biểu đồ dùng Recharts; markdown dùng react-markdown. Test dùng Vitest và Playwright.

## Lịch & công việc

Trang `/planner` (thanh bên, mục "Lịch & công việc") gộp phần quản lý công việc của Cetee vào Nova, dùng chung tài khoản và database. Có dự án, việc con, việc lặp lại, nhắc nhở, các chế độ xem Ngày/Tuần/Tháng/Kanban/Danh sách/Thống kê, giờ chính xác tới phút và chặn trùng giờ. Việc học mở thẳng bài, flashcards hoặc sổ lỗi sai. Smart Planner gợi ý giờ học từ thẻ đến hạn, bài chưa vững và bài tiếp theo; gợi ý chỉ vào lịch khi bạn bấm Thêm. Đánh dấu xong một việc không cộng XP. Chi tiết: [docs/PLANNER-INTEGRATION.md](docs/PLANNER-INTEGRATION.md).
