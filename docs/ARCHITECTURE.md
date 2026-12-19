# Kiến trúc Nova Academy

## 1. Phân tích tâm lý người học: thiết kế xuất phát từ đâu

Người dùng mục tiêu là người tự học lập trình, thường ở một trong các trạng thái dưới đây. Mỗi trạng thái kéo theo một số quyết định thiết kế.

| Vấn đề tâm lý | Biểu hiện | Quyết định trong app |
|---|---|---|
| **Quá tải lựa chọn** | Mở app không biết học gì, rồi bỏ | Dashboard luôn có **một** nút chính "Tiếp tục bài đang học". `/resume` mở đúng bài và đúng bước. `pickNextLesson` chọn thay người học |
| **Sợ bắt đầu, tác vụ quá lớn** | "Hôm nay mệt, để mai" | Câu dẫn "Hôm nay chỉ cần 1 bước nhỏ". `/quick-win` dẫn vào một việc nhỏ: ôn 5 thẻ đến hạn, hoặc mở lại bài đang dở nếu không có thẻ. Bài học chia thành 9 bước, mỗi bước đều được lưu |
| **Mất mạch khi quay lại** | Quên đang ở đâu, học lại từ đầu | `LessonProgress.currentSection` lưu theo từng bước, và tải lại trang vẫn đúng chỗ |
| **Ảo tưởng đã hiểu** | Đọc xong tưởng biết nhưng không làm được | Quiz chấm thật, có 6 dạng câu, có giải thích. Bài chỉ được tính "Đã qua" khi điểm ≥ ngưỡng. Trạng thái "Đã vững" đòi điểm ≥ 90 và tick đủ checklist |
| **Đường cong quên lãng** | Một tuần sau quên sạch | Flashcard ôn theo SRS (SM-2 rút gọn). Mục "Thẻ hay quên" gom thẻ có lapses cao |
| **Né lỗi sai, xấu hổ khi sai** | Làm lại quiz cho đến khi "trông ổn" | **Sổ lỗi sai** tự ghi câu sai và có mini test riêng. Lời nhắn kết quả trung tính, không chê |
| **Động lực giảm dần** | Bỏ sau 1–2 tuần | Streak có trạng thái "sắp mất" nhưng không phạt ngay. Có huy hiệu tính từ dữ liệu thật, phần "hôm nay đã học được gì" và so sánh tuần này với tuần trước |
| **Nhắc nhở gây áp lực hoặc phiền** | Tắt hết thông báo | Chỉ nhắc khi **điều kiện thật** thỏa: chưa đạt mục tiêu, có thẻ đến hạn, có bài dở, hoặc streak sắp mất. Có ngân sách tối đa N lần mỗi ngày. Người dùng tự chỉnh giờ và ngày |
| **Mất tập trung** | Vừa học vừa lướt mạng | Chế độ Focus ẩn sidebar và có Pomodoro. Thời gian học chỉ được tính khi tab đang mở **và** người học có tương tác trong 2 phút gần nhất, nên số liệu không bị phóng đại |
| **Kiến thức rải rác** | Ghi chú ở nhiều nơi | Kho (Vault) gom ghi chú, snippet, tóm tắt, phản tư và tài nguyên. Tìm kiếm không cần gõ dấu |

**Nguyên tắc chung:** con số trong app không được nói dối. Phút học, streak, huy hiệu và tiến độ đều được **tính ra** từ bản ghi hoạt động thật, không có giá trị nào hardcode.

## 2. Tổng quan

```
Trình duyệt (React 19 client components)
   │  fetch JSON
   ▼
Next.js 15 App Router
   ├─ Server Components (src/app/(app)/**/page.tsx)
   │     đọc DB trực tiếp qua src/features/* để render
   ├─ Route Handlers (src/app/api/**/route.ts)
   │     ghi dữ liệu và kiểm tra đầu vào, trả về {ok, data | error}
   ▼
src/features/*   (service phía server: progress, activity, achievements, reminders, flashcards, stats, user)
   │  dùng logic thuần ở
   ▼
src/lib/*        (logic thuần, không đụng DB, có unit test: srs, streak, grading, progress-logic, reminder-logic, dates)
   ▼
Prisma Client → PostgreSQL (DATABASE_URL)
```

