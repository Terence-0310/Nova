# Kiến trúc điều hướng

Mã nguồn:

- Cấu hình và logic thuần: `src/lib/nav.ts`, có unit test ở `tests/unit/nav.test.ts`.
- Giao diện: `src/components/layout/app-shell.tsx`.
- Trạng thái thu gọn sidebar: cookie `nova_sidebar`, đọc ở server trong `src/app/(app)/layout.tsx`.

## 1. Nhóm menu (học viên)

| Nhóm | Mục | Route | Thuộc về mục này (`match`) |
|---|---|---|---|
| **Học tập** | Tổng quan | `/` | chỉ `/` |
| | Khám phá khóa học | `/modules` | `/modules/*` |
| | Hành trình của tôi | `/roadmap` | `/roadmap`, `/lessons/*`, `/quiz/*`, `/resume`, `/quick-win` |
| | Lộ trình đồ án Nova | `/path` | |
| | Phương pháp học | `/method` | |
| **Luyện tập** | Ôn flashcards (badge thẻ đến hạn) | `/review` | |
| | Sổ lỗi sai (badge lỗi chưa khắc phục) | `/mistakes` | `/mistakes`, `/quiz/mistakes` |
| | Kho kiến thức | `/vault` | `/vault`, `/search` |
| | Phòng tập trung | `/focus` | |
| **Cá nhân** | Tiến độ & thành tích | `/analytics` | |
| | Nhắc nhở & lịch học (badge chưa đọc) | `/notifications` | |
| | Cài đặt | `/settings` | `/settings`, `/import` |
| **Quản trị** (chỉ `role = ADMIN`) | Admin Portal | `/admin` | `/admin/*` |
| | Kho tri thức | `/admin/knowledge` | `/admin/knowledge/*` |

Nhóm Quản trị chỉ được render khi `isAdmin`. **Đây chỉ là ẩn giao diện.** Quyền truy cập vẫn được kiểm ở server cho mọi route `/admin`, như trước.

### Mục trong yêu cầu nhưng *không* đưa vào menu

| Mục yêu cầu | Lý do |
|---|---|
| Bản đồ kỹ năng | Chưa có tính năng thật. Bản đồ kiến thức (`knowledge/`) chưa có KU nào PUBLISHED, nên không quảng cáo tính năng chưa hoạt động. |
| Phần thưởng | Backend không có hệ thống XP, Nova Stars hay cửa hàng phần thưởng. Huy hiệu (Achievement) có thật và nằm trong “Tiến độ & thành tích”. |
| Lịch học (riêng) | Đã gộp vào “Nhắc nhở & lịch học” (`/notifications`, nơi quản lý nhắc nhở) và kế hoạch 7 ngày trên Tổng quan. |

## 2. Active state: tiền tố khớp dài nhất

`activeHref(pathname, items)` chọn mục có tiền tố **dài nhất** khớp với `pathname`. Một tiền tố chỉ khớp khi bằng đúng pathname hoặc khi pathname bắt đầu bằng `tiền tố + "/"`.

- `/admin/knowledge/KU-1` → “Kho tri thức”, không phải “Admin Portal”.
- `/quiz/mistakes` → “Sổ lỗi sai”, không phải “Hành trình”.
- `/modulesX` hoặc `/reviewer` → không khớp gì. Bản cũ dùng `startsWith`, nên bị khớp sai.

Link active có `aria-current="page"`.

## 3. Desktop (≥ 1024px)

- Sidebar trắng, cố định, **256px khi mở rộng ↔ 76px khi thu gọn**. Nút thu gọn nằm ở chân sidebar.
- Trạng thái thu gọn lưu vào **cookie** (không dùng localStorage), nên server render đúng độ rộng ngay lần tải đầu và không bị nhảy layout. `padding-left` của cột chính đổi theo cùng một transition.
- Khi thu gọn, mỗi mục có `aria-label` và **tooltip**. Tooltip dùng `position: fixed` để vùng cuộn của nav không cắt mất, và hiện khi hover hoặc focus bàn phím.
- Badge số đếm đổi thành chấm hồng khi thu gọn; số đếm vẫn nằm trong `aria-label`.
- Mọi phần tử con có `min-w-0` và `truncate`, nên nhãn dài không đẩy vỡ layout.

## 4. Di động và tablet (< 1024px)

- **Drawer**: mở bằng nút hamburger trên header hoặc nút “Menu” ở thanh dưới.
  - `role="dialog"`, `aria-modal`, có lớp phủ.
  - Đóng khi bấm **Esc**, chạm lớp phủ, bấm nút đóng, hoặc **đổi route** (lắng nghe `pathname`).
  - Khi mở: khóa cuộn nền và đưa focus vào phần tử đầu tiên. Khi đóng: trả focus về nút đã mở.
- **Thanh dưới**: 4 đích chính (Tổng quan, Khóa học, Hành trình, Ôn tập) và nút Menu (tổng 5). Vùng chạm cao 56px trở lên, có tính `safe-area-inset-bottom`.

## 5. Header

| Phần tử | Nguồn dữ liệu | Ghi chú |
|---|---|---|
| Tìm kiếm | `/search?q=` | Khóa học, bài học, **đơn vị tri thức đã PUBLISHED** (lọc `reviewStatus = PUBLISHED`, `retiredAt = null` ngay trong truy vấn), ghi chú và tài nguyên của chính người dùng, flashcard hệ thống và của chính người dùng. Hỗ trợ tìm không dấu. |
| Chuỗi ngày | `StreakRecord` (thật) | Vàng khi hôm nay đã học, peach khi chưa |
| Tập trung | localStorage `nova:focus` | Ẩn toàn bộ chrome qua `[data-chrome]` |
| Sáng/tối | `PATCH /api/settings {theme}` | Trên màn hình rất hẹp nút này nằm trong menu tài khoản |
| Thông báo | `Notification` (thật) | |
| Avatar | | Menu: Hồ sơ & cài đặt, đổi giao diện, đăng xuất. Esc để đóng. |

**Không hiển thị XP hay Nova Stars**, vì backend không có dữ liệu này.
