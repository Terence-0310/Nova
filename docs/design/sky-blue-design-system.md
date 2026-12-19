# Nova Academy — Sky Blue Design System (V6)

Nguồn chân lý của token: `src/app/globals.css` (`:root`, `.dark`, `@theme inline`). Tài liệu này mô tả token và quy tắc dùng. Khi hai nơi lệch nhau, code là đúng.

Thay thế Pastel Edition (lavender). Tệp tham chiếu `NOVA_Academy_Sky_Blue_V6.html` và ảnh V6 không có trên máy, nên hệ màu dựng từ bảng màu và quy tắc trong brief.

## 1. Nguyên tắc

- Component chỉ dùng **token ngữ nghĩa** (`bg-brand`, `text-primary`, `bg-reward`…), không dùng mã màu.
- Mỗi nền pastel có một màu `-ink` đủ tương phản để đặt chữ/icon lên.
- Màu không bao giờ là dấu hiệu duy nhất của trạng thái: luôn kèm icon, nhãn hoặc kiểu viền.
- Không dùng pastel nhạt làm màu chữ trên nền trắng.

## 2. Ba tầng token

### 2.1 Primitive (mã màu gốc)

| Token | Mã | Vai trò trong brief |
|---|---|---|
| `--p-sky-100` | `#D6EAFB` | Primary Pastel Sky (12/2026; trước là `#CFE5FA`) |
| `--p-sky-50` | `#EAF3FD` | Sky nhạt (nền phụ) |
| `--p-sky-200` | `#A9CFF4` | Secondary Soft Ocean |
| `--p-ocean-700` | `#244D76` | Primary Action Ocean Blue (12/2026; trước là `#234A76`) |
| `--p-navy-900` | `#192F46` | Primary Text Deep Navy (12/2026; trước là `#1D3048`) |
| `--p-slate-600` | `#586C81` | Secondary Text |
| `--p-border` | `#DFE8F2` | Border |
| `--p-app-bg` | `#F5F8FC` | Application Background (12/2026; trước là `#F3F7FC`) |
| `--p-white` | `#FFFFFF` | Surface |
| `--p-mint-100` | `#D9EEE7` | Success Pastel Mint |
| `--p-peach-100` | `#F8E4D3` | Review Soft Peach |
| `--p-gold-300` | `#FFDA78` | Reward Nova Gold |

### 2.2 Semantic (vai trò)

| Vai trò | Token (nền / nhạt / mực) | Dùng cho |
|---|---|---|
| Nền, bề mặt, chữ | `bg`, `surface`, `surface-2`, `headline`, `paragraph`, `muted`, `line` | Toàn trang |
| Hành động chính | `primary` / `primary-ink` / `primary-hover` | CTA chính (ocean blue, chữ trắng) |
| Nhận diện | `brand` / `brand-soft` / `brand-strong` / `brand-ink` | Hero, mục nav đang chọn, tiến độ, trạm đang học, tab/bộ lọc đang chọn, logo |
| Hoàn thành / đúng | `mint` / `mint-soft` / `mint-ink`, `success` | Bài đã xong, trả lời đúng, ví dụ trong bài |
| Cần ôn / lỗ hổng | `peach` / `peach-soft` / `peach-ink`, `warning` | Nhắc ôn, số thẻ đến hạn, cảnh báo trong bài |
| Phần thưởng | `reward` / `reward-soft` / `reward-ink` / `reward-text` | Huy hiệu, streak đã học hôm nay, cột mốc, boss |
| Danh mục phụ | `ocean` / `ocean-soft` / `ocean-ink` | Màu danh mục thứ tư |
| Lỗi | `danger` / `danger-soft` | Lỗi, xóa |
| Code | `code-bg`, `code-ink`, `code-keyword/string/number/comment/title/type` | Khối code (tối ở cả hai chế độ) |

Tên cũ giữ làm alias: `secondary` → `brand-soft`, `tertiary` và `stroke` → `brand-strong` (chỉ dùng làm viền trang trí).

### 2.3 Trạng thái học

| Trạng thái | Token | Kèm theo |
|---|---|---|
| COMPLETED | `mint` + viền `state-completed` | icon tick |
| CURRENT | `brand` + viền `brand-ink` 3px | icon sách, nhãn "Bạn đang ở đây" |
| AVAILABLE | `surface` + viền `brand-strong` | icon Play |
| LOCKED | `state-locked-soft` + viền nét đứt `state-locked` | icon khóa |
| REVIEW_DUE | `peach` | icon xoay vòng |
| BOSS / cột mốc | `reward` | icon vương miện / cờ |
| Nhãn "Đã vững" (MASTERED) | `reward-soft` / `reward-text` | chỉ khi quiz tốt nhất ≥ 90% và đủ checklist |

### 2.4 Danh mục khóa học

`cat-programming` (sky), `cat-database` (mint), `cat-web` (peach), `cat-other` (ocean nhạt); mỗi màu có `-ink`.

Khóa nào thuộc danh mục nào được ghi tường minh theo slug trong `src/lib/course-category.ts`, cùng nhãn chữ ("Lập trình", "Cơ sở dữ liệu", "Web", "Kỹ năng chung"). Thẻ luôn hiện nhãn này, không chỉ dựa vào màu. Thêm module mới thì phải thêm slug vào bản đồ: `tests/unit/course-category.test.ts` sẽ fail nếu thiếu hoặc thừa.

## 3. Độ tương phản

Tính bằng công thức độ chói tương đối WCAG 2.x trên mã màu token (2026-12-16). **Đây là kiểm tra token, không phải tuyên bố toàn ứng dụng đạt WCAG.** Kiểm tra trên trang thật bằng axe-core: xem `docs/qa/regression-report.md`.

