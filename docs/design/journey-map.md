# NOVA Journey Map

Bản đồ hành trình học, dựng từ **tiến độ thật** (`LessonProgress`) của tài khoản đang đăng nhập. Có ở:

- `/roadmap` (“Hành trình của tôi”): đổi được khóa học trong lộ trình đang chọn.
- `/modules/[slug]` (chi tiết khóa học): bản xem trước của riêng khóa học đó.

## 1. Cấu trúc mã

| Tệp | Vai trò |
|---|---|
| `src/lib/journey-layout.ts` | **Tính bố cục thuần**: vị trí nút và đường nối SVG từ (số nút, bề rộng). Không có toạ độ hard-code. |
| `src/lib/journey.ts` | Suy trạng thái nút từ `LessonStatus`, dựng chuỗi nút và cột mốc, tìm vị trí hiện tại |
| `src/components/journey/journey-map.tsx` | `JourneyMap`: điều phối state (khóa học, chế độ xem, nút chọn, chương) |
| `journey-header.tsx` | `JourneyHeader`: chọn khóa học, tiến độ, “Về vị trí đang học”, chuyển Bản đồ / Danh sách |
| `chapter-selector.tsx` | `ChapterSelector`: chip chương (`role="tablist"`), cuộn tới chương |
| `journey-path.tsx` | `JourneyPath`: đo bề rộng (ResizeObserver), vẽ SVG trang trí và các nút |
| `journey-node.tsx` | `JourneyNode`: `<button>` thật, có vòng tiến độ, icon và nhãn |
| `node-progress-ring.tsx` | `NodeProgressRing` |
| `node-detail-panel.tsx` | `NodeDetailPanel`: panel phải trên desktop, bottom sheet trên di động |
| `journey-legend.tsx` | `JourneyLegend` |
| `journey-list-view.tsx` | `JourneyListView`: danh sách thay thế |
| `node-visual.ts` | Bảng kiểu và icon theo trạng thái |
| `to-journey.ts` | Rút gọn dữ liệu `getRoadmap` thành props serializable |

## 2. Trạng thái nút

| Trạng thái | Điều kiện (dữ liệu thật) | Hình thức (không chỉ dựa vào màu) |
|---|---|---|
| `MASTERED` | `MASTERED` do server ghi (điểm cao + xong checklist); không bao giờ suy từ thao tác trên bản đồ | nền mint đậm, **viền vàng**, **ngôi sao**, vòng đầy |
| `COMPLETED` | `PASSED` | nền mint, **dấu tick**, vòng đầy |
| `CURRENT` | bài “học tiếp” của `pickNextLesson`, hoặc `IN_PROGRESS` | nền lavender đậm, **nút play**, nhãn “Bạn đang ở đây”, vòng sáng nhịp (tắt khi giảm chuyển động) |
| `REVIEW_DUE` | `NEEDS_REVIEW` | nền peach, **mũi tên xoay vòng** |
| `AVAILABLE` | `NOT_STARTED` và đã xong mọi bài tiên quyết | nền trắng, viền lavender, **sách mở** |
| `LOCKED` | `NOT_STARTED` và còn bài tiên quyết chưa xong | nền xám nhạt, **viền nét đứt**, **ổ khóa**, nhãn mờ |
| `BOSS` | cột mốc cuối module, chưa xong hết | nền vàng, **vương miện**, lớn hơn |

Cột mốc chương (cờ) đứng sau bài cuối mỗi chương: `COMPLETED` khi mọi bài trong chương đã hoàn thành, ngược lại là `LOCKED`.

### Trung thực về “khóa”

- **Khóa là mềm.** Đây là hành vi sẵn có của Nova: bài chưa đủ điều kiện vẫn mở để xem trước. Panel ghi rõ “Bạn vẫn có thể xem trước, bài chỉ được tính hoàn thành khi đạt bài kiểm tra”, và nút hành động của bài khóa là “Xem trước bài” (dạng viền).
- Bấm vào nút trên bản đồ **không bao giờ** ghi tiến độ, mở khóa hay cộng điểm. Hoàn thành chỉ đến từ quiz (logic server sẵn có).
- “BOSS” chỉ là cột mốc tiến độ. **Không có trận đấu boss, XP hay phần thưởng nào** được tạo ra.

## 3. Thuật toán bố cục (`computeJourneyLayout`)

Đầu vào: `count`, `width`, cùng các tùy chọn `nodeSize` (64, hoặc 60 khi rộng dưới 640px), `minSpacing` (168), `maxColumns` (5; xem trước khóa học dùng 4) và `rowGap`.

1. **Lề ngang** `padX = nodeSize/2 + 0.75·bulge + 8`. Đường cong bezier bậc ba có điểm điều khiển lệch `b` thì phình tối đa `0.75·b`, nên cung nối hàng không bao giờ tràn khung.
2. **Số cột** `fitCols = clamp(floor((width − 2·padX)/minSpacing) + 1, 1, maxColumns)`.
3. **Chọn chế độ**: `fitCols ≥ 3` thì dùng **serpentine**, ngược lại dùng **zigzag**.
   - *Serpentine*: các hàng ngang đổi chiều luân phiên (trái→phải rồi phải→trái). Đoạn cùng hàng là đường thẳng. Đoạn chuyển hàng là cung bezier phình ra mép theo hướng đang đi.
   - *Zigzag*: mỗi hàng một nút, lệch theo mẫu `0, +a, 0, −a` quanh trục giữa, với `a = min(20% bề rộng, 96)`. Đoạn nối là bezier dọc.
