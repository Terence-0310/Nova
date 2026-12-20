# Tính năng

Ký hiệu trạng thái: ✅ hoàn thành, dùng với dữ liệu thật · ⚠️ hoàn thành nhưng có giới hạn (ghi rõ bên dưới).

## Danh sách tính năng

| # | Tính năng | Trang | Trạng thái |
|---|---|---|---|
| 1 | **Onboarding 7 bước**: chào mừng, tên, mục tiêu, trình độ, phút mỗi ngày, chọn lộ trình (Nền tảng / Đồ án Nova / cả hai) và mảng ưu tiên, giờ nhắc, rồi đề xuất lộ trình cá nhân | `/onboarding` | ✅ |
| 2 | **Dashboard**: nút "Tiếp tục bài đang học", mục tiêu hôm nay, streak (cảnh báo khi sắp mất), số thẻ đến hạn, phút học 14 ngày, so sánh tuần này với tuần trước, lỗi sai cần ôn, hoạt động gần đây, phản tư cuối ngày, khối **Hôm nay** đọc từ Lịch & công việc (việc trong ngày theo giờ, gồm việc qua nửa đêm; việc quá hạn/sắp tới hạn/ưu tiên cao; thời gian rảnh còn lại trong khung giờ rảnh; phút học thật so với mục tiêu; đánh dấu xong ngay tại chỗ), lịch tháng chấm ngày có học thật và ngày có việc trên lịch. Gợi ý giờ học nằm ở Smart Planner (`/planner`). Kế hoạch 7 ngày tự sinh trước đây đã bỏ vì là nguồn lịch thứ hai không khớp với lịch thật | `/` | ✅ |
| 3 | **Lộ trình theo track**: 2 lộ trình (Nền tảng lập trình 13 module, Đồ án Nova 8 module); đổi lộ trình đang học ngay trên trang; bài gợi ý tiếp theo chọn trong lộ trình đang học; module, chương, bài; 5 trạng thái; % tiến độ; cảnh báo bài nên học trước | `/roadmap`, `/modules`, `/modules/[slug]` | ✅ |
| 4 | **Bài học 9 bước**: mục tiêu và ý chính, WHY, WHAT, HOW, ví dụ trực quan, ví dụ thực tế, tóm tắt và checklist, flashcards, kiểm tra. Lưu từng bước; ghi chú và bookmark ngay trong bài; đồng hồ học thật | `/lessons/[slug]` | ✅ |
| 5 | **Resume / Quick win**: mở đúng bài và đúng bước; hoặc ôn nhanh 5 thẻ | `/resume`, `/quick-win` | ✅ |
| 6 | **Quiz 6 dạng** (trắc nghiệm, đúng/sai, điền khuyết, dự đoán output, đọc code, tình huống). Chấm ở server, có giải thích từng câu, lịch sử, làm lại, điểm cao nhất và gần nhất | `/quiz/[slug]` | ✅ |
| 7 | **Sổ lỗi sai**: tự ghi câu sai kèm câu trả lời sai và đáp án đúng, đếm số lần sai, xem riêng lỗi đã khắc phục, mini test riêng, đánh dấu đã hiểu | `/mistakes`, `/quiz/mistakes` | ✅ |
| 8 | **Ôn tập 3 bước**: (1) Nhớ lại – flashcards SRS (Quên/Khó/Nhớ/Dễ), có ô tự gõ câu trả lời trước khi lật; (2) Làm bài – 10 câu trộn từ quiz các bài đã làm kiểm tra, ưu tiên bài “Cần ôn” và câu lâu chưa gặp, không đổi điểm bài (`REVIEW_PRACTICE`); (3) Sửa sai – mini test từ Sổ lỗi sai. Tự mở bước nên làm, hướng dẫn cách ôn cho từng bước | `/review?tab=cards\|practice\|mistakes` | ✅ |
| 9 | **Kho kiến thức**: ghi chú, snippet code, tóm tắt, phản tư, cheatsheet (markdown, có xem trước), tài nguyên (link, video, tài liệu, file), ghim, lọc | `/vault` | ⚠️ file chỉ lưu đường dẫn |
| 10 | **Tìm kiếm** bài học, ghi chú, flashcard, tài nguyên; **gõ không dấu vẫn tìm được**; có lịch sử tìm kiếm | `/search` | ✅ |
| 11 | **Tiến độ và thành tích**: heatmap 12 tuần, phút theo ngày (30 ngày), điểm theo lượt, độ vững của thẻ, 17 huy hiệu tính từ dữ liệu thật, streak dài nhất, thời gian theo loại hoạt động | `/analytics` | ✅ |
| 12 | **Nhắc học**: 4 loại lời nhắc, chỉnh giờ và ngày, chỉ nhắc khi cần, giới hạn số lần mỗi ngày; thông báo trong app và thông báo hệ điều hành (tùy chọn) | `/settings`, chuông, `/notifications` | ⚠️ chỉ khi app đang mở |
| 13 | **Focus mode và Pomodoro**: ẩn điều hướng, hẹn giờ học/nghỉ theo cài đặt, ghi phiên FOCUS vào DB | `/focus` | ✅ |
| 14 | **Cài đặt**: mục tiêu ngày/tuần, ngưỡng qua bài, Pomodoro, cỡ chữ, giao diện sáng/tối, nhắc nhở | `/settings` | ✅ |
| 15 | **Tài khoản**: đăng ký (gửi thư xác nhận email), đăng nhập bằng email hoặc **Google**, **xác thực hai lớp** (TOTP + mã khôi phục; bắt buộc với quản trị viên), đăng xuất, đổi mật khẩu (đăng xuất thiết bị khác), xuất toàn bộ dữ liệu JSON, xóa dữ liệu học, xóa tài khoản | `/login`, `/login/2fa`, `/register`, `/verify-email`, `/settings`, `/settings/security` | ✅ |
| 16 | **Responsive**: sidebar trên desktop, thanh điều hướng dưới trên mobile | mọi trang | ✅ |
| 17 | **Lộ trình đồ án Nova**: 11 chặng V00–V10 (gom từ 3 trang HTML cũ); bước học dẫn tới 45 bài Nova, lab có ghi chú kết quả, boss cần đạt ≥ 80% tiêu chí, câu vấn đáp ngẫu nhiên, XP và 5 cấp độ, lịch chia theo 7–90 ngày, phạm vi "Database" hoặc "Toàn bộ" | `/path` | ✅ |
| 18 | **Bài đồ án Nova**: 30 bài NA (markdown) và 15 bài Database L00–L14 (giữ HTML gốc). Các bước được đổi tên theo nhịp Đoán → Học → Thực hành → Kiểm tra → Dạy lại; bước trống được bỏ qua | `/modules`, `/lessons/nova-*` | ✅ |
| 19 | **Quản trị**: thống kê người dùng, tìm người dùng, xem tiến độ, cấp/thu quyền quản trị, **đặt lại mật khẩu** (mật khẩu tạm hiện một lần, thu hồi mọi phiên), xóa tài khoản | `/admin` | ✅ |
| 20 | **Nhập tiến độ cũ từ localStorage** của 3 trang HTML: nút "⬇ Xuất tiến độ" đã gắn vào các trang trong `legacy/` (hoặc lệnh Console), tải lên/dán JSON, xem trước, rồi gộp: điểm quiz (giữ điểm cao hơn), bài đã xong, ghi chú, câu sai → Sổ lỗi sai, lab/boss và tiêu chí boss, cài đặt lịch lộ trình. Chỉ thêm, không xóa; nhập lại nhiều lần không nhân đôi | `/import` | ✅ |
| 21 | **Phương pháp học**: vòng một buổi học chuẩn, 8 nguyên tắc (đoán trước, bước nhỏ, thực hành, tự kiểm tra, dạy lại, ôn ngắt quãng, sổ lỗi sai, đều đặn) kèm nơi chúng nằm trong app; **điểm thói quen cá nhân** tính từ dữ liệu 7–28 ngày và gợi ý cải thiện một thói quen yếu nhất | `/method` | ✅ |
| 23 | **Nhắc học ngoài app**: máy chủ xét lời nhắc mỗi phút; thông báo đẩy (Web Push, service worker, nhiều thiết bị, tự dọn thiết bị đã hủy), email nhắc học (SMTP/Gmail), gửi thử; quên mật khẩu qua email (liên kết 1 lần, 60 phút, thu hồi mọi phiên) | `/notifications`, `/forgot-password` | ✅ |
| 22 | **Trang giới thiệu công khai**: khách vào `/` được đưa tới đây; danh mục 2 lộ trình lấy từ DB, phương pháp, nút đăng ký. Có `robots.txt`, `sitemap.xml`, web manifest, header bảo mật (nosniff, chống nhúng iframe, HSTS khi bật HTTPS) | `/welcome` | ✅ |
| 24 | **Lịch & công việc**: dự án, công việc, việc con, lặp lại, nhắc nhở; xem Ngày/Tuần (timeline kéo thả), Tháng, Kanban, Danh sách, Thống kê; giờ chính xác tới phút (kể cả qua nửa đêm), chặn trùng giờ; việc học mở thẳng bài/flashcards/sổ lỗi sai; **Smart Planner** gợi ý giờ học (chỉ vào lịch khi bấm Thêm). Đánh dấu xong không cộng XP. Xem [PLANNER-INTEGRATION.md](PLANNER-INTEGRATION.md) | `/planner` | ✅ |

