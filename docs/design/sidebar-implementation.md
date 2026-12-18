# Sidebar V8 + Rail thông minh: triển khai

Mã nguồn: `src/lib/nav.ts` (cấu trúc, logic active, có unit test), `src/components/layout/sidebar.tsx` (giao diện), `src/components/layout/app-shell.tsx` (khung trang, header, drawer, thanh dưới di động). Phân tích ảnh tham khảo: `sidebar-reference-analysis.md`.

## 1. Cấu trúc

| Vùng | Mục | Ghi chú |
|---|---|---|
| Danh sách chính (`PRIMARY_NAV`) | Nhóm **Học**: Tổng quan · Khóa học · **Hành trình** ▸ (Lộ trình nền tảng, Đồ án Nova) · **Ôn tập** ▸ (Flashcards, Sổ lỗi sai). Nhóm **Tiến bộ**: Phần thưởng · Thành tích · Tập trung | 7 mục, chia theo `NAV_GROUPS`. Mở rộng: nhãn nhóm; thu gọn: vạch ngăn. Nhóm ▸ là accordion |
| Thanh dọc (`RAIL_ACTIONS`) | Kho kiến thức · Lịch học & nhắc nhở · Phương pháp học · Quản trị (chỉ ADMIN) | Chức năng thật còn lại, dạng nút icon có tooltip |
| Chân sidebar | Hồ sơ (avatar, tên, `Cấp N · X XP`) + nút Cài đặt (`SETTINGS_NAV`, gồm cả `/import`) | Hồ sơ dẫn tới `/rewards`, số liệu từ sổ cái `RewardEvent`. Thu gọn: avatar có huy hiệu streak (ngọn lửa + số ngày; nền peach khi hôm nay đã học, viền khi chưa) |
| Di động (`MOBILE_NAV`) | Tổng quan · Khóa học · Hành trình · Ôn tập + nút Menu | Menu mở drawer: danh sách chính + nhóm "Công cụ" |

Mục con lấy từ route thật:
- "Hành trình": hai lộ trình đang có, `/roadmap` và `/path`.
- "Ôn tập": `/review` và `/mistakes`.
- Khi Journey có trang theo từng khóa, có thể thay bằng danh sách khóa đã ghi danh.

## 2. Trạng thái active

- `activeHref(pathname, leaves(...))` chọn trang đích có tiền tố khớp dài nhất. Ví dụ `/quiz/mistakes` thuộc Sổ lỗi sai, `/lessons/*` thuộc Lộ trình nền tảng, `/search` thuộc Kho kiến thức.
- Mục chính active (`isTopActive`) khi nó là trang đích hoặc là nhóm chứa trang đích. Phần tử đó mang `data-nav-active`.
- `aria-current="page"` chỉ gắn cho link trỏ đúng trang hiện tại.
- Tính từ URL nên đúng khi Back/Forward, nhập URL trực tiếp hay tải lại trang.
- Nhóm chứa trang hiện tại tự mở.

## 3. Capsule nối thanh dọc

- Một phần tử dùng chung (`[data-nav-indicator]`), đặt dưới các mục. Vị trí đo từ `[data-nav-active]`, không hardcode tọa độ.
- Mở rộng: capsule kéo từ mép trái mục tới mép phải vùng nav, tức mép trái thanh dọc. Hai góc lõm `.nav-notch-top/bottom` (globals.css):
  - Mỗi góc là ô 16×16 bo một góc, tạo thành phần tư hình tròn trong suốt; `box-shadow` màu `--surface` tô phần còn lại.
  - Phần shadow tràn ra rơi vào thanh dọc hoặc capsule (cùng màu), hoặc bị `overflow` của nav cắt.
  - Kết quả đúng với nền gradient và dark mode mà không phải chồng nhiều khối màu.
- Thu gọn: capsule là hình tròn trùng khung icon, kèm vạch nhấn 3px `[data-nav-accent]` ở mép trái rail. Thanh dọc ẩn; nhóm "Công cụ" dồn xuống đáy (`mt-auto`), trên chân sidebar.
- Cài đặt nằm ở chân sidebar nên không có capsule; chỉ đổi nền và `aria-current`.
- Chuyển động:
  - Chỉ `transform`, `--dur-sidebar` 340ms, `--ease-soft`.
  - Chỉ animate trong 400ms sau khi đổi mục chính. Các lần đo do ResizeObserver (bắn ngay khi observe, khi mở menu con, khi thu gọn, khi đổi cỡ) thì bám ngay, không trễ và không nhảy cóc.
  - Đổi qua lại giữa các mục con cùng nhóm thì capsule đứng yên.
  - ResizeObserver được `disconnect` khi unmount.
- Trước khi đo xong (SSR, chưa có JS), mục active tự có nền trắng.