- **Nhiều người dùng, xác thực bằng phiên.**
  - `src/middleware.ts` (Edge) chặn đầu: không có cookie `nova_session` thì trang chuyển về `/login?next=…`, còn API trả 401. Request thay đổi dữ liệu có header `Origin` khác host sẽ bị trả 403 (chống CSRF, cùng với cookie `SameSite=Lax`).
  - `getUser()` (`src/features/user.ts`) mới thật sự kiểm tra phiên: băm SHA-256 token trong cookie, tìm `AuthSession`, kiểm tra hạn và gia hạn trượt 30 ngày. Không có phiên thì gọi `redirect("/login")`; trong API, wrapper `handle()` đổi thành 401.
  - Mọi truy vấn dữ liệu cá nhân đều lọc theo `userId` của phiên. Route có `[id]` kiểm tra quyền sở hữu, ví dụ `findFirst({ id, userId })` hoặc `ownerId` với flashcard tự tạo.
  - Mật khẩu: scrypt (N=2^17, r=8, p=1, salt 16 byte) trong `src/lib/auth/password.ts`. Đăng nhập sai bị giới hạn 8 lần / 15 phút theo IP + email; email không tồn tại vẫn tốn thời gian băm như thường để không dò được email.
  - **Phân quyền (RBAC)** – một nguồn sự thật duy nhất ở `src/lib/auth/permissions.ts` (logic thuần, có unit test):
    - Vai trò: `USER` (Học viên) và `ADMIN` (Quản trị viên). Cột `User.role` có CHECK ở DB chỉ nhận hai giá trị này; giá trị lạ trong code luôn bị coi là `USER` (fail closed).
    - Quyền: `admin.access`, `users.read`, `users.role`, `users.password`, `users.delete`, `knowledge.read`, `knowledge.review`. Học viên không có quyền nào trong số này; quản trị viên có tất cả. Code hỏi "có quyền X không" (`can()`), không hỏi "có phải ADMIN không".
    - Server: `requirePermission(p)` (`src/features/user.ts`). Trong trang, không đủ quyền → `/forbidden` (trang 403 giải thích vai trò hiện tại); trong API (`handle()`) → 403. `requireAdmin()` = `requirePermission("admin.access")`.
    - Thao tác lên tài khoản khác đi qua `decideUserAction()` trong transaction có khóa (`src/features/user-admin.ts`): không thao tác lên chính mình; tài khoản quản trị phải được thu quyền trước khi đặt lại mật khẩu hoặc xóa; luôn còn ít nhất một quản trị viên. Mỗi thao tác ghi `ActivityLog` type `ADMIN` của người thao tác và báo cho người bị tác động.
    - Vai trò đọc lại từ DB ở mỗi request nên cấp/thu quyền có hiệu lực ngay, không cần đăng xuất.
    - Đăng ký: chỉ tài khoản **đầu tiên** của bản cài trống thành quản trị viên (khóa advisory chống hai người cùng lúc). `ADMIN_EMAIL` **không** cấp quyền khi đăng ký (đăng ký không xác minh email); chỉ seed (cần cả `ADMIN_PASSWORD`) hoặc `npm run role -- <email> ADMIN` mới cấp từ phía máy chủ.
    - Dữ liệu học cá nhân không thuộc ma trận này: luôn lọc theo `userId` của phiên, quản trị viên cũng chỉ thấy số liệu tổng hợp.
    - Quyền quản trị chỉ dùng được khi đã bật 2FA (`adminNeedsMfa()`): `requirePermission()` chuyển tới `/settings/security?required=admin`, API trả 403.
  - **Một cửa tạo phiên**: mọi cách chứng minh danh tính bước 1 (mật khẩu, Google, liên kết đặt lại mật khẩu) đều gọi `beginLogin()` (`src/lib/auth/login-flow.ts`). Tài khoản bật 2FA chỉ nhận thử thách `MfaChallenge` 10 phút (cookie `nova_mfa`); `/api/auth/mfa` kiểm mã TOTP (`src/lib/auth/totp.ts`, RFC 6238) hoặc mã khôi phục rồi mới gọi `createSession()`. Mã TOTP chống dùng lại bằng `UPDATE … WHERE "totpLastStep" < bước` (an toàn khi hai request song song).
  - **Google** (`src/lib/auth/google.ts`, `/api/auth/google`, `/api/auth/google/callback`): OIDC authorization code + PKCE; `state`/`verifier`/`nonce` trong cookie `nova_oauth` mã hóa AES-256-GCM. E2E dùng máy chủ OIDC giả `scripts/e2e-google-mock.mjs`.
  - **Xác nhận email** (`src/server/email-verify.ts`): token 24 giờ chỉ lưu SHA-256; trang `/verify-email` nằm ngoài nhóm `(auth)` để người đang đăng nhập vẫn xác nhận được.
