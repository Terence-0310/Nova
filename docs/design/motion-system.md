# Hệ thống chuyển động — NOVA Academy V8

Áp dụng cho mọi trang trong app (`src/app/(app)`). Chỉ dùng CSS và Web Animations API, không thêm thư viện animation.

## 1. Nguyên tắc

1. **Chỉ animate `transform` và `opacity`.** Hai thuộc tính này chạy trên compositor và không gây layout lại.
   - Ngoại lệ có chủ đích:
     - Độ rộng sidebar (`width`) và lề nội dung chính (`padding`) khi thu gọn.
     - Menu con (`grid-template-rows`).
     - Đổi màu nền và viền khi hover.
2. **Ngắn và có mục đích.** Chuyển động báo cho người dùng biết điều gì vừa thay đổi. Không dùng làm trang trí liên tục. Hiệu ứng lặp vô hạn duy nhất là vòng "thở" của nút đang học trên bản đồ.
3. **Không trì hoãn nội dung chính.**
   - Lần tải trang đầu tiên không có hiệu ứng chuyển trang.
   - Hero của dashboard (phần tử LCP) không có hiệu ứng xuất hiện.
4. **Tôn trọng `prefers-reduced-motion`.** Mọi animation và transition rút về 0.01ms, không có độ trễ, không lặp. Các hiệu ứng hover và nhấn không di chuyển phần tử.
5. **Không giả lập kết quả.** Hiệu ứng thưởng, ví dụ toast "+10 XP", chỉ hiện số liệu server vừa trả về từ sổ cái.

## 2. Token

| Token | Giá trị | Dùng cho |
| --- | --- | --- |
| `--dur-fast` | 120ms | hover, đổi màu, nhấn |
| `--dur-normal` | 180ms | nút, chip, nhấc thẻ |
| `--dur-interaction` | 240ms | ô chọn của lịch, đổi tháng, chuyển trang, nội dung đổi |
| `--dur-layout` | 300ms | khối xuất hiện, menu con |
| `--dur-sidebar` | 340ms | thu gọn sidebar, capsule nối thanh dọc |
| `--dur-celebration` | 500ms | thanh tiến độ lấp đầy |

| Easing | Giá trị | Dùng cho |
| --- | --- | --- |
| `--ease-standard` | `cubic-bezier(0.2, 0.75, 0.25, 1)` | tương tác thường |
| `--ease-soft` | `cubic-bezier(0.22, 1, 0.36, 1)` | trượt (capsule, ô chọn của lịch, thanh tiến độ) |
| `--ease-enter` | `cubic-bezier(0.16, 1, 0.3, 1)` | phần tử xuất hiện |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | phần tử biến mất |

## 3. Thành phần (`src/app/globals.css`)

| Class | Hiệu ứng | Ghi chú |
| --- | --- | --- |
| `.page-enter` | opacity 0→1, dịch lên 8px, 240ms | `src/app/(app)/template.tsx`; bỏ qua lần tải đầu (cờ cấp module) để HTML từ server hiện ngay và không lệch khi hydrate |
| `.rise` + `--i` | opacity, dịch lên 10px, 300ms; trễ `min(--i, 5) × 50ms` | khối phụ của dashboard; tối đa 250ms trễ, toàn bộ xong trong ≤ 550ms |
| `.animate-fade-up` | opacity, dịch lên 6px, 240ms | chi tiết ngày của lịch, nhật ký đã lưu |
| `.animate-cal-next` / `-prev` | opacity, trượt ngang 14px | lưới tháng khi đổi tháng, theo hướng đi |
| `.animate-bar-fill` | `scaleX` 0→1, 500ms, trễ 120ms | thanh tiến độ khóa học và cấp độ; dùng `scaleX`, không đổi `width` |
| `.press` | `scale(0.98)` khi nhấn | thẻ khóa học, nhiệm vụ; `Button` dùng `active:scale-[0.98]` |
| `.lift` | dịch lên 2px và bóng đậm hơn khi hover | chỉ trên thiết bị có hover thật (`@media (hover: hover)`) |
| `[data-loading]` + `.nav-skeleton` | mờ dần vào 160ms, nhịp opacity 1.6s | skeleton khi chuyển trang chậm (`src/components/layout/nav-skeleton.tsx`); tắt khi `prefers-reduced-motion` |

### Chuyển trang: thanh tiến trình rồi skeleton

- Không dùng `loading.tsx`/Suspense: React 19 giữ fallback tối thiểu ~300ms nên mọi lần chuyển trang sẽ chậm thêm.
- `navigation-progress.tsx` bắt cú bấm link nội bộ. Sau **150ms** chưa xong thì hiện thanh mảnh ở mép trên. Sau **400ms** (`SKELETON_AFTER_MS`) thì `NavSkeleton` phủ lên `<main>` một skeleton đúng dạng trang đích (`shapeFor` trong `src/lib/nav-shape.ts`: dashboard, lưới, đọc bài, lịch, danh sách). Sidebar và thanh dưới nằm ngoài `<main>` nên giữ nguyên và vẫn bấm được.
- Trang mới về (URL đổi) thì cả hai biến mất ngay. Điều hướng nhanh không bao giờ thấy skeleton. Tối đa 8 giây thì tự bỏ.
- E2E `ui-shell.spec.ts` kiểm tra: mạng chậm 900ms có thanh rồi skeleton dạng `grid`; điều hướng nhanh thì nếu skeleton có hiện cũng chỉ sau ≥ 400ms và trước khi trang mới xong.

### Ô chọn của lịch học (`learning-calendar.tsx`)

- Có một khối highlight dùng chung. Vị trí tính từ **chỉ số ô** (`col × 100%`, `row × 100%`), không đo DOM, nên không có layout thrashing. Khối di chuyển bằng `translate3d` với 240ms và `--ease-soft`.
- E2E kiểm tra khối highlight khớp ô đang chọn (lệch ≤ 1px) sau khi click, sau phím mũi tên, sau khi đổi tháng và khi về hôm nay.

### Capsule sidebar

Xem `sidebar-implementation.md`. Capsule chỉ trượt trong 400ms sau khi đổi route. Các cập nhật do ResizeObserver thì nhảy thẳng tới vị trí mới.

## 4. Kiểm thử chuyển động

- `tests/e2e/a11y.spec.ts` và `visual.spec.ts` đo ở **trạng thái cuối**. Hàm `settle()`:
  1. chờ skeleton chuyển trang (`[data-loading]`) biến mất;
  2. chờ mọi animation hữu hạn kết thúc thật (`getAnimations().finished`).
  - Không chờ bằng một khoảng thời gian cố định.
  - Quá 5 giây mà còn hiệu ứng chưa xong thì test **fail** và liệt kê hiệu ứng bị kẹt.
- Lý do: cách chờ cố định 400ms trước đây đã cho axe đo tương phản khi khối còn mờ, và chụp ảnh trúng skeleton.

## 5. Chưa đo

Chưa có số đo FPS hoặc frame time cho các hiệu ứng này. Không tuyên bố đạt 60 FPS. Số đo sẽ có ở bước hiệu năng tổng (`scripts/perf-measure.mjs`).
