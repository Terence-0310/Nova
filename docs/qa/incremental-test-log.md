# Nhật ký kiểm thử theo batch — V6 Sky Blue Edition

Mỗi batch: INSPECT → BASELINE → DESIGN → IMPLEMENT → TEST → FIX → RETEST → CHECKPOINT.
Trạng thái: PASS / FAIL / BLOCKED / NOT TESTED. Chỉ ghi PASS khi test đã thực sự chạy.
"Checkpoint" ở đây là ghi nhận trong file này; chưa tạo commit vì chưa được cho phép.

---

## Batch 0 — Baseline và công cụ đo

- **Phạm vi:** kiểm tra dự án, đo hiệu năng trước nâng cấp.
- **File:** `scripts/perf-measure.mjs` (mới), `.gitignore` và `.dockerignore` (bỏ qua `.next-perf`), `docs/qa/baseline-report.md`, `docs/qa/perf/baseline.json`.
- **Ghi chú:** `next build` với `NEXT_DIST_DIR=.next-perf` tự thêm `.next-perf/types/**/*.ts` vào `tsconfig.json`. Thay đổi đó đã được khôi phục; cần khôi phục lại sau mỗi lần chạy script đo.
- **Trạng thái:** PASS (script chạy hết, có số liệu).

---

## Batch 1 — Hệ màu Sky Blue (token 3 tầng)

- **Phạm vi:** token màu, đổi tên theo vai trò, bỏ mã màu cứng.
- **Thay đổi chính:**
  - `globals.css`: token 3 tầng (primitive / semantic / danh mục khóa học), bản tối riêng, đổ bóng ánh navy, motion token, màu cú pháp code thành token `--code-*`, khối nội dung bài theo loại (ghi chú = xanh, cảnh báo = peach, ví dụ = mint).
  - `lavender` → `brand` (157 chỗ, cùng vai trò nhận diện).
  - `accent` tách theo vai trò: đang chọn / hiện tại → `brand`; phần thưởng / huy hiệu / streak → `reward` (vàng).
  - `pink` bỏ: số đếm menu → peach (nhắc ôn); huy hiệu → reward; màu danh mục thứ 4 → `ocean`.
  - Trạng thái bài: "Đang học" → xanh (trước là vàng), "Đã vững" → vàng.
  - Journey node: CURRENT nền sky + viền ocean đậm, AVAILABLE icon Play, BOSS vàng.
  - Biểu đồ, heatmap, khối code, icon app, manifest, theme-color, mẫu email: bỏ mã màu cứng / màu tím.
- **Tương phản:** tính bằng công thức WCAG cho mọi cặp chữ/nền; tất cả ≥ 4.5:1 cho chữ, ≥ 3:1 cho viền trạng thái khóa (`#74859A` = 3.77:1). Chi tiết: `docs/design/sky-blue-design-system.md`.
- **Test đã chạy:**
  - `tsc --noEmit`: không lỗi.
  - Vitest: 154/154 passed.
  - Playwright `a11y` + `ui-shell` + `visual`: 10/10 passed (5.3 phút).
  - axe: 0 vi phạm ở mọi mức (64 lượt quét, sáng + tối).
  - Tràn ngang / lỗi console: không có (8 viewport × 16 trang).
- **Kiểm tra bằng mắt:** dashboard 1440 và roadmap 1440. Không còn màu tím; CTA ocean; huy hiệu vàng; số cần ôn peach.
- **Trạng thái:** PASS.

---

## Batch 2 — Sidebar V6 và capsule trượt

- **Phạm vi:** cấu trúc menu, capsule "đang chọn" trượt, thanh cuộn, chân sidebar, kiểm thử zoom.
- **File:** `src/lib/nav.ts`, `src/components/layout/app-shell.tsx`, `src/app/globals.css` (`.nav-scroll`), `tests/unit/nav.test.ts`, `tests/e2e/ui-shell.spec.ts`, `tests/e2e/visual.spec.ts`, `tests/e2e/learning-flow.spec.ts`, `scripts/e2e-server.mjs`, `playwright.config.ts`, `docs/design/navigation-architecture.md` (từ V8 đổi tên thành `sidebar-implementation.md`).
- **Lỗi có sẵn đã phát hiện:**
  - Thanh cuộn menu bị ẩn hẳn (`no-scrollbar`), trong khi ở 1366×768 danh sách cao hơn màn hình → người dùng không biết còn mục bên dưới.
  - `MOBILE_NAV` lấy mục theo chỉ số mảng → sắp xếp lại menu sẽ trỏ sai mục mà không báo lỗi.
  - Test "bắt đầu lại" xóa dữ liệu học của **tài khoản demo dùng chung** trong khi các worker khác đang dùng → test khác thấy màn onboarding.
  - Lỗi console `SyntaxError: Invalid or unexpected token` không có URL/dòng, lặp lại ở các trang khác nhau, chỉ khi chạy song song trên dev server.
