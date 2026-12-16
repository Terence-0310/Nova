# 00 — Audit hệ thống NOVA (Phase 0)

Ngày audit: 2026-12-16. Phạm vi: mã nguồn `nova-academy/`, database PostgreSQL local, trang công khai https://nova.terence.com.vn/welcome.

## 1. Trang web đang chạy

- `GET /welcome` trả về HTTP 200. Tiêu đề trang và H1 ("Mỗi ngày một bước nhỏ, đến khi tự làm được.") trùng với `src/app/welcome/page.tsx`, nên bản đang chạy chính là ứng dụng trong repo này.
- Chỉ đọc trang công khai. Không đăng nhập, không thử vượt xác thực.

## 2. Công nghệ

| Lớp | Công nghệ |
|---|---|
| Web | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Dữ liệu | Prisma 6 → PostgreSQL (local: cụm riêng ở `data/pg`, cổng 5433, PostgreSQL 18.6) |
| Kiểm thử | Vitest (unit), Playwright (e2e) |
| Triển khai | Docker Compose, Cloudflare Tunnel |
| Toolchain có sẵn trên máy dev | Node 24, Java 21, Python 3.14, PostgreSQL 18.6, SQLite 3.53, .NET 10, Dart 3.14, Docker 29 |

## 3. Dữ liệu học tập hiện có (đếm trong DB local lúc audit)

| Bảng | Số bản ghi |
|---|---|
| Module / Chapter / Lesson | 20 / 20 / 69 |
| QuizQuestion | 375 (MCQ 287, FILL_BLANK 22, TRUE_FALSE 20, PREDICT_OUTPUT 17, SCENARIO 16, CODE_READING 13) |
| Flashcard (seed) | 284 |
| LessonPrerequisite (cạnh tiên quyết giữa bài học) | 61 |
| PathStage (lộ trình V00–V10) | 11 |
| User / LessonProgress | 1 / 8 |

- Nội dung bài học viết bằng TypeScript trong `prisma/content/*.ts` và được seed idempotent theo `slug`/`key` (`prisma/seed.ts`).
- Có 2 lộ trình: FOUNDATION (12 module nền tảng) và NOVA (đồ án Nova: DB, Spring Boot, Flutter…).

## 4. Phát hiện chính

1. **Nội dung hiện có không có tham chiếu nguồn bên ngoài.** Trường `Lesson.source` chỉ trỏ tới file trong repo đồ án, không phải nguồn tri thức. Không có cơ chế ghi bằng chứng, giấy phép hay trạng thái xác minh. Câu hỏi quiz không gắn với learning objective hay bằng chứng.
2. Đồ thị tiên quyết hiện chỉ ở **cấp bài học** (`LessonPrerequisite`), chưa có cấp khái niệm.
3. Chưa có quy trình kiểm duyệt nội dung (review/approve/publish) và chưa có dashboard chất lượng dữ liệu.
4. Kiến trúc dùng lại được: tách `src/lib` (logic thuần, có test) và `src/features` (truy cập DB); seed idempotent; `requireAdmin()` cho trang quản trị; helper `handle/ok/fail` cho API; script `backup`/`restore` PostgreSQL.
5. Trước khi audit không có `CLAUDE.md`. Theo yêu cầu giữ repo không có dấu vết công cụ AI, file `CLAUDE.md` nằm trong `.gitignore` và chỉ tồn tại ở máy local.

## 5. Quyết định cho Batch 0

- **Không viết lại hệ thống.** Kho tri thức là một lớp mới: dataset trong `knowledge/` (nguồn chân lý, có version trong Git) cộng với các bảng `Knowledge*` mới trong PostgreSQL (migration chỉ thêm bảng, không sửa bảng cũ).
- **Lát cắt demo: SQL Foundation → Transactions.** Lý do:
  - Tài liệu PostgreSQL (PostgreSQL License) và SQLite (Public Domain) có giấy phép cho phép tái sử dụng thương mại.
  - Kiểm thử kỹ thuật thật được trên PostgreSQL 18.6 và SQLite 3.53 ngay trên máy.
  - Khớp với lộ trình Nova DB hiện có của NOVA.
- Không dùng graph database: danh sách kề trong PostgreSQL cộng thuật toán trong `knowledge/lib/graph.ts` là đủ cho quy mô hiện tại.
- Trước migration đã sao lưu database: `data/backups/nova-20261216-131017.dump`.