| Cặp | Sáng | Tối |
|---|---|---|
| headline / bg | 12.44 | 16.09 |
| paragraph / surface | 9.83 | 11.07 |
| muted / surface | 5.42 | 6.55 |
| muted / bg | 5.04 | — |
| primary-ink / primary | 9.08 | 11.17 |
| brand-ink / brand | 7.02 | 8.93 |
| brand-ink / brand-soft | 8.10 | 11.19 |
| ocean-ink / ocean | 8.24 | 8.82 |
| peach-ink / peach | 6.57 | 8.98 |
| mint-ink / mint | 6.25 | 8.17 |
| reward-ink / reward | 9.91 | 9.91 |
| reward-text / reward-soft | 7.06 | — |
| danger / surface | 6.50 | 8.10 |
| state-completed / surface (đồ họa, cần ≥ 3) | 3.96 | 8.82 |
| state-locked / surface (đồ họa, cần ≥ 3) | 3.77 | 5.18 |
| ring / bg (đồ họa, cần ≥ 3) | 8.44 | 11.17 |
| Màu cú pháp code / code-bg | ≥ 6.25 | ≥ 7.46 |

`brand-strong` (`#A9CFF4`) trên trắng chỉ 1.63:1, nên **chỉ dùng làm viền trang trí**, không dùng để phân biệt trạng thái.

## 4. Chữ

- **Một họ chữ: Be Vietnam Pro** (`@fontsource/be-vietnam-pro`), hỗ trợ đầy đủ dấu tiếng Việt. Không thêm font khác.
- Code: JetBrains Mono.
- Tiêu đề phân biệt bằng độ đậm (700–800); số liệu dùng `tabular-nums`.

## 5. Khoảng cách, bo góc, bóng, chuyển động

- Lưới 4/8 px theo thang Tailwind.
- Bo góc: `--radius-sm`, `--radius-md`, `--radius-card` (1.25rem), `--radius-xl`.
- Bóng: `--shadow-card`, `--shadow-pop`, `--shadow-float` — ánh navy, độ mờ thấp.
- Motion token: `--dur-fast` 120ms, `--dur-normal` 180ms, `--dur-interaction` 240ms, `--dur-layout` 300ms, `--dur-celebration` 500ms; easing `--ease-standard`, `--ease-enter`, `--ease-exit`. Tên cũ `--ease-out`, `--duration-*` là alias.

## 6. Biểu tượng

- Chỉ dùng **Lucide** (`lucide-react`); icon lưu theo tên trong DB đi qua `src/components/ui/icon.tsx`.
- Không dùng emoji làm biểu tượng điều hướng hay trạng thái.
- Icon trang trí có `aria-hidden`; nút chỉ có icon phải có tên truy cập.

## 7. Component nền

| Component | Tệp | Ghi chú |
|---|---|---|
| Button | `src/components/ui/button.tsx` | `primary` (ocean), `reward` (vàng), `secondary` (sky nhạt), `outline`, `ghost`, `dark`, `danger`, `link` |
| Badge | `src/components/ui/badge.tsx` | tone `brand`, `ocean`, `mint`, `teal`, `warn`, `reward`, `yellow`, `navy`, `danger`, `outline`, `muted`, `soft` |
| Progress / ProgressRing | `src/components/ui/progress.tsx` | nền `brand-soft`, thanh `brand-ink`; 100% chuyển `state-completed`; tên mặc định "Tiến độ" |
| StatusIcon / StatusBadge | `src/components/learning/status.tsx` | icon khác nhau cho từng trạng thái |
| EmptyState | `src/components/ui/empty-state.tsx` | dùng cho mọi chỗ thiếu dữ liệu thật |
| CodeBlock | `src/components/code-copy.tsx` | nút "Chép", khối nhận focus bàn phím |

## 8. Chế độ tối

- Mọi token ngữ nghĩa có giá trị riêng trong `.dark`; không đảo màu bằng filter.
- `reward` (vàng) giữ nguyên ở hai chế độ; chữ trên nó luôn là navy.
- Màu cứng còn lại có chủ đích: HTML email trong `src/server/mail.ts` (email không dùng CSS variable).

## Khóa màu taskbar (12/2026)

Bảng màu 12/2026 (`#F5F8FC` nền · `#FFFFFF` bề mặt · `#D6EAFB` nhấn · `#244D76` nút chính · `#192F46` chữ) chỉ áp cho vùng nội dung. Taskbar (rail desktop, ngăn kéo, thanh điều hướng di động, flyout, tooltip) phải giữ nguyên 100% như trước.

Biến CSS kế thừa **giá trị đã tính**, nên chỉ đổi primitive ở `:root` là taskbar cũng đổi màu. Vì vậy các phần tử taskbar trong `src/components/layout/app-shell.tsx` mang class `taskbar-tokens`, và `globals.css` có quy tắc `html:not(.dark) .taskbar-tokens` khai báo lại các token ngữ nghĩa taskbar dùng (`--bg`, `--headline`, `--primary`, `--brand`, `--brand-ink`, `--ring`…) bằng mã màu cũ (`#CFE5FA`, `#234A76`, `#1D3048`, `#F3F7FC`). Chế độ tối không đổi.

Kiểm chứng: `tests/qa100/screens.spec.ts` ghi `taskbar-fingerprint.json` (vị trí, kích thước, màu nền, gradient, màu chữ, viền, bo góc, cỡ chữ, bóng, thời lượng chuyển động của từng phần tử taskbar ở 1440 px và 390 px). `tests/qa100/report.mjs` so bản trước/sau và ghi kết quả vào `docs/qa/qa100/KET-QUA-100-CA.md`. Khi thêm token mới mà taskbar dùng, nhớ khai báo lại trong `.taskbar-tokens`.
