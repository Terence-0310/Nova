# Đánh giá thiết kế cuối: Pastel Edition

Ngày: 2026-12-16. Phạm vi: refactor giao diện trên codebase hiện có. Không tạo project mới, không viết lại backend.

## 1. Đã làm

| Hạng mục | Kết quả | Tệp chính |
|---|---|---|
| Design system | Token pastel ngữ nghĩa (bộ ba nền / nền nhạt / mực), token trạng thái học, bóng mềm, motion token, giảm chuyển động. Chỉ một họ chữ là Be Vietnam Pro (đã gỡ Lexend). Không còn bóng cứng, `border-2 border-stroke` hay màu hex của giao diện cũ trong trang. | `src/app/globals.css`, `docs/design/sky-blue-design-system.md` |
| Component nền | Button, Badge, Progress/Ring, StatusIcon, EmptyState, Input/Switch, PageHeader, Card, CodeBlock | `src/components/ui/*`, `src/components/code-copy.tsx` |
| Sidebar | Nhóm Học tập / Luyện tập / Cá nhân / Quản trị (chỉ admin). Thu gọn 256↔76px, nhớ bằng cookie nên không nhảy layout. Tooltip khi thu gọn. Active route theo tiền tố khớp dài nhất. | `src/lib/nav.ts`, `src/components/layout/app-shell.tsx` |
| Di động | Drawer (Esc, lớp phủ, đóng khi đổi route, khóa cuộn, trả focus) và thanh dưới 4 đích + Menu | `app-shell.tsx` |
| Header | Tìm kiếm, chuỗi ngày thật, tập trung, sáng/tối, thông báo, menu tài khoản. Không có XP/Stars. | `app-shell.tsx` |
| Tìm kiếm toàn cục | Thêm **khóa học** và **đơn vị tri thức đã PUBLISHED** (lọc ngay trong truy vấn) | `src/app/(app)/search/page.tsx` |
| Dashboard | 65:35 từ 1280px. Hero lavender (bài tiếp theo), chỉ số, khóa học đang theo, kế hoạch 7 ngày, biểu đồ, chủ đề yếu, nhật ký, kho, hoạt động. Cột phải: nhiệm vụ hôm nay, chuỗi ngày + lịch 14 ngày, ôn tập, bài sắp tới, huy hiệu, phòng tập trung. | `src/app/(app)/page.tsx` |
| Course Catalog | Tìm kiếm không dấu, lọc trạng thái / lộ trình, sắp xếp, màu pastel nhận diện từng khóa | `src/components/learning/course-catalog.tsx` |
| Course Detail | Hero, “Bạn sẽ làm được” (từ objectives thật), xem trước hành trình, chương trình học dạng accordion, kiến thức nên có trước (bài tiên quyết ngoài khóa), nguồn tham chiếu **chỉ từ KU PUBLISHED** | `src/app/(app)/modules/[slug]/page.tsx`, `src/features/knowledge.ts` |
| **NOVA Journey Map** | Bố cục tính toán (serpentine / zigzag), 6 trạng thái có biểu tượng riêng, cột mốc chương và cột mốc module, vòng tiến độ, chọn chương, “Về vị trí đang học”, panel / bottom sheet, chế độ Danh sách, điều khiển bằng bàn phím | `src/lib/journey*.ts`, `src/components/journey/*`, `docs/design/journey-map.md` |
| Learning workspace | Nút “Chép” cho mọi khối code (markdown và HTML bài học). Kết quả quiz / ôn tập đổi sang mint / lavender, bỏ emoji. | `src/components/markdown.tsx`, `quiz-runner.tsx`, `review-session.tsx` |
| Welcome | Đổi tông pastel. Bỏ câu khẳng định “đã được nghiên cứu kiểm chứng” vì không kèm nguồn. Số liệu trên trang (module / bài / giờ) đều lấy từ DB. | `src/app/welcome/page.tsx` |
| Responsive | Sửa tràn ngang ở 360px (dashboard, vault, analytics, notifications, search) bằng quy tắc `.grid > * { min-width: 0 }` và `min-w-0` cho tiêu đề card | `globals.css`, `card.tsx` |
| Biểu tượng ứng dụng | Favicon và manifest đổi sang bảng màu mới | `src/app/icon.svg`, `src/app/manifest.ts` |

## 2. Trung thực về dữ liệu và tính năng

