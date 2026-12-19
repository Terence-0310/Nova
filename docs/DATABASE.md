# Database

- **Engine:** PostgreSQL 16+, truy cập qua Prisma 6. Kết nối qua biến `DATABASE_URL`.
- **Máy dev:** cụm riêng trong `data/pg` (cổng 5433, database `nova_academy`, user `nova`), tạo bằng `npm run db:local`.
- **Test E2E:** database `nova_e2e` trên cùng cụm, được tạo lại mỗi lần chạy.
- **Bản sao lưu:** `data/backups/*.dump` (pg_dump định dạng custom).
- **Schema:** `prisma/schema.prisma`. **Migration:** `prisma/migrations/` (bắt đầu từ `init_postgres`).
- Xem trực quan bằng `npm run db:studio`, hoặc DBeaver/pgAdmin với thông tin trong `DATABASE_URL`.

Các trường danh sách vẫn được lưu dưới dạng **chuỗi JSON** (kiểu `text`) như thời dùng SQLite, ví dụ `objectives`, `options` và `checklistState`. Code đọc chúng bằng `parseJson()` trong `src/lib/utils.ts`. Ngày dùng cho thống kê được lưu ở dạng chuỗi `YYYY-MM-DD` theo giờ Việt Nam cố định (`dayKey()` trong `src/lib/dates.ts`, không phụ thuộc biến `TZ` của máy chủ). Cách này giúp gom dữ liệu theo ngày và tính streak, không phụ thuộc múi giờ của `DateTime`.

## Sơ đồ quan hệ

```
Module 1─n Chapter 1─n Lesson ─┬─ 1─1 Quiz 1─n QuizQuestion
                               ├─ 1─n Flashcard
                               └─ n─n Lesson (LessonPrerequisite)

User 1─1 UserSettings
User 1─n AuthSession                       (phiên đăng nhập)
User 1─n Flashcard                         (thẻ tự tạo, qua ownerId)
User 1─n PathProgress                      (lab/boss của lộ trình đồ án Nova)
PathStage                                  (11 chặng V00–V10, seed từ legacy/lo-trinh-hoc-nova.html)
User 1─n LessonProgress n─1 Lesson
User 1─n QuizAttempt 1─n AttemptAnswer n─1 QuizQuestion
User 1─n FlashcardState n─1 Flashcard      (lịch SRS theo từng user)
User 1─n FlashcardReview n─1 Flashcard     (lịch sử từng lượt ôn)
User 1─n MistakeRecord n─1 QuizQuestion    (unique userId+questionId)
User 1─n Note / Resource / Bookmark        (có thể gắn với Lesson)
User 1─n StreakRecord / DailyGoal          (1 bản ghi / ngày)
User 1─n StudySession / ActivityLog
User n─n Achievement (UserAchievement)
User 1─n Reminder / Notification / SearchHistory
```

## Các bảng

### Nội dung khóa học (seed từ `prisma/content/*.ts`)
| Bảng | Vai trò | Trường đáng chú ý |
|---|---|---|
| `Module` | 19 module trong lộ trình: 11 module nền tảng + 7 module đồ án Nova + 1 module Database Nova chuyên sâu. `track = "ARCHIVED"`: module đã gỡ khỏi lộ trình nhưng giữ trong DB cũ để không mất tiến độ (hiện có `tu-duy-hoc-lai`) | `slug` (unique), `order`, `icon` (tên icon lucide), `level` |
| `Chapter` | Chương trong module | `slug`, `order` |
| `Lesson` | Bài học | `objectives`, `keyPoints`, `checklist` (JSON string[]); `why`, `what`, `how`, `visualExample`, `realExample`, `summary` (markdown); `estMinutes`, `difficulty`, `tags`; `kind` (CORE, PROJECT hoặc DEEP, dùng để đổi tên các bước học), `format` (`md`, hoặc `html` cho nội dung giữ nguyên từ trang HTML cũ), `source` (file tham khảo trong repo đồ án) |
| `LessonPrerequisite` | Bài tiên quyết (n–n tự tham chiếu) | khóa chính (`lessonId`, `prerequisiteId`) |
| `Quiz` | 1 quiz cho mỗi bài | `lessonId` unique |
| `QuizQuestion` | Câu hỏi | `key` (unique, ổn định để seed lại), `type`, `options` (JSON), `answer` (chỉ số đáp án, hoặc JSON string[] với điền khuyết), `explanation`, `code`, `topic` |
| `Flashcard` | Thẻ ghi nhớ | `key` (unique với thẻ seed, `null` với thẻ người dùng tạo), `userCreated`, `ownerId` (chủ thẻ tự tạo; người khác không thấy, không sửa được) |
| `PathStage` | Chặng của lộ trình đồ án Nova | `code` (V00…V10), `scope` (db hoặc all), `hook`, `data` (JSON: các bước học/lab, boss, câu vấn đáp) |
| `Achievement` | Định nghĩa huy hiệu, đồng bộ từ `src/lib/achievements-def.ts` | `code`, `category`, `threshold` |