- `localStorage` chỉ giữ một tùy chọn phụ của thiết bị là bật/tắt chế độ Focus (`nova:focus`). Mọi dữ liệu học đều nằm trong PostgreSQL theo tài khoản, gồm cả theme và cỡ chữ.
- **Tách logic thuần ra `src/lib`** để test được mà không cần DB. Phần `src/features` chỉ đọc và ghi rồi gọi sang logic đó.
- Seed (`prisma/seed.ts`) dùng **chính** các service này (`recordActivity`, `schedule`, `isCorrect`, `recomputeLessonStatus`, `evaluateAchievements`). Vì vậy dữ liệu demo được tạo ra theo đúng con đường mà dữ liệu thật đi qua.

## 3. Thư mục

```
prisma/
  schema.prisma          mô hình dữ liệu (xem DATABASE.md)
  migrations/            migration SQL
  content/*.ts           NỘI DUNG khóa học (module → chapter → lesson, quiz, flashcard)
  content/nova.ts        chuyển 45 bài + 11 chặng từ content/legacy/nova.json sang định dạng của app
  content/legacy/        nova.json – trích từ legacy/*.html bằng scripts/extract-legacy.mjs
  seed.ts                nạp nội dung + lộ trình (idempotent), tài khoản quản trị, dữ liệu demo (--demo)
legacy/                  3 trang HTML gốc (chỉ để đối chiếu, app không đọc trực tiếp)
scripts/                 setup, db-local (PostgreSQL dev), backup/restore (pg_dump), extract-legacy, e2e-server
src/
  app/
    (app)/               các trang có app shell (dashboard, roadmap, lessons, quiz, review, ...)
    onboarding/          luồng 7 bước
    api/                 route handlers
  components/
    ui/                  button, card, badge, progress, input, icon...
    layout/              app-shell, notification-bell, reminder-engine
    learning/            lesson-player, quiz-runner, flip-card, notes-panel, use-study-timer
    charts.tsx           Recharts: phút/ngày, điểm theo lượt, heatmap
  features/              service phía server
  lib/                   logic thuần + tiện ích
tests/unit, tests/e2e
```

## 4. Logic tiến độ

### 4.1 Bài học có 9 bước
Thứ tự (`LESSON_SECTIONS` trong src/features/progress.ts): Mục tiêu và ý chính, WHY, WHAT, HOW, Ví dụ trực quan, Ví dụ thực tế, Tóm tắt kèm checklist hiểu bài, Flashcards, Kiểm tra.
Mỗi lần bấm "Hiểu rồi, tiếp tục" sẽ gọi `POST /api/lessons/:id/progress` với `{action:"section"}`. Lệnh này cập nhật `currentSection` và `maxSection`, đồng thời cộng `sectionsDone` vào ngày hôm nay. Mỗi bước chỉ được cộng lần đầu tiên.

### 4.2 Trạng thái bài (`deriveStatus`, src/lib/progress-logic.ts)
| Điều kiện (xét theo thứ tự) | Trạng thái |
|---|---|
| Chưa mở và chưa làm quiz | `NOT_STARTED` – Chưa học |
| Đã mở, chưa làm quiz | `IN_PROGRESS` – Đang học |
| Điểm lần gần nhất < `passScore` (mặc định 70) | `NEEDS_REVIEW` – Cần ôn |
| Có ≥ 3 lỗi sai chưa khắc phục | `NEEDS_REVIEW` |
| Điểm cao nhất ≥ 90 **và** tick đủ checklist | `MASTERED` – Đã vững |
| Còn lại | `PASSED` – Đã qua |

Trạng thái được tính lại (`recomputeLessonStatus`) sau mỗi lần nộp quiz, tick checklist hoặc khắc phục lỗi sai. Tiến độ module và toàn khóa bằng tỉ lệ bài ở trạng thái `PASSED` hoặc `MASTERED`.

