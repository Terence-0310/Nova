# Baseline trước V6 (Sky Blue Edition)

Ngày đo: 2026-12-16. Mốc code: commit `b9fcea8` (Pastel Edition + a11y), cây làm việc sạch, nhánh `main`.

## Trạng thái dự án

| Mục | Kết quả |
|---|---|
| Stack | Next.js 15 (App Router), React 19, Tailwind 4, Prisma 6 + PostgreSQL, lucide-react, recharts |
| Thư viện animation | Không có (chỉ CSS) |
| Icon | lucide-react (một bộ duy nhất) |
| Type check (`tsc --noEmit`) | Không lỗi |
| Lint | **Không chạy được** — repo chưa cấu hình ESLint (`next lint` mở trình cài đặt tương tác) |
| Unit test (Vitest) | 154/154 passed |
| E2E (Playwright, Chromium) | 25 test; lần chạy đầy đủ cuối 24/25, test hỏng là lỗi console thoáng qua trên dev server, chạy lại riêng thì đạt |
| axe-core WCAG 2.0/2.1 A+AA | 0 vi phạm (64 lượt quét, sáng + tối) |
| Tràn ngang / lỗi console | Không có ở 8 viewport × 16 trang |

## Tài liệu tham chiếu V6

Không tìm thấy trên máy: `NOVA_Academy_Sky_Blue_V6.html`, 4 ảnh PNG V6, 2 video Tessel/Kurato. Thiết kế V6 dựng từ bảng màu và mô tả trong prompt, nên có thể lệch chi tiết so với bản tham chiếu.

## Backend gamification (kiểm tra `prisma/schema.prisma`)

| Tính năng trong prompt | Có trong backend? |
|---|---|
| Streak, mục tiêu ngày, nhiệm vụ ngày (tính từ dữ liệu học) | Có |
| Huy hiệu (Achievement / UserAchievement) | Có |
| Boss (PathStage, lộ trình đồ án) | Có |
| Trạng thái MASTERED (quiz tốt nhất ≥ 90% + đủ checklist) | Có |
| XP, Level, Nova Stars, Weekly Quest, Reward Center, Streak Shield, Recovery Quest, Skill Passport | **Không** |
| Ghi danh khóa học (enrollment) | **Không** (mọi khóa mở cho mọi tài khoản) |
| Bản đồ kỹ năng | **Không** |

Những mục "Không" sẽ không được hiển thị như tính năng đang hoạt động.

## Ảnh baseline

`docs/design/screenshots/after/` (sáng) và `docs/design/screenshots/after-dark/` (tối) — chụp từ commit `b9fcea8`, chính là trạng thái trước V6.

## Hiệu năng baseline (lab data)

Đo bằng `node scripts/perf-measure.mjs docs/qa/perf/baseline.json`: bản build production local, database riêng `nova_perf`, trung vị 3 lần. Desktop 1440×900 không giới hạn CPU; mobile 390×844 CPU chậm 4×. Đây là số đo trên một máy, không phải dữ liệu người dùng thật.

| Hồ sơ | Trang | FCP (ms) | LCP (ms) | CLS | TBT (ms) | JS (KB) |
|---|---|---|---|---|---|---|
| desktop | welcome | 212 | 212 | 0.001 | 0 | 120 |
| desktop | login | 164 | 164 | 0.003 | 0 | 263 |
| desktop | dashboard | 192 | 528 | 0 | 36 | 276 |
| desktop | roadmap | 176 | 492 | 0.007 | 0 | 151 |
| desktop | modules | 180 | 488 | 0.001 | 0 | 281 |
| desktop | module-detail | 176 | 476 | 0.001 | 0 | 149 |
| desktop | lesson | 136 | 764 | 0.001 | 0 | 386 |
| mobile | welcome | 356 | 356 | 0.043 | 64 | 120 |
| mobile | login | 244 | 244 | 0 | 113 | 263 |
| mobile | dashboard | 244 | 868 | 0 | 500 | 276 |
| mobile | roadmap | 248 | 660 | 0 | 80 | 151 |
| mobile | modules | 248 | 772 | 0.002 | 248 | 281 |
| mobile | module-detail | 248 | 664 | 0 | 91 | 149 |
| mobile | lesson | 240 | 1220 | 0 | 397 | 386 |

Tương tác mẫu (bấm thu gọn sidebar, desktop): thời lượng sự kiện lớn nhất 40 ms.

Bundle (`next build`): JS dùng chung 103 kB; `/lessons/[slug]` 244 kB first load; `/vault` 229 kB; `/roadmap` 138 kB; `/modules` 128 kB; `/welcome` 108 kB.

---

## Bổ sung: audit cho prompt V8 (2026-12-16)

Prompt V8 thay thế V6 ở phần UI/UX. Trạng thái code khi bắt đầu V8: batch V6 0–3 đã PASS (xem `incremental-test-log.md`), chưa commit.

### Tài liệu tham khảo

Đã tìm trong `D:\`, Downloads, Desktop, Documents, Videos, Pictures và thư mục dự án. **Không có tệp nào** trong số:

- `NOVA_Academy_Reference_Sidebar_V8.html`
- `NOVA_V8_Dashboard.png`, `NOVA_V8_Journey.png`, `NOVA_V8_Compact.png`
- Video Sidebar V11, Tessel, Kurato

→ **BLOCKED** cho mọi yêu cầu cần "đối chiếu trực tiếp với reference V8": sidebar (mục 12–18), dashboard theo V8 (mục 20). Không tự dựng sidebar theo phỏng đoán, vì prompt cấm thêm thành phần ngoài thiết kế đã duyệt.

### Chức năng V8 yêu cầu so với backend hiện có (đối chiếu `prisma/schema.prisma`)

| Yêu cầu V8 | Backend | Ghi chú |
|---|---|---|
| Streak, lịch hoạt động, mục tiêu tuần | Có | `StreakRecord`, `DailyGoal`, `UserSettings.weeklyGoalDays` |
| Thành tích | Có | `Achievement`, `UserAchievement` |
| Boss Challenge | Có | `PathStage` trong lộ trình Nova |
| Mastery có bằng chứng | Có | `MASTERED` = quiz tốt nhất ≥ 90 và checklist xong (`progress-logic.ts`) |
| XP, Level | **Không** | Trường `xp` của boss chỉ nằm trong dữ liệu nội dung, không có sổ cái XP |
| Nova Stars, Reward Center | **Không** | |
| Weekly Quest, Streak Shield, Recovery Quest | **Không** | Nhiệm vụ ngày hiện tính từ hoạt động thật, không có bảng quest |
| Ghi danh khóa học | **Không** | Không có model enrollment |
| Skill Passport, Bản đồ kỹ năng | **Không** | |

→ Không hiển thị các mục "Không" trên giao diện cho đến khi có backend thật, vì prompt cấm chức năng giả. Muốn xây chúng cần migration thêm bảng (sổ cái XP idempotent, enrollment…), tức thay đổi schema. Việc này chờ chủ dự án quyết định.

### Phần làm được không cần reference

Course catalog và detail (lọc theo danh mục và độ khó bằng dữ liệu thật), Journey Map (fixture 1–100 nút, Map/List nhất quán), Learning Workspace, responsive, hiệu năng, kiểm thử hồi quy.
