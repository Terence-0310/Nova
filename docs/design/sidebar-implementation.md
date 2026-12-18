# Sidebar: rail icon cố định

Mã nguồn: `src/lib/nav.ts` (cấu trúc, logic active, có unit test), `src/components/layout/sidebar.tsx` (giao diện), `src/components/layout/app-shell.tsx` (khung trang, tooltip/menu trang con, header, drawer, thanh dưới di động). Phân tích ảnh tham khảo: `sidebar-reference-analysis.md`.

Trên desktop, sidebar luôn là một rail icon rộng 64px và không bung ra. Rê chuột vào icon thì hiện tên mục. Hai mục có trang con hiện một menu nhỏ các trang con. Trên di động, drawer vẫn là menu đầy đủ.

## 1. Cấu trúc

| Vùng | Mục | Ghi chú |
|---|---|---|
| Danh sách chính (`PRIMARY_NAV`) | Nhóm **Học**: Tổng quan · Khóa học · **Hành trình** ▸ (Lộ trình nền tảng, Đồ án Nova) · **Ôn tập** ▸ (Flashcards, Sổ lỗi sai). Nhóm **Tiến bộ**: Phần thưởng · Thành tích · Tập trung | 7 mục, chia theo `NAV_GROUPS`. Rail: vạch ngăn giữa hai nhóm. Drawer: nhãn nhóm, nhóm ▸ là accordion |
| Công cụ (`RAIL_ACTIONS`) | Kho kiến thức · Lịch học & nhắc nhở · Phương pháp học · Quản trị (chỉ ADMIN) | Rail: dồn xuống đáy (`mt-auto`), trên chân sidebar |
| Chân sidebar | Cài đặt (`SETTINGS_NAV`, gồm cả `/import`) + avatar | Avatar dẫn tới `/rewards`, có huy hiệu streak: ngọn lửa + số ngày, nền peach khi hôm nay đã học, chỉ viền khi chưa |
| Di động (`MOBILE_NAV`) | Tổng quan · Khóa học · Hành trình · Ôn tập + nút Menu | Menu mở drawer: danh sách chính + nhóm "Công cụ" + hồ sơ |

Mục con lấy từ route thật:
- "Hành trình": hai lộ trình đang có, `/roadmap` và `/path`.
- "Ôn tập": `/review` và `/mistakes`.

## 2. Rê chuột và bàn phím

- **Tooltip:** rê chuột hoặc focus vào icon thì tên mục hiện ngay cạnh rail (`role="tooltip"`). Tooltip dùng `position: fixed` để không bị `overflow` của rail cắt. Rail không bung và nội dung trang không xê dịch.
- **Menu trang con (`[data-nav-flyout]`):** với Hành trình và Ôn tập, thay cho tooltip là một menu nhỏ có tiêu đề nhóm, các trang con, số đếm, và trang đang mở được tô nền.
  - Khi chuột rời icon, menu chờ 160ms để kịp đưa chuột sang. Menu giữ mở khi chuột hoặc focus ở trong nó.
  - Bấm icon nhóm thì đi tới trang con đầu tiên.
  - Bàn phím: focus icon nhóm thì menu hiện. **→** đưa focus vào mục đầu (mở lại menu nếu đã đóng). **↑/↓** chuyển mục. **Esc** hoặc **←** đóng menu và trả focus về icon. Icon nhóm mang `aria-keyshortcuts="ArrowRight"`.
  - Đổi trang thì menu tự đóng.
- Logo dẫn về Tổng quan. Ô tìm kiếm trên rail là icon dẫn tới `/search`; header vẫn có ô tìm kiếm đầy đủ.
- Avatar có tên đầy đủ cho trình đọc màn hình (`sr-only`: tên, cấp, XP, chuỗi ngày), đáp ứng WCAG 2.5.3 label-in-name.

## 3. Trạng thái active