## Giới hạn hiện tại

1. **Nhắc nhở chạy phía máy chủ mỗi phút**, gửi qua thông báo trong app, thông báo đẩy (cần HTTPS; iPhone phải cài lên Màn hình chính) và email (cần SMTP). Máy chủ tắt thì không nhắc; lời nhắc trễ quá 3 tiếng bị bỏ qua thay vì gửi muộn.
2. **Quên mật khẩu qua email** chỉ có khi máy chủ cấu hình SMTP. Nếu chưa, quản trị viên đặt lại mật khẩu tạm trong `/admin`; quản trị viên quên mật khẩu thì làm theo SETUP.md.
3. **Sao lưu và khôi phục toàn hệ thống làm qua dòng lệnh** (`npm run backup`, `npm run restore`). Trong app, mỗi người chỉ xuất được dữ liệu của chính mình (JSON).
3b. **Giới hạn đăng nhập sai nằm trong bộ nhớ tiến trình.** Chạy nhiều instance thì cần chuyển sang Redis.
3c. **Nhập tiến độ cũ phải làm trên đúng trình duyệt đã dùng** với các trang HTML (localStorage gắn với trình duyệt và thư mục mở file). Trang cũ không lưu thời gian học từng ngày nên streak/biểu đồ phút không được dựng lại; chỉ có ngày hoàn thành nếu trang lộ trình đã ghi.
4. **Không có trình soạn code kiểu Monaco**. Snippet và ghi chú dùng textarea kèm xem trước markdown và tô màu cú pháp.
5. **Tài nguyên kiểu FILE chỉ lưu đường dẫn hoặc URL**, không upload file vào app.
6. **Dark mode là giao diện phụ**. Giao diện được thiết kế chính cho bảng màu sáng bắt buộc.
7. **Dữ liệu demo là dữ liệu mô phỏng** (người học "An", 16 ngày, 14 ngày có hoạt động). Nó được tạo qua đúng các hàm nghiệp vụ thật, nhưng không phải lịch sử của bạn. Chỉ có khi chạy `npm run setup:demo` (tài khoản `demo@nova.academy`). Không bật trên máy chủ thật.
8. **Nội dung**: 78 bài trong 21 module. Module "Lịch học thực chiến: SQL, Git, mất mạng" (`prisma/content/07-lich-hoc-mau.ts`): 3 bài mẫu đợt 1 của kế hoạch mở rộng (`docs/content-expansion-plan.md`), ví dụ chạy thật bằng `npx tsx scripts/verify-sample-lessons.mjs` (PostgreSQL, git, dart). Module "JavaScript thực hành – Tự làm lịch học" (`prisma/content/06-js-practice.ts`, 3 bài: đổi giờ ra phút, kiểm tra trùng giờ, tìm khoảng rảnh dài nhất; mỗi bài 5 câu quiz, 3 flashcard). Sáu bài có bước "Thử sức" (`prisma/content/try-it.ts`): phản hồi riêng cho từng lựa chọn, làm lại thoải mái, không tính XP hay điểm. Lộ trình nền tảng bắt đầu thẳng bằng bài "Chương trình là gì?" (đã gỡ module "Tư duy học lập trình lại từ đầu": người học đã biết mình mất gốc, không cần bài phân tích lý do; dữ liệu cũ của module được giữ nguyên, chỉ ẩn). Gồm 33 bài nền tảng (22 bài đầu: 4 flashcard, 5 câu quiz; 6 bài JavaScript thực hành và bài mẫu SQL · Git · Dart: 3 flashcard, 5 câu quiz; 5 bài SQL mới về DML, GROUP BY, transaction nâng cao, subquery/CTE và index: 5–8 flashcard, 7–11 câu quiz) và 45 bài đồ án Nova (5–15 câu quiz, flashcard sinh từ khái niệm hoặc câu hỏi).
9. Ngày và giờ luôn tính theo **giờ Việt Nam cố định** (`Asia/Ho_Chi_Minh`, UTC+7) cho mọi người dùng, ở cả máy chủ lẫn trình duyệt. Biến `TZ` của máy chủ và múi giờ của thiết bị không làm lệch "hôm nay", streak, lịch hay nhắc học (một module duy nhất: `src/lib/dates.ts`).

