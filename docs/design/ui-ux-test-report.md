# UI/UX test report — Pastel Edition

Mọi số liệu dưới đây lấy từ lần chạy cuối trên mã nguồn hiện tại (2026-12-16). Mục nào chưa chạy được ghi rõ là chưa chạy.

## Tổng hợp

| Kiểm tra | Lệnh | Kết quả |
|---|---|---|
| Kiểu TypeScript | `npx tsc --noEmit` | Không lỗi |
| Unit test | `npx vitest run` | 12 file, **154/154 passed** |
| Build production | `npx next build` | Thành công |
| E2E (Playwright, Chromium) | `npx playwright test` | Lần chạy đầy đủ cuối: **24/25 passed** (7.2 phút, 4 worker). Test hỏng là `visual` với 1 lỗi console thoáng qua `Invalid or unexpected token` ở `/` trên dev server; chạy lại riêng `visual`: **2/2 passed**, không lỗi console. Xem mục "Lỗi thoáng qua" |
| Tràn ngang / lỗi console | `visual.spec.ts` → `_measurements.json` | `overflow: []`, `errors: []` |
| Lint | `next lint` | **Chưa chạy** — dự án chưa cấu hình ESLint (lệnh mở hộp thoại cài đặt tương tác) |
| axe-core (WCAG 2.0/2.1 A + AA) | `tests/e2e/a11y.spec.ts` | **0 vi phạm** ở 4 lượt quét trang công khai và 60 lượt quét trang học viên (15 trang × sáng/tối × 390/1440). Báo cáo: `docs/design/a11y/axe-public.json`, `axe-app.json` |
| WCAG | — | **Chưa audit đầy đủ**. axe chỉ bắt được một phần lỗi tự động; chưa kiểm tra bằng trình đọc màn hình thật |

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
- Chế độ tối: `docs/design/screenshots/after-dark/` (18 ảnh, 6 trang × 390/768/1440). Ảnh tạo bằng cách thêm class `dark` vào `<html>` sau khi tải trang, giống nút đổi giao diện; không ghi cài đặt vào DB.
- Chưa chụp: trang admin (cần tài khoản admin; DB test không có).

## Chưa kiểm thử

- Trình duyệt Firefox/WebKit (chỉ chạy Chromium).
- Trình đọc màn hình thật (NVDA/VoiceOver).
- Hiệu năng (Lighthouse / Web Vitals).

## axe-core: lỗi tìm thấy và cách sửa

Lần quét đầu (trước khi sửa), trang học viên: 497 vị trí vi phạm thuộc 5 quy tắc; trang công khai: 2 quy tắc.

| Quy tắc (mức) | Nguyên nhân | Sửa |
|---|---|---|
| `button-name` (critical) | Nút xóa ghi chú trong Kho kiến thức chỉ có icon | `aria-label="Xóa ghi chú"` |
| `aria-required-children` (critical) | Dãy chọn câu trong quiz dùng `role="tablist"` nhưng nút không phải `tab` | `role="group"` + `aria-current="step"` cho câu đang làm |
| `aria-progressbar-name` (serious) | `Progress` không có tên khi không truyền `label` | Tên mặc định "Tiến độ" + `aria-valuetext` |
| `color-contrast` (serious) | Tiêu đề nhóm menu `text-muted/80`; `opacity` trên thẻ (kế hoạch tuần, huy hiệu, nút trong kho ghi chú); chữ vàng trên nền trắng ở trang đăng nhập | Bỏ opacity trên chữ, dùng `text-muted`; cột trái trang đăng nhập chuyển sang nền lavender, chữ nhấn `lavender-ink` |
| `label-content-name-mismatch` (serious) | `aria-label` của streak, chuông thông báo, thẻ lật không chứa chữ đang hiển thị | Bỏ `aria-label`, dùng chữ `sr-only` + `aria-hidden` cho phần hiển thị. Thẻ lật: tên lấy từ mặt đang hiện, mặt úp `aria-hidden` (trước đây trình đọc màn hình không đọc được câu hỏi) |
| `scrollable-region-focusable` (serious) | Khối code cuộn ngang không nhận focus bàn phím | `tabIndex={0}` cho mọi `<pre>` cuộn được và bảng markdown |
| `list` (serious) | Trang giới thiệu: `<p>` nằm trực tiếp trong `<ol>` | Đưa tiêu đề ra ngoài danh sách |

Các mức moderate/minor cũng được ghi vào báo cáo JSON; lần chạy cuối không có.

## Lỗi thoáng qua và lỗi hydrate

- Hydrate lệch ở `/notifications`: "1 phút trước" (server) ≠ "2 phút trước" (client) khi render đúng lúc qua phút. Sửa bằng `suppressHydrationWarning` trên phần tử hiển thị thời gian tương đối trong các client component (thông báo, kho kiến thức, ghi chú).
- `Invalid or unexpected token` ở `/` chỉ xuất hiện một lần khi 4 worker cùng chạy trên dev server (biên dịch theo yêu cầu) và không tái hiện khi chạy lại. Chưa xác định chắc nguyên nhân; nghi do tải chunk đang biên dịch dở.