- **Thay đổi:**
  - Menu theo V6: Học tập (Tổng quan, Khóa học, Hành trình, Đồ án Nova) · Luyện tập (Ôn flashcards, Sổ lỗi sai, Kho kiến thức) · Cá nhân (Thành tích, Lịch học & nhắc nhở, Phương pháp học, Cài đặt) · chân sidebar: Phòng tập trung. Không thêm "Phần thưởng" và "Bản đồ kỹ năng" vì backend chưa có.
  - Capsule trượt: đo từ link có `aria-current`, ResizeObserver, chỉ animate `transform`, lần đặt đầu không hiệu ứng.
  - `MOBILE_NAV` tra theo `href`.
  - Test "bắt đầu lại" dùng tài khoản riêng đăng ký mới.
  - Thêm chế độ `E2E_PROD=1` (E2E trên `next build` + `next start`).
  - Bộ đo tràn ngang thêm 1152×720 và 960×600 (tương đương zoom 125% và 150% trên 1440×900).
- **Test đã chạy:**
  - `tsc`: không lỗi. Vitest: 156/156.
  - E2E trên dev server (lần 1): không chạy được — PostgreSQL local đã dừng (log không có lỗi dữ liệu). Khởi động lại bằng lệnh trong CLAUDE.md.
  - E2E trên dev server (lần 2): 24/26 — FAIL do hai lỗi có sẵn nêu trên.
  - E2E trên production build (`E2E_PROD=1`, 4 worker): **26/26 passed** (2.3 phút). Tràn ngang và lỗi console: không có ở 10 viewport × 16 trang. axe: 0 vi phạm (64 lượt quét).
  - Test capsule mới kiểm: click, click liên tục, Back/Forward, thu gọn khi đang trượt, màn 1280×600 (menu cuộn được), mục chân sidebar, giảm chuyển động. Tiêu chí: khung capsule trùng khung link đang chọn trong 1px.
- **Về lỗi SyntaxError:** không có URL/dòng (đặc trưng của `eval` trong dev webpack), chunk được biên dịch lại trong lúc các worker tải trang, và lỗi không xuất hiện trong lượt chạy song song đầy đủ trên production. Kết luận có bằng chứng ủng hộ (một lượt chạy), chưa phải chứng minh tuyệt đối. Từ batch này, cổng kiểm tra chạy trên production build.
- **Trạng thái:** PASS.

---

## Batch 3 — Dashboard: hero, danh mục khóa học

- **Phạm vi:** hero dashboard, màu thẻ khóa học trên dashboard và catalog, các ô kho kiến thức.
- **File:** `src/lib/course-category.ts` (mới), `src/app/(app)/hero-illustration.tsx` (mới), `src/app/(app)/page.tsx`, `src/components/learning/course-catalog.tsx`, `src/components/ui/button.tsx` (chỉ sửa chú thích còn ghi "tím than"), `tests/unit/course-category.test.ts` (mới), `tests/e2e/ui-shell.spec.ts`.
- **Lỗi có sẵn đã phát hiện:** màu thẻ khóa học xoay vòng theo chỉ số. Dashboard dùng vị trí trong danh sách, catalog dùng `order`, nên cùng một khóa có thể mang hai màu khác nhau ở hai trang, và màu không mang nghĩa.
- **Thay đổi:**
  - Ánh xạ slug → danh mục tường minh cho 20 module: Lập trình = sky, Cơ sở dữ liệu = mint, Web = peach, Kỹ năng chung = ocean nhạt.
    - Slug lạ rơi về "Kỹ năng chung", không đoán.
    - Tên danh mục hiện bằng chữ trên thẻ, để thông tin không chỉ nằm ở màu.
  - Hero chuyển sang grid hai cột. Minh họa vector tự vẽ ở cột riêng nên không thể chồng lên chữ; ẩn dưới 640px; chỉ dùng token màu nên tự đổi theo dark mode.
    - Bỏ hai vòng tròn trang trí đặt tuyệt đối.
    - CTA phụ dùng variant `outline` (nền trắng).
  - Ô kho kiến thức: mỗi ô có tông cố định, không phụ thuộc chỉ số.
  - Cột phải giữ nguyên. Chỉ có dữ liệu thật (nhiệm vụ, chuỗi ngày, ôn tập, bài sắp tới, huy hiệu); không thêm XP hay Stars vì backend không có.