---

## Cách thêm bài học mới

Nội dung khóa học là **code TypeScript có kiểu** trong `prisma/content/`. Khi seed lại, tiến độ học **không bị mất**, vì app upsert theo `slug` và `key`.

### 1. Thêm bài vào một chương có sẵn
Mở file module tương ứng, ví dụ `prisma/content/02-js-ts.ts`, rồi thêm một object `LessonContent` vào `chapters[i].lessons`:

```ts
{
  slug: "async-await",                 // duy nhất toàn khóa, dùng làm URL /lessons/async-await
  title: "Async/Await",
  estMinutes: 12,
  difficulty: "MEDIUM",                // EASY | MEDIUM | HARD
  prerequisites: ["ham-function"],     // slug bài nên học trước (không bắt buộc)
  objectives: ["Hiểu Promise là gì", "Viết hàm async và dùng await"],
  keyPoints: ["await chỉ dùng trong hàm async", "Luôn bắt lỗi bằng try/catch"],
  why: `Vì sao cần học… (markdown)`,
  what: `Khái niệm… (markdown)`,
  how: `~~~js
async function layDuLieu() {
  const res = await fetch("/api/x");
  return res.json();
}
~~~`,                                   // dùng ~~~ cho khối code, \` cho code inline
  visualExample: `Hình dung / sơ đồ…`,
  realExample: `Tình huống thực tế…`,
  summary: `- Ý 1\n- Ý 2`,
  checklist: ["Tôi giải thích được await làm gì"],
  tags: ["javascript", "async"],
  flashcards: [
    ["await làm gì?", "Tạm dừng hàm async cho tới khi Promise xong"],
  ],
  quiz: [
    { type: "MCQ", prompt: "await dùng được ở đâu?", options: ["Mọi nơi", "Trong hàm async"], answer: 1, explanation: "…" },
    { type: "TRUE_FALSE", prompt: "fetch trả về Promise.", answer: 0, explanation: "…" },            // 0 = Đúng, 1 = Sai
    { type: "FILL_BLANK", prompt: "Từ khóa khai báo hàm bất đồng bộ: ___", answer: ["async"], explanation: "…" },
    { type: "PREDICT_OUTPUT", prompt: "Kết quả?", code: "console.log(1)", options: ["1", "undefined"], answer: 0, explanation: "…" },
  ],
},
```