## 4. Menu con (accordion)

- `grid-template-rows` 0fr ↔ 1fr (`--dur-layout`, `--ease-soft`). Chevron xoay 180°.
- Khi đóng: `inert` cộng `visibility: hidden`. Visibility đổi ở cuối transition nên lúc đóng vẫn thấy co lại. Mục ẩn không nhận focus hay click và không bị công nghệ hỗ trợ đọc.
- Nút nhóm là `<button aria-expanded aria-controls>`, mở và đóng bằng Enter hoặc Space.

## 5. Cuộn và màn hình thấp

- Khi capsule nối thanh dọc, thanh cuộn của nav sẽ chèn vào giữa hai phần. Vì vậy ở chế độ này nav ẩn thanh cuộn (`no-scrollbar`) và hiện dải mờ `[data-nav-more]` ở đáy khi còn mục bên dưới.
- Drawer và trạng thái thu gọn vẫn dùng thanh cuộn mảnh `.nav-scroll`.

## 6. Kích thước

- Desktop ≥ 1024px: khung nổi cách mép 12px. Mở rộng 296px (tên thương hiệu đủ chỗ ở 14px), thu gọn 64px.
- Nội dung chính lùi `pl-[320px]` hoặc `pl-[88px]`, transition `--dur-sidebar`.
- Trạng thái thu gọn lưu bằng cookie `nova_sidebar`, nên server render đúng độ rộng ngay lần đầu.
- Dưới 1024px: drawer (focus vào drawer, Esc để đóng, đóng khi đổi route, khóa cuộn nền) và thanh dưới có safe-area.

## 7. Rail thông minh (thu gọn / mở)

- Bấm logo khi thu gọn, nút ghim/thu gọn ở header sidebar, hoặc **Ctrl+B** (⌘B) để đổi trạng thái. Phím tắt bị bỏ qua khi đang gõ trong input, textarea, select, contenteditable; dưới 1024px; và trong chế độ tập trung.
- Hover-peek: rê chuột trên rail thu gọn 280ms thì sidebar bung dạng lớp phủ (nội dung không bị đẩy); rời ra 250ms thì thu lại. Khi đang peek, tooltip bị tắt.
- Tooltip icon hiện cả trên thiết bị có hover khi rail thu gọn (trừ lúc peek).
- Tự thu gọn trên trang học tập trung (`isAutoCompactPath`: `/lessons`, `/quiz`). Ở đó Ctrl+B chỉ mở tạm cho trang hiện tại, không ghi cookie; đổi trang thì trở lại thu gọn.
- Khi bung từ thu gọn, nhãn hiện so le (`.nav-anim .nav-label`, 260ms, trễ 16ms mỗi mục). Tắt khi `prefers-reduced-motion`.

## 8. Header

Ô tìm kiếm · streak (viền peach khi hôm nay chưa học) · XP (từ sổ cái, dẫn tới `/rewards`) · sáng/tối · thông báo · avatar (menu tài khoản).

- Nút bật chế độ tập trung đã gỡ khỏi header (V8 không có). Chế độ này vẫn bật được trong trình phát bài học.
- Sidebar có ô "Tìm nhanh" như ảnh V8. Ô này dùng chung trang `/search` với ô ở header.

## 9. Kiểm thử

- `tests/unit/nav.test.ts`: active theo tiền tố dài nhất, chặn tiền tố giả, 7 mục đúng thứ tự và 2 nhóm, Cài đặt tách riêng, tự thu gọn theo route, nhóm con, thanh dưới, quản trị tách riêng.
- `tests/e2e/ui-shell.spec.ts`:
  - Cấu trúc, nhãn không bị cắt ở 1440 và 1024.
  - Menu con bằng chuột và bàn phím; mục đóng không nhận focus.
  - Tooltip thanh dọc, thu gọn được ghi nhớ.
  - Capsule nối thanh dọc (sai lệch ≤ 1px) với các tình huống: click, click liên tục, Back/Forward, mục con, thu gọn khi đang trượt, đổi cỡ khi đang trượt, màn 1280×600 (dải mờ), trang của thanh dọc, giảm chuyển động.
  - Rail thông minh: Cài đặt ở chân, Ctrl+B (có ghi cookie, bỏ qua khi gõ), vạch nhấn, tooltip rồi peek, logo mở rộng, tự thu gọn ở trang bài học.
  - Drawer di động.
- `tests/e2e/visual.spec.ts`: không tràn ngang ở 10 viewport. Sidebar thu gọn qua cookie ở mọi viewport ≥ 1024. Ảnh `*-1440.png`, `*-collapsed-1440.png`, `drawer-390.png`.
- `tests/e2e/a11y.spec.ts`: axe sáng và tối.