- **Test mới:**
  - Unit: mọi module trong `prisma/content` đều được ánh xạ; không có slug thừa; đúng ba màu chính; slug lạ → `other`.
  - E2E:
    - Ở 1440, 1024 và 768, diện tích giao giữa khung minh họa và khung chữ bằng 0, và minh họa nằm trọn trong hero.
    - Ở 390, minh họa ẩn.
    - Màu nền thật của CTA chính là `rgb(35, 74, 118)`, của CTA phụ là trắng.
    - Mọi thẻ trên dashboard và catalog mang đúng nhãn danh mục theo slug.
- **Test đã chạy:**
  - `tsc`: không lỗi. Vitest: 160/160.
  - `ui-shell` (production build), lần 1: 8/9. Test catalog đếm thẻ trong lúc trang còn "Đang tải", vì `count()` không tự chờ. Sửa test để đợi thẻ đầu hiển thị trước khi đếm; khẳng định giữ nguyên. Lần 2: 9/9.
  - Toàn bộ E2E trên production build (`E2E_PROD=1`): **28/28 passed** (2.1 phút).
    - Gồm kiểm tra tự động: không tràn ngang và không lỗi console ở 10 viewport.
    - axe: không có vi phạm critical/serious (sáng + tối).
  - `tsconfig.json` không bị đổi.
- **Kiểm tra bằng mắt:** dashboard 1440 sáng, 1440 tối và 390 (`docs/design/screenshots/latest`, `after-dark`). Kết quả như mô tả ở trên.
- **Trạng thái:** PASS.

---

# Prompt V8

Prompt V8 thay thế V6 ở phần UI/UX. Chủ dự án đã gửi 4 ảnh tham khảo V8 (Dashboard, Journey, Journey thu gọn, bảng tham khảo chung) và **cho phép xây backend XP, Nova Stars, phần thưởng, ghi danh bằng migration, sao lưu trước**. Không có file HTML V8 và video; mọi so sánh hình thức dựa trên 4 ảnh này. Audit: `baseline-report.md` § "audit cho prompt V8".

## Batch 4 — Backend XP / Nova Stars / ghi danh

- **Phạm vi:** sổ cái phần thưởng, cấp độ, nhiệm vụ ngày, ghi danh khóa học, API. Không đổi giao diện trong batch này.
- **Sao lưu:** `npm run backup` → `data/backups/nova-20261216-203602.dump` (372 KB), chạy trước migration.
- **Migration `20261216133618_rewards_enrollment`:** chỉ `CREATE TABLE`, `CREATE INDEX`, khóa ngoại và một câu `INSERT … ON CONFLICT DO NOTHING` backfill ghi danh từ `LessonProgress`. Không sửa hay xóa cột hoặc bảng nào.
  - DB local sau migration: `LessonProgress` vẫn 8 dòng (không đổi), `Enrollment` 5 dòng.
- **File mới:** `src/lib/rewards.ts`, `src/features/rewards.ts`, `src/features/enrollment.ts`, `src/app/api/rewards/route.ts`, `src/app/api/enrollments/route.ts`, `scripts/rewards-backfill.ts`, `tests/unit/rewards.test.ts`, `tests/e2e/rewards.spec.ts`.
- **File sửa:**
  - `prisma/schema.prisma`: thêm `RewardEvent`, `Enrollment` và quan hệ.
  - `src/features/activity.ts`, `src/features/progress.ts`, `src/app/api/notes/route.ts`: gọi `syncRewards`.
  - `src/app/api/lessons/[id]/progress/route.ts`, `src/app/api/quiz/submit/route.ts`: tự ghi danh.
  - `src/features/achievements.ts`: sửa lỗi có sẵn, xem dưới.
  - `package.json`: thêm `rewards:backfill`.
  - `docs/ARCHITECTURE.md` § 5.6.
- **Thiết kế:** quy tắc và bảng giá trị ở `docs/ARCHITECTURE.md` § 5.6.
  - Chống cộng trùng bằng `unique(userId, sourceKey)` cùng `INSERT … ON CONFLICT DO NOTHING RETURNING`.
  - Không có thưởng cho đăng nhập hay tải trang.
- **Lỗi có sẵn được test mới phát hiện:** `evaluateAchievements` đọc rồi mới `create`. Hai request đồng thời cùng mở một huy hiệu → request thứ hai lỗi unique (`P2002`) → **HTTP 500** cho người dùng.
  - Sửa: `createMany … skipDuplicates`; chỉ request chèn được dòng mới mới gửi thông báo và ghi nhật ký.
  - `enroll` cũng chuyển từ `upsert` sang `createMany … skipDuplicates` để route biết chính xác 201/200 mà không có khoảng hở đọc-rồi-ghi.