### 4.3 Chọn bài tiếp theo (`pickNextLesson`)
1. Bài `IN_PROGRESS` được mở gần nhất.
2. Nếu không có: bài `NOT_STARTED` đầu tiên theo thứ tự lộ trình mà **mọi bài tiên quyết đã qua**.
3. Nếu không có: bài `NEEDS_REVIEW` đầu tiên.
4. Cuối cùng: bất kỳ bài `NOT_STARTED` nào.

Bài chưa đủ tiên quyết vẫn mở được (người học có quyền chọn), nhưng lộ trình sẽ hiển thị cảnh báo.

## 5. Thời gian học và streak

### 5.1 Đo thời gian thật (`useStudyTimer`)
- Đồng hồ chỉ chạy khi `document.visibilityState === "visible"` **và** người học có tương tác (chuột, phím, cuộn, chạm) trong 2 phút gần nhất. Riêng trong phiên Focus/Pomodoro, cửa sổ này là 30 phút vì người học có thể chỉ đọc hoặc viết ra giấy.
- Cứ 30 giây, client gửi heartbeat tới `POST /api/sessions/heartbeat`. Mỗi nhịp tối đa 120 giây; khi tab bị ẩn hoặc đóng thì gửi nốt phần còn lại bằng `sendBeacon`.
- Server gọi `recordActivity({seconds})`. Giây được dồn vào `secondsBuffer`, đủ 60 thì cộng thành 1 phút, nên không mất phần lẻ.

### 5.2 Ngày hoạt động
`StreakRecord` lưu một bản ghi cho mỗi ngày (`date = YYYY-MM-DD` theo giờ Việt Nam cố định, `dayKey()` trong `src/lib/dates.ts`). Một ngày được tính là **có học** nếu có ít nhất một trong các mục sau: `minutes > 0`, `sectionsDone > 0`, `cardsReviewed > 0`, `quizzesTaken > 0`.

### 5.3 Streak (`computeStreak`, src/lib/streak.ts)
- Nếu hôm nay đã học: đếm số ngày liên tiếp lùi từ hôm nay.
- Nếu hôm nay chưa học nhưng hôm qua có: streak **vẫn còn**, đếm từ hôm qua, và `atRisk = true`. Dashboard hiện "Học 1 bước để giữ chuỗi", và lời nhắc `STREAK_KEEPER` có thể bắn.
- Nếu cả hôm nay và hôm qua đều không học: streak = 0.
- `longest` là chuỗi dài nhất trong toàn bộ lịch sử.
- Tham số thứ ba `protectedDays` là những ngày được Khiên chuỗi che (xem 5.7). Ngày được che **nối** chuỗi nhưng **không được đếm** là ngày học, trong cả `current` lẫn `longest`. Một ngày vừa được che vừa có học thì vẫn tính là ngày học.
- `weeklyConsistency` là số ngày có học trong 7 ngày gần nhất. Cách tính này mềm hơn streak, nên lỡ một ngày không làm mất hết động lực.

### 5.4 Mục tiêu ngày
`DailyGoal` được tạo cho mỗi ngày từ `UserSettings.dailyGoalMinutes` và `dailyGoalCards`. Khi số phút đạt mục tiêu, app ghi `completedAt` và tạo một notification "Hoàn thành mục tiêu hôm nay". Notification này có `dedupeKey` nên chỉ xuất hiện 1 lần mỗi ngày.

### 5.5 Huy hiệu
`src/lib/achievements-def.ts` định nghĩa 17 huy hiệu. Mỗi huy hiệu gồm một *metric* và một *threshold*, ví dụ `streak ≥ 7` hoặc `cardsReviewed ≥ 50`. `evaluateAchievements` đếm metric từ DB (StreakRecord, LessonProgress, QuizAttempt, FlashcardReview, Note, Resource, MistakeRecord) mỗi khi có hoạt động. Huy hiệu nào vừa đạt ngưỡng sẽ được ghi vào `UserAchievement`, kèm notification và activity log. Trong code không có huy hiệu nào được "cấp sẵn".

### 5.6 XP, Nova Stars và ghi danh

**Sổ cái `RewardEvent`** (chỉ thêm). Mỗi phần thưởng có `sourceKey` duy nhất theo người dùng, có ràng buộc `unique(userId, sourceKey)`. `syncRewards` (src/features/rewards.ts) tính mọi phần thưởng đã đạt từ dữ liệu thật bằng `earnedRewards` (src/lib/rewards.ts), rồi ghi phần còn thiếu bằng `INSERT … ON CONFLICT DO NOTHING RETURNING`. Gọi lặp lại hoặc song song đều chỉ cộng một lần; `RETURNING` cho biết đúng request nào vừa ghi.