### Người dùng và cài đặt
| Bảng | Vai trò |
|---|---|
| `User` | Tài khoản: `email` (unique, chữ thường), `passwordHash` (scrypt), `role` (USER hoặc ADMIN), `lastLoginAt`; hồ sơ học: `name`, `goal`, `level` (ZERO/BEGINNER/REFRESH), `focusAreas` (JSON slug module), `onboarded`; bảo mật: `emailVerifiedAt`, `googleSub` (unique, claim `sub` của Google), `totpSecret` (mã hóa AES-256-GCM), `totpEnabledAt`, `totpLastStep` (chống dùng lại mã) |
| `EmailVerificationToken` | Liên kết xác nhận email: `id` = SHA-256 của mã, hết hạn 24 giờ, `usedAt` |
| `MfaChallenge` | Bước 2 đăng nhập khi bật 2FA: `id` = SHA-256 của cookie `nova_mfa`, `attempts` (tối đa 5), hết hạn 10 phút |
| `MfaRecoveryCode` | Mã khôi phục 2FA: `id` = SHA-256 của mã, `usedAt` |
| `AuthSession` | Phiên đăng nhập: `id` = SHA-256 của token trong cookie (DB không giữ token gốc), `expiresAt` (30 ngày, gia hạn trượt), `lastSeenAt`, `userAgent`, `ip` |
| `UserSettings` | `theme`, `dailyGoalMinutes`, `dailyGoalCards`, `weeklyGoalLessons`, `weeklyGoalDays`, `remindersEnabled`, `browserNotifications`, `maxRemindersPerDay`, `pomodoroMinutes`, `breakMinutes`, `readingFontSize`, `passScore`; lộ trình Nova: `pathScope`, `pathDays`, `pathStart` |

### Tiến độ và hoạt động
| Bảng | Vai trò |
|---|---|
| `LessonProgress` | Một bản ghi cho mỗi cặp user–bài: `status`, `currentSection`/`maxSection` (0–8), `checklistState` (JSON boolean[]), `bestScore`, `lastScore`, `attempts`, `timeSpentSec`, `startedAt`, `completedAt`, `lastVisitedAt` |
| `StudySession` | Phiên học (LESSON/QUIZ/FLASHCARD/FOCUS) với `durationSec` thật |
| `StreakRecord` | **Nguồn sự thật cho streak, biểu đồ và mục tiêu.** Mỗi ngày một bản ghi: `minutes`, `secondsBuffer`, `lessonsCompleted`, `sectionsDone`, `cardsReviewed`, `quizzesTaken` |
| `DailyGoal` | Mục tiêu của từng ngày, chụp lại từ cài đặt tại thời điểm đó, kèm `completedAt` |
| `ActivityLog` | Dòng thời gian: "hôm nay đã học được gì", hoạt động gần đây |
| `UserAchievement` | Huy hiệu đã mở khóa và `unlockedAt` |
| `PathProgress` | Lab/boss của lộ trình Nova mà user đã làm: `itemKey` (ví dụ `V01-5`, `V01-boss`), `done`, `doneAt`, `data` (JSON: tiêu chí boss đã tick, ghi chú). Bài học trong lộ trình thì lấy trạng thái từ `LessonProgress` |