- **Test đã chạy:**
  - `tsc`: không lỗi.
  - Vitest: 170/170. Gồm 10 test mới cho quy tắc thưởng: ngưỡng cấp, nhiệm vụ, khóa nguồn, mốc streak theo chuỗi, ngày tương lai không tính, tự giải thích ≥ 20 ký tự.
  - Backfill trên DB local chạy hai lần: lần 1 ghi 19 phần thưởng, lần 2 ghi 0 (idempotent).
    - Số liệu khớp dữ liệu thật của tài khoản: 5 bài đã qua (2 thành thạo), 10 huy hiệu, 1 mốc 7 ngày, 1 nhiệm vụ hôm nay.
  - E2E `rewards.spec.ts` (production build), tài khoản mới mỗi test:
    - Lần 1: FAIL. Một số request trong 5 request song song trả 500 do `P2002` ở huy hiệu (lỗi có sẵn ở trên).
    - Sau khi sửa: 3/3 PASS. Các trường hợp đã kiểm:
      - Đăng nhập và tải lại → 0 XP.
      - Tự giải thích "ok" → không tính.
      - 5 request song song → đúng một khóa nhiệm vụ được trả về, tổng +10 XP; gọi lại không cộng thêm.
      - 4 lần ghi danh song song → đúng một 201.
      - Rời khóa; slug sai → 404; chưa đăng nhập → 401.
  - Toàn bộ E2E trên production build: **31/31 passed** (2.9 phút). Gồm axe (không có vi phạm critical/serious), không tràn ngang, không lỗi console.
- **Hiệu năng:** `syncRewards` chạy ở mỗi `recordActivity`, kể cả heartbeat 30 giây của phiên học. Thêm khoảng 6 truy vấn nhỏ có index, cạnh khoảng 10 truy vấn huy hiệu đang có. Chưa đo dưới tải; cần theo dõi nếu số người học đồng thời lớn.
- **Hạn chế còn lại:**
  - Chưa có giao diện cho XP, Stars và ghi danh (batch sau).
  - Chưa có Reward Center, Streak Shield, Weekly Quest, Recovery Quest.
  - "XP" và "cấp" trong trang Đồ án Nova vẫn là điểm tiến độ lộ trình, tính lại từ mục đã tick. Cần đổi tên khi làm giao diện để không nhầm với XP của sổ cái.
  - Production chưa chạy migration và backfill (không deploy).
- **Trạng thái:** PASS.

---

## Batch 5 — Sidebar và header V8

- **Phạm vi:** sidebar mở rộng và thu gọn, capsule nối thanh dọc, menu con, thanh dọc tiện ích, hồ sơ, drawer di động, header, trang `/rewards` (đích của mục "Phần thưởng").
- **File mới:** `src/components/layout/sidebar.tsx`, `src/app/(app)/rewards/page.tsx`, `docs/design/sidebar-reference-analysis.md`.
- **File sửa:**
  - `src/lib/nav.ts`: viết lại theo V8.
  - `src/components/layout/app-shell.tsx`, `src/app/(app)/layout.tsx`: XP và cấp từ sổ cái; bỏ 2 truy vấn của thẻ "Tiến độ tổng" đã gỡ.
  - `src/components/ui/icon.tsx`: thêm 6 icon lucide.
  - `src/app/globals.css`: token sidebar, `--dur-sidebar`, `--ease-soft`, `.nav-notch`.
  - `scripts/e2e-server.mjs`, `scripts/perf-measure.mjs`: backfill phần thưởng sau seed demo, như quy trình thật.
  - `tests/unit/nav.test.ts`, `tests/e2e/ui-shell.spec.ts`, `tests/e2e/visual.spec.ts`.
  - `docs/design/navigation-architecture.md` → `sidebar-implementation.md` (viết lại).
- **Dependency mới:** không.
- **Thiết kế và khác biệt so với ảnh:** `sidebar-reference-analysis.md`. Không làm chữ dọc trang trí và nút giả. Mục con lấy từ route thật. Icon nét lucide.
- **Lỗi phát hiện và sửa trong batch:**
  1. Menu con đóng: link bên trong vẫn "visible" (chỉ bị cắt bởi khung cao 0). Thêm `visibility: hidden` đổi ở cuối transition, cùng `inert`.
  2. axe `label-content-name-mismatch` (serious, WCAG 2.5.3) trên mọi trang: link thương hiệu có `aria-label` khác chữ hiển thị. Khi mở rộng, tên lấy từ chữ hiển thị.
  3. Tên thương hiệu bị cắt ở 284px. Sửa thành 296px cộng logo 36px và chữ 14px; thêm test tự động phát hiện nhãn bị cắt.
  4. Thiết kế: thanh cuộn của nav sẽ chèn giữa capsule và thanh dọc. Ở chế độ nối liền, ẩn thanh cuộn và dùng dải mờ báo còn mục.