4. **Bề rộng nhãn** `≤ min(168, bước cột − 16, 2·padX − 4)`, nên nhãn không chồng nhau và không vượt mép.
5. Mỗi đoạn `i → i+1` là một path riêng.
   - Nền đường dày 20px.
   - Đoạn đã đi vẽ **mint đặc, dày 10px**: nút đầu `COMPLETED` hoặc `MASTERED`, nút sau đã đi, `CURRENT` hoặc `REVIEW_DUE`.
   - Đoạn chưa đi vẽ **nét chấm**.
   - Khi mở bản đồ, đoạn đã đi được **vẽ dần** nối tiếp nhau: `pathLength=1` và `stroke-dashoffset` 1→0 trong 500ms, mỗi đoạn trễ 40ms, tối đa 12 đoạn. Nút xuất hiện lần lượt bằng `.rise`. Cả hai tắt khi người dùng bật giảm chuyển động. Xem `motion-system.md`.

SVG có `aria-hidden` và `pointer-events: none`, nên chỉ để trang trí. Các nút là `<button>` đặt tuyệt đối, theo **thứ tự DOM bằng thứ tự học**.

### Kiểm thử bố cục (fixture, không phải dữ liệu production)

`tests/unit/journey.test.ts` chạy **6 × 10 tổ hợp**: n ∈ {1, 3, 5, 10, 30, 100} × bề rộng ∈ {320, 360, 390, 600, 768, 900, 1024, 1280, 1440, 1600}. Mỗi tổ hợp kiểm:

- mọi nút nằm trong khung;
- hai nút bất kỳ cách nhau ít nhất một đường kính;
- nút cùng hàng cách nhau ít nhất bề rộng nhãn, khác hàng cách nhau ít nhất `nodeSize + 56`;
- nhãn nằm trọn trong khung;
- mọi toạ độ trong path nằm trong `[0, width]`, nên không gây cuộn ngang.

Ngoài ra còn kiểm: `MASTERED` chỉ đến từ status thật (và bài thành thạo không bị coi là "đang mở" khi tìm vị trí học), đổi chiều serpentine, `n = 0`, ánh xạ trạng thái, vòng tiến độ, cột mốc và BOSS, chương rỗng bị bỏ, và fixture 32 bài.

Fixture được sinh trong test (`fixtureLessons`), **không seed vào DB**.

## 4. Tương tác và khả năng truy cập

- **Bàn phím:** Tab đi qua các nút theo thứ tự học. ← ↑ / → ↓ chuyển sang nút trước/sau, Home/End về đầu/cuối, Enter/Space mở chi tiết. Nút đang chọn có `aria-pressed`.
- `aria-label` của mỗi nút gồm số bài, tên, trạng thái và % tiến độ.
- **“Về vị trí đang học”**: chuyển sang khóa học chứa bài hiện tại nếu cần, cuộn tới nút (cuộn tức thì nếu người dùng bật giảm chuyển động), focus và mở chi tiết.
- **Panel chi tiết** (từ 1024px): sticky bên phải, `aria-live="polite"`. Nội dung: mục tiêu thật của bài (`Lesson.objectives`), thời lượng, độ khó, % tiến độ, điểm cao nhất, bài tiên quyết (đã xong / chưa), nút học, và nút “Làm bài kiểm tra” (chỉ khi bài có quiz và không bị khóa).
- **Bottom sheet** (dưới 1024px): `role="dialog"`, Esc hoặc chạm nền để đóng, khóa cuộn nền, trả focus về nút.
- **Danh sách:** lựa chọn được ghi nhớ (localStorage `nova:journey-view`). Phù hợp cho trình đọc màn hình và người thích danh sách.

## 5. Dữ liệu

- `getRoadmap` được bổ sung `objectives` (parse từ `Lesson.objectives`) và `hasQuiz` (kiểm tra quan hệ `quiz`). Chỉ đọc thêm, **không đổi schema hay migration**.
- Bài “hiện tại” lấy từ `pickNextLesson` (logic sẵn có). Trên trang chi tiết khóa học, nếu bài gợi ý toàn cục không thuộc khóa này thì dùng bài kế tiếp của chính khóa.

## 6. Cập nhật V8

- Trạng thái `MASTERED` riêng; chú giải có đủ 7 trạng thái.
- Header:
  - thêm số bài thành thạo, khi có;
  - thanh tiến độ lấp đầy bằng `scaleX` mỗi lần đổi khóa;
  - nút Bản đồ/Danh sách có nền trắng trượt giữa hai lựa chọn, chỉ dùng `transform`.
- Trang Đồ án Nova (`/path`) trước đây ghi "XP" và "Cấp độ" cho **điểm tiến độ của lộ trình**. Số này cộng bài theo số phút, nên khác XP trong sổ cái (mỗi bài 30 XP). Nay đổi thành "**điểm đồ án**" / "**Danh hiệu đồ án**" và có dòng giải thích. Nhãn "+N XP" của lab và boss được giữ vì khớp đúng số sổ cái ghi.