Lưu ý:
- `answer` là **chỉ số** của đáp án đúng trong `options`, bắt đầu từ 0. Riêng `FILL_BLANK` thì `answer` là **mảng các đáp án chấp nhận**.
- `TRUE_FALSE` không cần `options`; app tự sinh `["Đúng","Sai"]`.
- Đừng đổi `slug` của bài đã có người học. Đổi `slug` sẽ tạo ra một bài mới, còn tiến độ vẫn nằm ở bài cũ.
- Thứ tự trong mảng chính là thứ tự trên lộ trình.

### 2. Thêm module mới
1. Tạo file mới, ví dụ `prisma/content/06-devops.ts`, và export một `ModuleContent` (`slug`, `title`, `description`, `icon` là tên icon lucide, `level`, `chapters`).
2. Import module đó và thêm vào mảng `MODULES` trong `prisma/content/index.ts`, đúng vị trí bạn muốn nó xuất hiện trên lộ trình.
3. Nếu dùng icon mới, thêm icon đó vào bảng map trong `src/components/ui/icon.tsx`. Icon không có trong map sẽ hiển thị thành `BookOpen`.

### 3. Nạp vào database
```bash
npm test                    # (khuyên dùng) test nội dung: slug trùng, tiên quyết sai, đáp án ngoài phạm vi...
npm run db:seed:content     # chỉ cập nhật nội dung, giữ nguyên tiến độ/ghi chú/lịch ôn
```
Câu hỏi hoặc thẻ bị xóa khỏi file nội dung cũng sẽ bị xóa khỏi DB, cùng với lịch sử gắn với chúng. App đang chạy sẽ thấy bài mới ngay khi tải lại trang.