- **Test đã chạy (production build):**
  - `tsc`: không lỗi. Vitest: 172/172 (nav 21/21).
  - `ui-shell`:
    - Lần 1: 8/9 (lỗi 1).
    - Lần 2: 9/9.
    - Sau khi thêm test nhãn bị cắt và chụp drawer: các test liên quan pass.
  - `a11y`: lần 1 FAIL (lỗi 2, 30 lượt quét); sau khi sửa: PASS (không có critical/serious, sáng và tối).
  - `visual` (thêm test sidebar thu gọn qua cookie ở mọi viewport ≥ 1024): 12/12 cùng `ui-shell`. `_measurements.json`: `overflow: []`, `errors: []`.
  - Toàn bộ E2E: **32/32 passed** (3.0 phút). `tsconfig.json` không đổi.
- **Kiểm tra bằng mắt:** `roadmap-1440` sáng và tối, `roadmap-collapsed-1440`, `dashboard-1440`, `drawer-390`.
  - Khung nổi, thanh dọc, capsule nối có góc lõm, menu con, trạng thái thu gọn và header khớp ảnh V8.
  - Ảnh drawer lần đầu bị lệch vì chụp giữa hiệu ứng trượt. Test giờ chờ `getAnimations().finished` và khẳng định drawer nằm trong màn hình.
- **Hiệu năng:** capsule chỉ animate `transform`. Độ rộng sidebar animate `width` (ngoại lệ prompt cho phép), nội dung chính animate `padding`. Chưa đo lại FPS và CLS cho batch này; sẽ đo ở bước hiệu năng tổng.
- **Hạn chế:**
  - Không có HTML và video V8 nên chuyển động không đối chiếu được.
  - Dashboard chưa theo bố cục V8 (batch sau). Hero hiện xuống dòng nút "Chỉ có 5 phút?" vì nội dung hẹp hơn.
  - "XP/cấp" trong trang Đồ án Nova vẫn là điểm tiến độ lộ trình, chưa đổi tên.
- **Trạng thái:** PASS.

---

## Batch 6 — Dashboard V8 và hệ chuyển động

- **Phạm vi:** bố cục dashboard V8, lịch học tương tác, nhiệm vụ ngày lấy từ sổ cái, "Chặng tiếp theo", thẻ cấp/XP/Nova Stars, nhật ký tự giải thích, chuyển trang và các thành phần chuyển động.
- **File mới:**
  - `src/app/(app)/learning-calendar.tsx`, `template.tsx`, `method-art.tsx`;
  - `src/lib/calendar.ts`, `src/lib/notes.ts`;
  - `tests/unit/calendar.test.ts`, `docs/design/motion-system.md`.
- **File sửa:**
  - `src/app/(app)/page.tsx` (viết lại), `reflection-form.tsx`;
  - `src/features/stats.ts`: thêm `days` và `courses`, bỏ các truy vấn của khối đã gỡ;
  - `src/features/enrollment.ts`: `backfillEnrollments`;
  - `src/features/legacy-import.ts`: nhập tiến độ cũ thì ghi danh;
  - `scripts/rewards-backfill.ts`: thêm bước ghi danh;
  - `src/lib/rewards.ts`: `QUEST_XP`, `teachBackLength`;
  - `src/lib/course-category.ts`: `card` và `bar`;
  - `src/app/api/notes/*`: kiểm tra loại ghi chú, PATCH ghi phần thưởng;
  - `src/components/ui/button.tsx`: nhấn thì `scale(0.98)`;
  - `src/components/toast.tsx`: `data-toast`;
  - `src/app/(app)/loading.tsx`: `role="status"`;
  - `src/app/(app)/method/page.tsx`: neo `id` cho từng nguyên tắc;
  - `globals.css`: keyframe V8, khối reduced-motion đầy đủ.