| Nguồn | `sourceKey` | XP | Sao |
|---|---|---|---|
| Qua bài (PASSED/MASTERED) | `lesson-pass:{lessonId}` | 30 | 0 |
| Thành thạo (MASTERED) | `lesson-master:{lessonId}` | 20 | 1 |
| Lab lộ trình Nova | `path:{key}` | số phút của lab | 0 |
| Boss lộ trình Nova | `path:{key}` | XP của boss | 3 |
| Huy hiệu | `ach:{code}` | 0 | 1 |
| Mốc streak 7/30/100 ngày | `streak:{n}:{ngày bắt đầu chuỗi}` | 0 | 2/5/10 |
| Nhiệm vụ: một phần bài học / ôn một thẻ / tự giải thích (≥ 20 ký tự) | `quest:{ngày}:{id}` | 30 / 5 / 10 | 0 |
| Xong cả 3 nhiệm vụ | `quest-all:{ngày}` | 0 | 1 |

Quy tắc:

- Không có thưởng cho đăng nhập hay tải trang: `GET /api/rewards` chỉ đọc.
- Ghi thưởng xảy ra ở `recordActivity`, ở `recomputeLessonStatus` (khi vừa qua bài hoặc vừa lên MASTERED) và khi lưu ghi chú tự giải thích.
- Phần thưởng đã ghi không bị thu hồi. Bỏ tick rồi tick lại không được cộng lần hai.
- Ngày tính theo giờ Việt Nam cố định ở server (`src/lib/dates.ts`), nên đổi múi giờ ở máy người dùng không lấy thêm được ngày thưởng.
- Cấp độ: cần 50·L·(L−1) XP để đạt cấp L.
- XP ghi nhận hoạt động; thành thạo chỉ dựa trên trạng thái MASTERED (có bằng chứng).
- Dữ liệu có từ trước khi có sổ cái: chạy `npm run rewards:backfill` một lần sau migration `rewards_enrollment`. Chạy lại an toàn.

**Ghi danh `Enrollment`**: `unique(userId, moduleId)`.

- Mở bài đầu tiên của một module thì tự ghi danh module đó. Ghi danh không bao giờ chặn việc học.
- Rời khóa chỉ xóa bản ghi ghi danh, giữ nguyên tiến độ và phần thưởng.
- Migration backfill ghi danh từ `LessonProgress` sẵn có.
- API: `POST /api/enrollments {module}` trả 201 nếu tạo mới, 200 nếu đã có. `DELETE /api/enrollments?module=`.

### 5.7 Khiên chuỗi (Streak Shield)

Đây là thứ duy nhất hiện có để tiêu Nova Stars. Logic thuần ở `src/lib/streak-shield.ts` (có unit test), truy cập DB ở `src/features/streak-shield.ts`.

| Quy tắc | Giá trị |
|---|---|
| Giá | 5 Nova Stars (`SHIELD_PRICE_STARS`) |
| Giữ tối đa | 2 khiên (`SHIELD_MAX_OWNED`) |
| Mỗi khiên che | 1 ngày lỡ học |

**Mua** (`POST /api/rewards/shield {requestId}`):

- `requestId` do client sinh (8–64 ký tự `A-Za-z0-9-`). Sai định dạng trả 400.
- Chạy trong một transaction có khóa theo người dùng `pg_advisory_xact_lock(7201, userId)`. Trong khóa, server tính lại số dư sao và số khiên đang giữ rồi mới ghi. Vì vậy nhiều request song song không thể vượt giới hạn hay tiêu quá số dư.
- Mỗi lần mua ghi một dòng `RewardEvent` với `kind = SHIELD_PURCHASE`, `stars = −5`, `sourceKey = shield:{requestId}`. Số dư sao là tổng `stars` của sổ cái. Không có bảng số dư riêng.
- Gửi lại cùng `requestId` trả 200 và không trừ thêm. Thiếu sao hoặc đã giữ đủ 2 khiên trả 409 kèm lý do. Mua mới trả 201 và ghi nhật ký `SHIELD_BUY`.