### Kiểm tra và ôn tập
| Bảng | Vai trò |
|---|---|
| `QuizAttempt` | Một lượt làm bài: `kind` (LESSON hoặc MISTAKE_REVIEW), `score` (0–100), `correctCount`, `total`, `durationSec` |
| `AttemptAnswer` | Câu trả lời từng câu: `given`, `isCorrect` |
| `MistakeRecord` | Sổ lỗi sai: `wrongAnswer`, `wrongCount`, `correctStreak`, `resolved`, `lastWrongAt`, `resolvedAt` |
| `FlashcardState` | Trạng thái SRS: `ease`, `intervalDays`, `repetitions`, `lapses`, `dueAt` (index theo `userId`, `dueAt`) |
| `FlashcardReview` | Lịch sử ôn: `rating`, `prevInterval`, `newInterval` |

### Kho kiến thức
| Bảng | Vai trò |
|---|---|
| `Note` | `type`: NOTE, SNIPPET, SUMMARY, REFLECTION hoặc CHEATSHEET. `content` là markdown hoặc code; `language` dùng cho snippet. Có `pinned` và có thể gắn `lessonId` |
| `Resource` | Link, video, tài liệu hoặc cheatsheet. Với `FILE`, app **chỉ lưu đường dẫn hay URL**, không upload file vào app |
| `Bookmark` | Đánh dấu bài học (unique theo user + bài) |
| `SearchHistory` | Các truy vấn tìm kiếm gần đây |

### Nhắc nhở và thông báo
| Bảng | Vai trò |
|---|---|
| `Reminder` | `type` (STUDY_TIME, FLASHCARD_DUE, RESUME_LESSON, STREAK_KEEPER), `time` "HH:MM", `days` "0,…,6" (0 là Chủ nhật), `enabled`, `lastFiredDate` |
| `Notification` | `type` (REMINDER, ACHIEVEMENT, SYSTEM, GOAL), `read`, `link`. `dedupeKey` unique, ví dụ `rem-2026-12-03-4` hoặc `goal-<userId>-2026-12-03`, để không trùng lặp (khóa luôn kèm id của user hoặc của lời nhắc) |

### Lịch & công việc
| Bảng | Vai trò |
|---|---|
| `PlannerProject` | Dự án cá nhân; `(id, userId)` unique để khóa ngoại kép bảo đảm công việc và dự án cùng chủ |
| `PlannerTask` | Công việc: `kind` (STUDY, WORK, PERSONAL), `studyType` + `lessonId` (liên kết học tập), `origin` (MANUAL, SMART), `scheduledStart`/`scheduledEnd`/`dueAt` kiểu timestamptz, `recurrence` + `seriesId`, `reminderMinutes`/`reminderSentAt`, `version` (khóa lạc quan). CHECK ở DB: đủ cặp giờ và kết thúc sau bắt đầu (≤ 7 ngày), chỉ STUDY được gắn bài, số phút hợp lệ |
| `PlannerChecklistItem` | Việc con, xóa dây chuyền theo công việc |

Nhật ký và thông báo của lịch dùng chung `ActivityLog` (`type = PLANNER_*`) và `Notification` (`dedupeKey = task-<id>-<start>`). Chi tiết: [PLANNER-INTEGRATION.md](PLANNER-INTEGRATION.md).

## Ràng buộc và xóa dây chuyền
- Mọi bảng của người dùng (kể cả `AuthSession`, thẻ tự tạo qua `ownerId`, `PathProgress`) đều `onDelete: Cascade` theo `User`. Xóa tài khoản là xóa sạch dữ liệu của người đó.
- Ghi chú, tài nguyên và phiên học dùng `SetNull` khi bài học bị xóa, nên dữ liệu người dùng không mất theo.
- Unique quan trọng:
  - `LessonProgress(userId, lessonId)`
  - `FlashcardState(userId, flashcardId)`
  - `MistakeRecord(userId, questionId)`
  - `StreakRecord(userId, date)`
  - `DailyGoal(userId, date)`
  - `UserAchievement(userId, achievementId)`
  - `Notification.dedupeKey`
  - `User.email`, `PathProgress(userId, itemKey)`

## Thay đổi schema
```bash
# sửa prisma/schema.prisma rồi:
npm run db:migrate -- --name ten_thay_doi   # tạo migration mới + áp dụng + generate client
```
Hãy chạy `npm run backup` trước khi migrate trên dữ liệu thật.