- **Dependency mới:** không. **Migration:** không.
- **Lỗi phát hiện và sửa trong batch:**
  1. DB mới: backfill ghi danh của migration chạy **trước** seed demo, nên tiến độ seed không có ghi danh. Nhập tiến độ cũ cũng không ghi danh. Sửa bằng `backfillEnrollments` (chỉ chèn, idempotent; chạy 2 lần ở local: 0/0) và ghi danh trong luồng nhập.
  2. `loading.tsx` đặt `aria-label` trên `div` không có role (axe `aria-prohibited-attr`, serious). Trước đây không bị bắt vì axe được chạy "may mắn" sau khi skeleton đã biến mất.
  3. Test a11y/visual chờ cố định 400ms nên đo tương phản khi khối còn mờ, và từng chụp ảnh trúng skeleton (ảnh `dashboard-1440` ở lần chạy đầu). Thay bằng `settle()`: chờ `[data-loading]` biến mất, rồi chờ animation hữu hạn kết thúc thật. Quá 5 giây thì fail kèm danh sách hiệu ứng kẹt. Assertion giữ nguyên.
  4. Trong `visual.spec`, `/admin` (tài khoản thường) chuyển hướng muộn ở client trong lúc chờ. Bỏ qua trang khi đã rời trang, các trường hợp khác vẫn ném lỗi.
  5. Test mới làm vượt giới hạn đăng ký 5 tài khoản/giờ mỗi IP. Không nới giới hạn. Hai test độc lập dùng chung một tài khoản trong `describe.serial`.
  6. Lịch ghi "Đã học 0 phút" cho ngày chỉ ôn thẻ. Nay chỉ liệt kê số liệu khác 0.
- **Test đã chạy (production build):**
  - `tsc`: không lỗi. Vitest: 176/176.
  - Các spec dashboard (`rewards`, `ui-shell`, `learning-flow`): 29/29.
  - `a11y`: lần 1 FAIL (lỗi 3); lần 2 FAIL (lỗi 2 lộ ra); lần 3 PASS.
  - `visual`: 3/3.
  - Toàn bộ E2E lần 1: 32/34 (lỗi 4). Sau Batch 7: **34/34** (2.6 phút). `_measurements.json`: `overflow: []`, `errors: []`.
  - Sau sửa lỗi 6: `ui-shell` 10/10. `tsconfig.json` không đổi.
- **Test mới:**
  - Lịch: ô chọn lệch ≤ 1px sau click, phím mũi tên, đổi tháng và "Về hôm nay"; focus đi theo phím.
  - Tự giải thích qua giao diện: bộ đếm 8/20 khớp cách server đếm. Toast "+10 XP" lấy từ phản hồi PATCH. Nhiệm vụ 0/3 → 1/3; sổ cái có xp 10. Loại `HACK` trả 400.
- **Kiểm tra bằng mắt:** `dashboard-1440` sáng và tối, `dashboard-390`.
  - Sửa: hiển thị 4 khóa thay vì 3 trong lưới 2 cột (trước đó để trống một ô).
  - Sửa: trên di động, thứ tự thành hero → khóa học → nhiệm vụ/lịch → phần còn lại (trước đó nhiệm vụ nằm cuối trang).
- **Hạn chế:** chưa đo FPS và frame time. Không tuyên bố 60 FPS.
- **Trạng thái:** PASS.

---

## Batch 7 — Journey Map V8

- **Phạm vi:**
  - trạng thái `MASTERED` riêng, chỉ từ status server;
  - đường dày 20/10px, đoạn đã đi vẽ dần, nút xuất hiện lần lượt;
  - header có số bài thành thạo, thanh tiến độ lấp đầy, nút Bản đồ/Danh sách trượt;
  - fixture thêm n=3;
  - `/path` đổi "XP/cấp" thành "điểm đồ án / Danh hiệu đồ án".
- **File sửa:**
  - `src/lib/journey.ts`;
  - `src/components/journey/` (`node-visual.ts`, `journey-node.tsx`, `journey-path.tsx`, `journey-legend.tsx`, `journey-header.tsx`, `node-detail-panel.tsx`);
  - `src/app/(app)/path/path-view.tsx`, `globals.css`;
  - `tests/unit/journey.test.ts`, `docs/design/journey-map.md`.
- **Lỗi phát hiện và sửa:** `currentNodeIndex` coi mọi nút khác `COMPLETED` là "đang mở". Với trạng thái mới, bài thành thạo sẽ bị chọn làm vị trí học. Sửa bằng `isWalked`; có test hồi quy.
- **Test thay đổi assertion:** `MASTERED → "COMPLETED"` đổi thành `"MASTERED"`. Đây là yêu cầu V8 (trạng thái riêng), không phải nới kiểm tra. Có thêm test: các status khác không bao giờ ra `MASTERED`.
- **Test đã chạy:** vitest 187/187 (journey 68/68). Toàn bộ E2E production **34/34**.
- **Kiểm tra bằng mắt:** `roadmap-1440`: đường mint dày, chú giải 7 trạng thái, nút trượt.
- **Trạng thái:** PASS.