- `activeHref(pathname, leaves(...))` chọn trang đích có tiền tố khớp dài nhất. Ví dụ `/quiz/mistakes` thuộc Sổ lỗi sai, `/lessons/*` thuộc Lộ trình nền tảng, `/search` thuộc Kho kiến thức.
- Mục chính active (`isTopActive`) khi nó là trang đích hoặc là nhóm chứa trang đích. Phần tử đó mang `data-nav-active`.
- `aria-current="page"` chỉ gắn cho link trỏ đúng trang hiện tại.
- Tính từ URL nên đúng khi Back/Forward, nhập URL trực tiếp hay tải lại trang.

## 4. Capsule

- Một phần tử dùng chung (`[data-nav-indicator]`), đặt dưới các mục. Vị trí đo từ `[data-nav-active]`, không hardcode tọa độ.
- Rail: capsule là hình tròn trắng trùng khung icon, kèm vạch nhấn 3px `[data-nav-accent]` ở mép trái rail.
- Trang Công cụ và Cài đặt không có capsule trong danh sách chính; nút của chúng tự đổi nền và mang `aria-current`.
- Chuyển động:
  - Chỉ `transform`, `--dur-sidebar` 340ms, `--ease-soft`.
  - Chỉ animate trong 400ms sau khi đổi mục chính. Các lần đo do ResizeObserver (khi observe, khi mở accordion, khi đổi cỡ) thì bám ngay, không trễ và không nhảy cóc.
  - Đổi qua lại giữa các mục con cùng nhóm thì capsule đứng yên.
  - `prefers-reduced-motion`: không có hiệu ứng.
- Trước khi đo xong (SSR, chưa có JS), mục active tự có nền trắng.

## 5. Drawer (di động / tablet)

- Accordion menu con: `grid-template-rows` 0fr ↔ 1fr (`--dur-layout`, `--ease-soft`), chevron xoay 180°.
- Khi đóng: `inert` cộng `visibility: hidden` (đổi ở cuối transition), nên mục ẩn không nhận focus hay click.
- Nút nhóm là `<button aria-expanded aria-controls>`, mở và đóng bằng Enter hoặc Space. Nhóm chứa trang hiện tại tự mở.
- Focus vào drawer khi mở; Esc để đóng; đóng khi đổi route; khóa cuộn nền.

## 6. Kích thước

- Desktop ≥ 1024px: rail nổi cách mép 12px, rộng 64px. Nội dung chính lùi `pl-[88px]`.
- Màn hình thấp: danh sách cuộn được, dùng thanh cuộn mảnh `.nav-scroll`.
- Dưới 1024px: drawer và thanh dưới có safe-area.

## 7. Header

Ô tìm kiếm · streak (viền peach khi hôm nay chưa học) · XP (từ sổ cái, dẫn tới `/rewards`) · sáng/tối · thông báo · avatar (menu tài khoản).

## 8. Kiểm thử

- `tests/unit/nav.test.ts`: active theo tiền tố dài nhất, chặn tiền tố giả, 7 mục đúng thứ tự và 2 nhóm, Cài đặt tách riêng, nhóm con, thanh dưới, quản trị tách riêng.
- `tests/e2e/ui-shell.spec.ts`:
  - Rail: 7 mục theo nhóm, không có nút mở rộng, Ctrl+B không đổi gì, rê vào chỉ hiện tên (rail không bung, nội dung không xê dịch).
  - Menu trang con bằng chuột (đưa chuột sang menu rồi bấm) và bàn phím (→, ↓, Esc, Enter).
  - Công cụ, Cài đặt ở chân, vạch nhấn, trang bài học dùng cùng rail.
  - Capsule (sai lệch ≤ 1px): click, click liên tục, Back/Forward, mục con, đổi cỡ, màn thấp, trang Công cụ, giảm chuyển động.
  - Drawer di động.
- `tests/e2e/visual.spec.ts`: không tràn ngang ở 10 viewport; rail ở mọi viewport ≥ 1024. Ảnh `*-1440.png`, `*-collapsed-1440.png`, `drawer-390.png`.
- `tests/e2e/a11y.spec.ts`: axe sáng và tối.