| Yêu cầu trong brief | Trạng thái thật | Xử lý |
|---|---|---|
| XP, Nova Stars | **Không tồn tại** trong backend | Không hiển thị ở đâu cả |
| Daily Quests | Không có hệ thống quest | “Hôm nay chỉ cần 1 bước nhỏ”: 3 nhiệm vụ **tính từ hoạt động thật** trong ngày (phút học, phần bài, thẻ ôn). Sẵn có từ trước, không phải quest có thưởng. |
| Reward Center, Recovery Quest | Không tồn tại | Không tạo, không đưa vào menu |
| Bản đồ kỹ năng | Chưa có tính năng; chưa có KU PUBLISHED | Không đưa vào menu |
| Huy hiệu | **Có thật** (Achievement / UserAchievement) | Hiện số đã mở / tổng trên dashboard |
| Streak, nhắc nhở, kế hoạch 7 ngày | Có thật | Dùng nguyên dữ liệu |
| Boss trên bản đồ | `PathStage` có boss nhưng thuộc “Lộ trình đồ án Nova”, không thuộc module | Trên Journey Map, “BOSS” chỉ là **cột mốc hoàn thành module**, không có trận đấu hay phần thưởng |
| Nguồn tham chiếu | Dataset tri thức chưa có KU nào PUBLISHED (đều PENDING_REVIEW) | Trang chi tiết khóa học hiện trạng thái trống và giải thích rõ. Không hiện nguồn của KU chưa duyệt. |
| Khóa bài | Khóa mềm (sẵn có) | Ghi rõ “Xem trước bài” và việc hoàn thành chỉ tính khi đạt bài kiểm tra. Bấm vào nút trên bản đồ không ghi tiến độ. |

Không có testimonial, thống kê người dùng hay tính năng giả. Fixture của Journey Map chỉ tồn tại trong unit test.

## 3. Thay đổi backend (tối thiểu, chỉ đọc)

- `getRoadmap`: thêm `objectives` và `hasQuiz` cho mỗi bài (đọc thêm cột / quan hệ sẵn có).
- `publishedSourcesForLessons()`: truy vấn mới, chỉ lấy `reviewStatus = "PUBLISHED"`.
- Tìm kiếm: thêm truy vấn module và KU PUBLISHED.
- **Không có migration, không đổi schema, không ghi dữ liệu.** Hệ thống thu thập và kiểm chứng tri thức (`knowledge/`, quality gate, quy trình duyệt) không bị đụng tới.

## 4. Hạn chế còn lại

1. **Không có tệp V4** (`NOVA_Academy_Pastel_V4.html` và ảnh tham chiếu không có trên máy). Thiết kế dựng từ bảng màu và mô tả trong brief, nên có thể lệch chi tiết so với V4.
2. **Chưa audit WCAG đầy đủ.** Đã có: tương phản token đo bằng công thức, điều khiển bằng bàn phím cho điều hướng và Journey Map, `aria-current` / `aria-pressed` / `aria-label`, giảm chuyển động. Đã có thêm: axe-core tự động ở chế độ sáng và tối, 0 vi phạm (`ui-ux-test-report.md`). Chưa có: kiểm tra bằng trình đọc màn hình thật.
3. Các trang chưa được thiết kế lại sâu (chỉ đổi token và bỏ bóng cứng): Lộ trình đồ án Nova (`/path`), Phương pháp, Kho kiến thức, Thống kê, Thông báo, Cài đặt, Onboarding, Admin. Chúng nhận bảng màu mới tự động qua token.
4. Ảnh chế độ tối có ở `screenshots/after-dark/`. Thanh tiến độ trống trên thẻ tối có track khá mờ, nên chỉnh thêm.
5. `next lint` chưa được cấu hình trong repo (lệnh mở trình thiết lập tương tác), nên chưa chạy lint.
6. Tìm kiếm vẫn là trang `/search` (submit form), chưa có gợi ý tức thời (command palette).

## 5. Đề xuất bước tiếp

- Kiểm tra bằng trình đọc màn hình thật (NVDA/VoiceOver) — axe chỉ bắt được một phần lỗi.
- Khi admin xuất bản KU đầu tiên: kiểm tra lại mục “Nguồn tham chiếu” và kết quả tìm kiếm tri thức.
- Thiết kế lại `/path` cho đồng bộ với Journey Map (hiện là danh sách chặng).

## 6. Kết quả kiểm thử cuối (2026-12-16)

`tsc` không lỗi · Vitest 154/154 · `next build` thành công · Playwright 23/23 (Chromium) · tràn ngang và lỗi console: không có ở 8 viewport × 16 trang đã đo (`/admin` chuyển hướng với tài khoản demo nên không tính). Chi tiết: `ui-ux-test-report.md`, `responsive-audit.md`.


Cập nhật: thêm kiểm tra axe-core (0 vi phạm A/AA ở 64 lượt quét) và ảnh chế độ tối; Playwright 25 test (xem `ui-ux-test-report.md` về một lỗi thoáng qua đã chạy lại).