---

## Batch 8 — Danh mục khóa học và nút ghi danh

- **Phạm vi:** nút ghi danh trên từng thẻ khóa; bộ lọc "Đã ghi danh (n)" và lọc theo danh mục; nút "Xóa bộ lọc"; trang chi tiết có nút ghi danh và rời khóa (bấm xác nhận ngay tại chỗ).
- **File mới:** `src/components/learning/enroll-button.tsx`.
- **File sửa:** `src/components/learning/course-catalog.tsx`, `src/app/(app)/modules/page.tsx`, `src/app/(app)/modules/[slug]/page.tsx`, `tests/e2e/ui-shell.spec.ts`.
- **Dependency, API, migration mới:** không. Dùng `/api/enrollments` sẵn có.
- **Thiết kế:**
  - Thẻ khóa chia hai phần. Phần trên là link sang trang khóa học. Phần dưới là nút ghi danh. Không lồng nút trong link.
  - **Không cập nhật lạc quan:** "Đã ghi danh" chỉ hiện khi server trả về thành công. Nếu lỗi, trạng thái giữ nguyên và có toast báo lỗi.
  - Rời khóa phải xác nhận lần hai. Toast ghi rõ tiến độ, điểm và phần thưởng được giữ nguyên, đúng với cách server xử lý.
  - `aria-label` có tên khóa (20 nút không trùng tên). Khi đang gửi thì bỏ nhãn để không lệch với chữ hiển thị.
- **Lỗi phát hiện và sửa:**
  1. Ở 1440px, nhóm lọc trạng thái bị co và cắt mất chữ "Đã hoàn thành". Nay trạng thái và danh mục nằm trên hai hàng riêng. Có test `scrollWidth ≤ clientWidth`.
  2. Test mới lần 1 và 2 sai locator do lỗi của test, không phải lỗi app: lần 1 lọc thẻ theo nút đã biến mất; lần 2 `has:` kết hợp `.first()` khớp mọi thẻ.
- **Test đã chạy (production build):**
  - `tsc`: không lỗi. Vitest: 187/187.
  - `ui-shell` + `rewards`: 15/15. Toàn bộ E2E: **35/35** (2.9 phút).
  - Sau sửa lỗi 1: `ui-shell` + `visual` + `a11y` 16/16. `_measurements.json` sạch.
  - Test E2E mới đi theo luồng tài khoản demo, cuối test trả về trạng thái ban đầu: ghi danh (POST 201) → toast → lọc "Đã ghi danh" → khóa xuất hiện ở dashboard → trang chi tiết → Hủy (không gọi API) → rời khóa (DELETE) → ghi danh lại được.
- **Kiểm tra bằng mắt:** `modules-1440`, `module-detail-1440`.
- **Trạng thái:** PASS.

---

## Batch 9 — Trung tâm phần thưởng và Khiên chuỗi

- **Phạm vi:**
  - `/rewards` thành Trung tâm phần thưởng: thẻ cấp độ, thẻ Nova Stars (số dư · đã nhận · đã dùng), thẻ chuỗi + khiên.
  - Mục "Đổi Nova Stars" với Khiên chuỗi: 5 sao/khiên, giữ tối đa 2, mỗi khiên che 1 ngày lỡ.
  - Khiên chỉ bị dùng khi người học quay lại học, và chỉ khi đủ khiên cho mọi ngày lỡ.
  - Header có biểu tượng khiên. Lịch học trên dashboard đánh dấu ngày được che (đã che / sẽ che).
  - Quy tắc chi tiết: `docs/ARCHITECTURE.md` mục 5.7.
- **Migration (chỉ thêm):** `20261216155825_streak_shield` tạo bảng `StreakShieldUse` với `unique(userId, date)`.
  - Sao lưu trước: `data/backups/nova-20261216-225806.dump`.
  - Số bản ghi trước và sau `migrate deploy` không đổi: LessonProgress 8, RewardEvent 19.
- **File mới:**
  - `src/lib/streak-shield.ts`, `src/features/streak-shield.ts`;
  - `src/app/api/rewards/shield/route.ts`, `src/app/(app)/rewards/buy-shield-button.tsx`;
  - `tests/unit/streak-shield.test.ts`;
  - `scripts/e2e-sql.mjs`: dựng dữ liệu E2E trên `nova_e2e`, gồm ngày học quá khứ và số sao ban đầu, vì API không có đường tạo những thứ này.
