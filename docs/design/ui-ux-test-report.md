# UI/UX test report — Pastel Edition

Mọi số liệu dưới đây lấy từ lần chạy cuối trên mã nguồn hiện tại (2026-12-16). Mục nào chưa chạy được ghi rõ là chưa chạy.

## Tổng hợp

| Kiểm tra | Lệnh | Kết quả |
|---|---|---|
| Kiểu TypeScript | `npx tsc --noEmit` | Không lỗi |
| Unit test | `npx vitest run` | 12 file, **154/154 passed** |
| Build production | `npx next build` | Thành công |
| E2E (Playwright, Chromium) | `npx playwright test` | **23/23 passed** (4.2 phút, 3 worker) |
| Tràn ngang / lỗi console | `visual.spec.ts` → `_measurements.json` | `overflow: []`, `errors: []` |
| Lint | `next lint` | **Chưa chạy** — dự án chưa cấu hình ESLint (lệnh mở hộp thoại cài đặt tương tác) |
| WCAG | — | **Chưa audit đầy đủ**; chỉ có bảng tương phản tính toán (xem `design-system.md`) và kiểm tra bàn phím trong E2E |

## Unit test mới cho giao diện

- `tests/unit/nav.test.ts` — 17 test: khớp route lồng nhau (`/lessons/...` → Hành trình, `/quiz/mistakes` → Sổ lỗi sai, không phải Hành trình), `"/"` chỉ khớp chính nó, chọn tiền tố dài nhất.
- `tests/unit/journey.test.ts` — 57 test: bố cục bản đồ với 1/5/10/30/100 nút × 10 chiều rộng (nút và nhãn nằm trong khung, khoảng cách tối thiểu, tọa độ đường SVG hợp lệ); trạng thái nút; tiến độ; cột mốc. Ngoài ra một fixture 32 bài. Dữ liệu là fixture trong test, không nạp vào DB.

## E2E mới (`tests/e2e/ui-shell.spec.ts`)

1. Desktop: menu có nhóm Học tập / Luyện tập / Cá nhân; `aria-current` đúng ở route lồng nhau; tài khoản không phải admin không thấy nhóm Quản trị; thu gọn sidebar giữ nguyên sau khi tải lại; tooltip khi thu gọn.
2. Di động: drawer mở, Esc đóng, chọn route thì đóng; bottom nav.
3. Tìm kiếm toàn cục: có mục Khóa học và Bài học; **không** có mục "Kiến thức đã kiểm duyệt" vì DB test không có KU nào PUBLISHED.
4. Journey Map desktop: "Về vị trí đang học" đưa focus tới nút hiện tại, panel chi tiết, phím mũi tên, SVG có `pointer-events: none`, chế độ danh sách.
5. Journey Map di động (390px): chạm nút mở bottom sheet, Esc đóng, không cuộn ngang.
6. Chi tiết khóa học: có bản xem trước hành trình; mục nguồn hiển thị trạng thái rỗng trung thực.

## Thay đổi ở test cũ

- `learning-flow.spec.ts` (nhập tiến độ cũ): bài có điểm nằm ở khóa khác khóa mặc định của bản đồ, nên test chuyển sang chế độ Danh sách và duyệt các khóa trong ô "Khóa học" tới khi thấy "Điểm cao nhất 100%". Mục đích kiểm tra (điểm nhập được gộp vào tài khoản) giữ nguyên.
- `visual.spec.ts`: thêm 9 trang chỉ đo tràn ngang; bỏ qua trang khi bị chuyển hướng (ví dụ `/admin` với tài khoản demo).

## Lỗi phát hiện trong quá trình test và đã sửa

| Lỗi | Sửa |
|---|---|
| Overlay dev indicator của Next chặn click nút thu gọn | `devIndicators: false` chỉ khi `NEXT_DIST_DIR=.next-e2e` |
| Tràn ngang @360 ở dashboard, vault, analytics, notifications, search | xem `responsive-audit.md` |
| Tương phản `lavender-ink` trên `lavender` 4.30:1 | đổi `#4f3fa3` → 4.99:1 |
| Nhãn bản đồ chồng nhau, đường đi cắt qua nhãn | tăng khoảng cách hàng, nhãn có nền |

## Ảnh trước/sau

- Trước: `docs/design/screenshots/before/` (21 ảnh, 7 trang × 390/768/1440).
- Sau: `docs/design/screenshots/after/` (cùng bộ, kèm `_measurements.json`).
- Chưa chụp: dark mode, trang admin (cần tài khoản admin; DB test không có).

## Chưa kiểm thử

- Trình duyệt Firefox/WebKit (chỉ chạy Chromium).
- Trình đọc màn hình thật (NVDA/VoiceOver).
- Dark mode bằng ảnh chụp; tương phản dark mode chỉ tính toán.
- Hiệu năng (Lighthouse / Web Vitals).