**Dùng** (`applyShields`, gọi trong `recordActivity` khi hôm nay đã có học thật):

- Khiên **chỉ** bị dùng khi người học quay lại và học. Chỉ xem trang không dùng khiên.
- `planShieldCover` lấy các ngày lỡ nằm giữa ngày "còn sống" gần nhất (có học hoặc đã được che) và hôm nay.
- Chỉ dùng khiên khi giữ đủ khiên cho **tất cả** các ngày lỡ, và chuỗi phía trước có ít nhất một ngày học thật. Không đủ khiên thì chuỗi bắt đầu lại và người học vẫn giữ khiên.
- Ngày được che ghi vào bảng `StreakShieldUse` với `unique(userId, date)`. Việc ghi chạy trong cùng khóa với lúc mua, dùng `createMany skipDuplicates`, nên gọi lặp lại vẫn an toàn. Có ghi nhật ký `SHIELD_USED`.
- Số khiên đang giữ = số lần mua − số ngày đã che.

**Hiển thị** (`getStreakView`, chỉ đọc): streak hiển thị tính cả những ngày lỡ *sẽ* được che nếu người học học hôm nay (`pending`). Trang phần thưởng và lịch học nói rõ điều này, ví dụ "Học hôm nay để 2 khiên giữ chuỗi". Huy hiệu và mốc sao streak chỉ dựa trên ngày **đã ghi** trong `StreakShieldUse`. Khóa của mốc streak vẫn là ngày học thật đầu tiên của chuỗi, nên các khóa đã có từ trước không đổi.

**Triển khai:** chạy `npx prisma migrate deploy` để tạo bảng `StreakShieldUse` (migration `streak_shield`, chỉ thêm). Migration này không cần backfill.

## 6. Nhắc học và thông báo

- **ReminderEngine** (client) gọi `POST /api/reminders/check` khi app mở và sau đó cứ 60 giây một lần.
- `checkReminders` (server) dựng một `ReminderContext` (phút hôm nay, mục tiêu, số thẻ đến hạn, bài đang dở, streak) rồi gọi `decideReminders`:
  1. Bỏ qua nếu người dùng tắt nhắc nhở.
  2. `isDue`: lời nhắc đang bật, hôm nay thuộc các ngày đã chọn, đã qua giờ hẹn, và hôm nay chưa xử lý (`lastFiredDate ≠ hôm nay`).
  3. `conditionMet` tùy loại:
     - `STUDY_TIME`: số phút hôm nay < mục tiêu
     - `FLASHCARD_DUE`: có thẻ đến hạn
     - `RESUME_LESSON`: có bài đang dở
     - `STREAK_KEEPER`: hôm nay chưa học và streak > 0
  4. Nếu điều kiện thỏa và còn **ngân sách** (`maxRemindersPerDay` trừ số lời nhắc đã bắn hôm nay), app tạo `Notification` (`dedupeKey = rem-<ngày>-<id>`) và đánh dấu đã xử lý.
  5. Nếu điều kiện không thỏa (ví dụ đã đủ phút), lời nhắc chỉ được đánh dấu đã xử lý cho hôm nay, không làm phiền.
- Client hiện toast. Nếu người dùng đã bật trong Cài đặt và trình duyệt cấp quyền, client gọi thêm `new Notification(...)` của hệ điều hành.
- **Giới hạn:** nhắc nhở chỉ chạy khi app đang mở trong một tab, vì không có service worker hay tiến trình nền. Lời nhắc bị trễ sẽ bắn ngay khi mở app nếu hôm nay vẫn còn cần.

- **Nhắc theo giờ đã xếp trong Lịch & công việc**: cùng lần gọi đó, `fireTaskReminders` tạo thông báo cho việc có `reminderMinutes` khi đã tới mốc nhắc (bỏ nếu đã quá giờ bắt đầu 5 phút). Loại này không tính vào ngân sách nhắc học mỗi ngày, vì người dùng tự hẹn giờ. Xem [PLANNER-INTEGRATION.md](PLANNER-INTEGRATION.md).

Mặc định có 4 lời nhắc: 12:30 bài dở, 19:00 ôn thẻ, 20:00 giờ học và 21:30 giữ streak. Ngân sách mặc định là 3 lần mỗi ngày.

## 7. Flashcard (SRS)

`schedule(state, grade)` trong `src/lib/srs.ts` là SM-2 rút gọn:

| Nút | Tác dụng |
|---|---|
| Again | Thẻ đến hạn lại sau 10 phút, `ease −0.2`, `repetitions = 0`, `lapses +1` |
| Hard | Khoảng cách × 1.2 (tối thiểu 1 ngày), `ease −0.15` |
| Good | 1 ngày, rồi 3 ngày, sau đó khoảng cách × ease |
| Easy | 3 ngày, rồi 6 ngày, sau đó khoảng cách × ease × 1.3, `ease +0.15` |

Ease luôn nằm trong khoảng 1.3–3.0, khoảng cách tối đa 365 ngày. Với lịch tính theo ngày, thẻ đến hạn từ 4 giờ sáng hôm đó. Thẻ của một bài được đưa vào hàng ôn (`enrollLessonCards`) khi người học tới bước Flashcards của bài hoặc nộp quiz của bài đó. Có thể tự thêm thẻ và chỉ sửa hoặc xóa được thẻ do mình tạo.

## 8. Quiz và Sổ lỗi sai

- Có 6 dạng câu:
  - `MCQ` – trắc nghiệm
  - `TRUE_FALSE` – đúng/sai
  - `FILL_BLANK` – điền khuyết
  - `PREDICT_OUTPUT` – dự đoán output
  - `CODE_READING` – đọc code
  - `SCENARIO` – tình huống thực tế
- Hàm `isCorrect` trong `src/lib/grading.ts` chấm như sau:
  - **Câu chọn đáp án:** so khớp chỉ số đáp án.
  - **Điền khuyết:** chấp nhận mọi đáp án trong danh sách `answer` (JSON). Không phân biệt hoa thường, bỏ khoảng trắng thừa, bỏ dấu nháy và bỏ dấu `;` ở cuối.
- Việc chấm điểm diễn ra ở **server** (`POST /api/quiz/submit`). Client chỉ gửi câu trả lời, nên không thể gửi điểm giả. Server lưu `QuizAttempt` và `AttemptAnswer`, rồi cập nhật `bestScore`, `lastScore` và `attempts`.
- **Câu sai** được upsert vào `MistakeRecord`: `wrongCount +1`, đồng thời đặt lại `resolved = false` và `correctStreak = 0`.
- **Câu đã sai trước đó:** nếu lần sau trả lời đúng (trong quiz thường hoặc mini test `/quiz/mistakes`), câu được đánh dấu `resolved`. Trong `/mistakes`, người học cũng có thể tự bấm "Đã hiểu" hoặc "Mở lại".

## 9. Sao lưu

- `pg_dump --format=custom` tạo bản sao nhất quán (snapshot trong một transaction) ngay cả khi app đang chạy. Khôi phục bằng `pg_restore --clean --single-transaction`. Cách dùng xem SETUP.md.

## 10. Kiểm thử
- Unit (Vitest, 37 test): srs, streak, grading, progress-logic, reminder-logic, và tính toàn vẹn của nội dung. Phần nội dung kiểm tra:
  - slug không trùng
  - bài tiên quyết tồn tại
  - mỗi bài có đủ phần, ít nhất 3 thẻ và 5 câu hỏi
  - đáp án nằm trong phạm vi
- Unit test thêm cho nội dung đồ án Nova (`tests/unit/nova-content.test.ts`): đủ 30 + 15 bài, quiz hợp lệ, 11 chặng trỏ tới bài có thật.
- E2E (Playwright, 11 test) chạy trên database riêng `nova_e2e`, cổng 3100, đăng nhập bằng tài khoản demo. Ngoài 6 luồng dưới đây còn kiểm tra: chặn khi chưa đăng nhập, đăng nhập sai/đúng, đăng ký tài khoản mới và cô lập dữ liệu (không đọc, sửa, xóa được ghi chú của người khác), boss lộ trình cần đủ tiêu chí, bài Database Nova hiển thị HTML gốc. Các luồng cũ:
  1. Mở dashboard.
  2. Resume đúng bài, sau đó kiểm tra bước học vẫn được giữ khi tải lại trang.
  3. Làm quiz; câu sai phải xuất hiện trong sổ lỗi sai.
  4. Ôn thẻ với nút Good.
  5. Lưu ghi chú, sau đó tìm lại bằng từ khóa không dấu.
  6. Reset dữ liệu, đi qua onboarding, rồi vào dashboard.