- **File sửa:**
  - `prisma/schema.prisma`;
  - `src/lib/streak.ts` (tham số `protectedDays`), `src/lib/rewards.ts` (mốc streak nối qua ngày được che, khóa cũ không đổi);
  - `src/features/{activity,achievements,rewards,stats}.ts`;
  - `src/app/(app)/{layout,page,learning-calendar}.tsx`, `src/app/(app)/rewards/page.tsx`, `src/components/layout/app-shell.tsx`;
  - `scripts/pg-tools.mjs` (`e2eDatabaseUrl`), `scripts/e2e-server.mjs`;
  - `tests/e2e/{rewards,a11y,visual}.spec.ts`.
- **Chống gian lận và tranh chấp:**
  - Mua và dùng khiên chạy trong transaction có `pg_advisory_xact_lock` theo người dùng.
  - Mua có `requestId` để chống trừ sao hai lần.
  - Số dư sao luôn là tổng sổ cái. Không có bảng số dư riêng.
- **Lỗi phát hiện và sửa:**
  1. `crypto.randomUUID` chỉ có trên HTTPS hoặc localhost. Truy cập qua HTTP bằng IP LAN thì nút mua sẽ hỏng. Đổi sang `crypto.getRandomValues`.
  2. Mua khiên và dùng khiên cùng ghi nhật ký loại `SHIELD`, nên không phân biệt được. Do E2E phát hiện: đếm được 3 thay vì 1. Tách thành `SHIELD_BUY` và `SHIELD_USED`. Kỳ vọng của test giữ nguyên là "đúng 1 lần dùng" và có thêm kiểm tra "đúng 2 lần mua".
  3. Trên di động, tên phần thưởng trong lịch sử bị cắt, ví dụ "Huy hiệu "Trọn một …". Nay tên xuống dòng và thời gian nằm dưới tên.
- **Ổn định test (không đổi kỳ vọng):**
  - `visual.spec`: `/admin` (tài khoản thường) chuyển hướng muộn. `evaluate` hỏng khi điều hướng vừa bắt đầu, lúc URL chưa đổi. Nay test chờ URL đổi thật (tối đa 5 giây). Nếu vẫn ở trang cũ thì vẫn báo lỗi.
  - `ECONNRESET` trên POST qua `page.request` (2/4 lần chạy, ở hai endpoint khác nhau).
    - Trace cho thấy socket rảnh khoảng 6 giây, lâu hơn keep-alive 5 giây mặc định của Node.
    - Server E2E (production) nay chạy với `--keepAliveTimeout 65000`. Sau đó 2/2 lần chạy liên tiếp sạch.
    - `npm start` của production chưa đổi.
- **Test đã chạy (production build):**
  - `tsc`: không lỗi. Vitest: **204/204**, trong đó `streak-shield` 17.
  - E2E mới trong `rewards.spec`, dùng chung tài khoản mới. Số lần đăng ký vẫn là 5, đúng giới hạn 5/giờ.
    - Mua khiên: 0 sao → 409; `requestId` sai → 400; mua qua UI → số dư −5, toast, 1/2 khiên, lịch sử "−5 sao", biểu tượng khiên trên header.
    - 5 request song song khi đang giữ 1 khiên → đúng một 201 và bốn 409. Gửi lại cùng `requestId` → 200, không trừ thêm. Đủ 2 khiên → nút khóa kèm lý do, API trả 409.
    - Dùng khiên: hai ngày học (−4, −3), lỡ hai ngày (−2, −1). Chỉ xem trang thì chưa ghi gì và trang báo ngày sẽ được che. Học 60 giây → ghi đúng 2 ngày, chuỗi 3 ngày, còn 0/2 khiên. Học thêm không dùng thêm khiên.
    - Khách gọi API mua khiên → 401.
  - `/rewards` được thêm vào axe (sáng và tối, 390 và 1440) và vào bộ ảnh chụp.
  - Toàn bộ E2E: **37/37**, chạy hai lần liên tiếp. Axe: 0 vi phạm (bộ quy tắc WCAG 2.0/2.1 A/AA của axe, không phải audit đầy đủ). `_measurements.json`: không tràn ngang, không lỗi console.
- **Kiểm tra bằng mắt:** `rewards-1440`, `rewards-390`, `after-dark/rewards-390`.
- **Hạn chế:** ngày được tính theo giờ máy server, giống phần còn lại của hệ thống. Test dựng ngày quá khứ bằng SQL vì không có API ghi ngày trong quá khứ.
- **Triển khai:** `npx prisma migrate deploy`. Không cần backfill, vì khóa mốc streak cũ không đổi khi chưa có khiên.
- **Trạng thái:** PASS.
