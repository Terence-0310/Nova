# Nova Academy: Design System (Pastel Edition)

Nguồn chân lý của token: `src/app/globals.css` (`:root`, `.dark`, `@theme inline`). Tài liệu này mô tả token và quy tắc dùng. Khi hai nơi lệch nhau, code là đúng.

> **Về bản tham chiếu V4:** tệp `NOVA_Academy_Pastel_V4.html` và các ảnh tham chiếu **không có trên máy làm việc** (đã tìm trong `D:\`, Downloads, Desktop, Documents). Hệ thống này được dựng từ bảng màu và mô tả trong yêu cầu, không sao chép từ tệp V4.

## 1. Nguyên tắc

- **Bình tĩnh, rõ ràng, ít nhiễu.** Nền sáng ấm, pastel cho bề mặt, tím than cho chữ và CTA quan trọng.
- **Màu không bao giờ là tín hiệu duy nhất.** Mỗi trạng thái có thêm biểu tượng, nhãn chữ hoặc kiểu viền.
- **Không bóng cứng, không gradient nặng, không glassmorphism.** Bóng chỉ dùng để tách lớp, rất nhẹ.
- **Tên token cũ được giữ** (`bg`, `surface`, `headline`, `accent`, `secondary`, `tertiary`, `stroke`, …), nên hơn 300 chỗ dùng đổi màu đồng loạt mà không phải sửa từng trang.

## 2. Màu

### 2.1 Bảng gốc

| Vai trò | Token | Sáng | Tối |
|---|---|---|---|
| Nền trang | `--bg` | `#F8F7FB` | `#14121D` |
| Bề mặt (card) | `--surface` | `#FFFFFF` | `#1D1A29` |
| Bề mặt phụ | `--surface-2` | `#FBFAFF` | `#221F31` |
| Chữ tiêu đề | `--headline` | `#28243D` | `#F3F0FF` |
| Chữ thân | `--paragraph` | `#3B3654` | `#D6D2E6` |
| Chữ phụ | `--muted` | `#6B6684` | `#A39EB9` |
| Đường kẻ | `--line` | `#E9E6F2` | `#2E2A40` |
| CTA chính | `--primary` / `--primary-ink` | `#28243D` / `#FFFFFF` | `#D1C3F6` / `#1D1A29` |
| Nova Yellow | `--accent` / `--accent-ink` | `#FFDB58` / `#28243D` | giữ nguyên |

### 2.2 Pastel: mỗi màu có bộ ba `màu / -soft / -ink`

| Pastel | Nền (`--x`) | Nền nhạt (`--x-soft`) | Chữ trên nền (`--x-ink`) |
|---|---|---|---|
| Lavender | `#D1C3F6` | `#F1ECFD` | `#4F3FA3` |
| Peach | `#FFE0BD` | `#FFF3E6` | `#8A4B12` |
| Pink | `#F5C9E6` | `#FCEDF6` | `#8C2F6B` |
| Mint | `#D7EEE6` | `#EDF8F4` | `#22695A` |

Quy tắc: **chữ trên nền pastel luôn dùng `-ink` cùng họ** (ví dụ `bg-mint text-mint-ink`). Không đặt chữ `muted` lên nền pastel đậm.

### 2.3 Ngữ nghĩa và trạng thái học

| Ý nghĩa | Token | Dùng cho |
|---|---|---|
| Thành công | `--success` (= mint-ink) | thông báo, xu hướng tăng |
| Cảnh báo | `--warning` (= peach-ink) | gợi ý học trước, cần ôn |
| Lỗi | `--danger` | lỗi, xóa dữ liệu |
| Thông tin | `--info` | ghi chú trung tính |
| Locked | `--state-locked`, `-soft` | nút chưa đủ điều kiện (viền **nét đứt** + biểu tượng khóa) |
| Available | `--state-available` (= lavender-ink) | bài sẵn sàng |
| In progress | `--state-progress` (= accent) | bài đang học |
| Completed | `--state-completed` | đường đã đi, vòng hoàn thành |
| Mastered | `--state-mastered` (= lavender-ink) | biểu tượng ngôi sao đặc |
| Review required | `--state-review` (= peach-ink) | biểu tượng xoay vòng |

### 2.4 Độ tương phản (đã tính, không phải tuyên bố tuân thủ)

Tính bằng công thức độ chói tương đối WCAG 2.x trên mã màu token (script tạm, chạy ngày 2026-12-16). **Đây chỉ là kiểm tra token, không phải audit WCAG toàn bộ ứng dụng.**

| Chữ / nền | Sáng | Tối |
|---|---|---|
| `headline` / `bg` | 13.96 | 16.51 |
| `paragraph` / `surface` | 11.40 | 11.54 |
| `muted` / `surface` | 5.44 | 6.61 |
| `muted` / `state-locked-soft` | 4.80 | 6.11 |
| `headline` / `lavender` | 9.11 | 10.27 |
| `lavender-ink` / `lavender` | 4.99 | 6.74 |
| `lavender-ink` / `lavender-soft` | 7.06 | 9.11 |
| `peach-ink` / `peach` | 5.38 | 8.89 |
| `pink-ink` / `pink` | 5.26 | 7.80 |
| `mint-ink` / `mint` | 5.33 | 8.00 |
| `accent-ink` / `accent` | 11.01 | 11.01 |
| `primary-ink` / `primary` | 14.89 | 10.43 |
| `state-completed` / `surface` (nét vẽ, không phải chữ) | 3.37 | 9.13 |

Ban đầu `lavender-ink` là `#5A48B0`, đạt 4.30:1 trên `lavender` (dưới 4.5:1). Đã đổi thành `#4F3FA3` (4.99:1).

## 3. Chữ

- **Một họ chữ: Be Vietnam Pro** (`@fontsource/be-vietnam-pro`, 400/500/600/700/800), hỗ trợ đầy đủ dấu tiếng Việt. Đã gỡ Lexend.
- `--font-display` và chữ thân dùng cùng họ; tiêu đề phân biệt bằng độ đậm (700–800).
- Code: font mono hệ thống.
- Thang cỡ: 11 (nhãn nhóm, chữ phụ trong nút bản đồ) · 12 · 13 · 14 (thân UI) · 16 · 18 (tiêu đề card) · 20–24 (tiêu đề trang) · 28–36 (hero).
- Số liệu dùng `tabular-nums` để không nhảy layout.

## 4. Khoảng cách, bo góc, bóng, chuyển động

- **Lưới 4/8 px** theo thang Tailwind (`1` = 4px).
- Bo góc: `--radius-sm` (input nhỏ), `--radius-md`, `--radius-card` = 1.25rem (card), `--radius-xl` (hero, panel lớn).
- Bóng: `--shadow-card` (card), `--shadow-pop` (hover, tooltip), `--shadow-float` (drawer, bottom sheet, menu). Tất cả mềm, độ mờ thấp. Đã thay toàn bộ bóng cứng kiểu `3px 3px 0` và `6px 6px 0`.
- Chuyển động: `--duration-fast/base/slow`, `--ease-out`. Có các tiện ích `animate-fade-in`, `animate-drawer-in`, `animate-sheet-up` và `animate-node-pulse`.
- Khi `prefers-reduced-motion: reduce`, tất cả animation trên bị tắt và transition rút về 0.01ms.

## 5. Biểu tượng

- **Chỉ dùng Lucide** (`lucide-react`). Icon lưu theo tên trong DB đi qua `src/components/ui/icon.tsx`.
- Cỡ: sidebar 20px, header 18px, inline 16px, trong nút Journey 24px.
- **Không dùng emoji làm biểu tượng điều hướng hay trạng thái.** Đã thay các ký hiệu ▶ ↻ ＋ 🃏 🎉 💪 👋 🌟 trên dashboard và kết quả quiz bằng icon Lucide hoặc bỏ đi.
- Icon trang trí có `aria-hidden`; icon mang nghĩa có `aria-label`.

## 6. Component nền

| Component | Tệp | Ghi chú |
|---|---|---|
| Button | `src/components/ui/button.tsx` | `primary` (tím than), `reward` (vàng), `secondary` (lavender), `outline`, `ghost`, `danger`, `link`; size `sm/md/lg/icon`; focus ring `--ring` |
| Badge | `src/components/ui/badge.tsx` | tone `lavender/pink/mint/teal/warn/yellow/navy/danger/outline/muted/soft` |
| Progress / ProgressRing | `src/components/ui/progress.tsx` | nền lavender-soft, thanh lavender-ink, 100% chuyển sang `state-completed` |
| StatusIcon / StatusBadge | `src/components/learning/status.tsx` | icon khác nhau cho từng trạng thái (sao, tick, xoay vòng, chấm) |
| EmptyState | `src/components/ui/empty-state.tsx` | viền nét đứt, dùng cho mọi chỗ thiếu dữ liệu thật |
| Input / Switch | `src/components/ui/input.tsx` | focus lavender-ink + ring lavender |
| PageHeader | `src/components/ui/page-header.tsx` | eyebrow dạng pill lavender |
| CodeBlock | `src/components/code-copy.tsx` | nút “Chép” cho code markdown và HTML bài học |

## 7. Chế độ tối

- Mọi token có giá trị trong `.dark`; pastel chuyển thành bề mặt trầm, giữ màu `-ink` sáng.
- Nova Yellow giữ nguyên ở cả hai chế độ. Chữ trên nó luôn dùng `accent-ink` (#28243D), nên đạt 11:1 ở cả hai.
- Màu cứng còn lại có chủ đích: nền khối code `#28243D` (tối ở cả hai chế độ) và HTML email trong `src/server/mail.ts` (email không dùng CSS variable).
