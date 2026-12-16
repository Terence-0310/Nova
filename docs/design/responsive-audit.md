# Responsive audit — Pastel Edition

Phương pháp: `tests/e2e/visual.spec.ts` mở trang thật (dev server + DB `nova_e2e`, tài khoản demo) ở từng viewport, đo `document.documentElement.scrollWidth > innerWidth` (tràn ngang) và lỗi console, ghi vào `docs/design/screenshots/after/_measurements.json`. Ảnh full-page chụp ở 390 / 768 / 1440.

## Ma trận đo

Viewport: 360×800, 390×844, 768×1024, 1024×768, 1280×800, 1366×768, 1440×900, 1920×1080.

| Trang | Đo tràn ngang | Ảnh |
|---|---|---|
| `/welcome` | 8 viewport | 390/768/1440 |
| `/` (dashboard) | 8 viewport | 390/768/1440 |
| `/roadmap` | 8 viewport | 390/768/1440 |
| `/modules` | 8 viewport | 390/768/1440 |
| `/modules/sql-database-basics` | 8 viewport | 390/768/1440 |
| `/lessons/ham-function` | 8 viewport | 390/768/1440 |
| `/review` | 8 viewport | 390/768/1440 |
| `/admin` | 8 viewport | — (tài khoản demo không phải admin → chuyển hướng về `/`; spec bỏ qua khi pathname đổi) |
| `/vault`, `/analytics`, `/notifications`, `/mistakes`, `/search?q=sql`, `/settings`, `/path`, `/method`, `/focus` | 8 viewport | không chụp |

Kết quả lần chạy cuối: `{"overflow": [], "errors": []}` — không trang nào tràn ngang, không lỗi console ở mọi viewport đã đo.

## Lỗi đã tìm thấy và cách sửa

| Trang @360 | Tràn trước khi sửa | Nguyên nhân | Sửa |
|---|---|---|---|
| dashboard | +23px | item grid mặc định `min-width: auto`; nút "chủ đề yếu" không xuống dòng | `.grid > * { min-width: 0 }` (base layer, `globals.css`), nút `whitespace-normal` |
| vault | 620px | CardHeader con đầu không co | `CardHeader` thêm `[&>*:first-child]:min-w-0` |
| analytics | 426px | item grid chứa biểu đồ | quy tắc grid `min-w-0` |
| notifications | 452px | như trên | như trên |
| search | 366px | lưới flashcard | `grid-cols-1 … [&>*]:min-w-0` |

Các số "trước" lấy từ lần đo trong quá trình làm (probe tạm, đã xóa); lần chạy cuối xác nhận `scrollWidth = innerWidth` ở mọi nơi.

Các lỗi bố cục khác phát hiện khi xem ảnh:

- Bản đồ hành trình trong trang chi tiết khóa học bị panel bên chèn hẹp → dùng `detail="overlay"` (bảng chi tiết nổi, không chiếm cột).
- Nhãn nút trên bản đồ chồng nhau/bị đường đi cắt qua → tăng `rowGap` (`nodeSize + 100`), nhãn có nền `bg-surface/95`.
- Thanh tiến độ trong hero không thấy được trên nền lavender → track `bg-surface`.

## Vùng cuộn ngang có chủ ý

Những phần tử này cuộn ngang trong khung riêng, không làm trang tràn:

- Khối code (`pre`) trong bài học, quiz, ghi chú; bảng trong markdown.
- Dải chọn chương trên bản đồ hành trình (`chapter-selector.tsx`).
- Nhóm lọc trạng thái trong danh mục khóa học (`course-catalog.tsx`).
- Thanh các bước của bài học (`lesson-player.tsx`).
- Lịch hoạt động 12 tuần (`charts.tsx`).
- Bảng trong `/admin/knowledge`.

## Hành vi theo breakpoint

| Breakpoint | Điều hướng | Dashboard | Bản đồ hành trình |
|---|---|---|---|
| < 1024 | Drawer (hamburger) + bottom nav 4 mục + "Menu" | 1 cột | Bảng chi tiết dạng bottom sheet (< 640) / thẻ nổi (≥ 640) |
| ≥ 1024 | Sidebar 256px, thu gọn 76px (cookie `nova_sidebar`) | 1 cột đến `xl` | Panel chi tiết dính bên phải (trang `/roadmap`) |
| ≥ 1280 (`xl`) | như trên | 2 cột ~65:35 | như trên |

## Hạn chế

- Ảnh full-page chụp phần tử `fixed` (bottom nav) tại vị trí viewport lúc chụp, nên trong ảnh 390/768 thanh này nằm giữa trang. Đây là đặc điểm của ảnh chụp, không phải lỗi bố cục.
- Chưa chụp ảnh dark mode; chưa đo ở zoom 200% / text-only zoom.
- Đo tràn chỉ phát hiện tràn ở cấp tài liệu; không phát hiện chữ bị cắt bên trong phần tử có `overflow: hidden`.
