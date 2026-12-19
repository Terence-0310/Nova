# Lịch & công việc: tích hợp Cetee vào Nova

Tài liệu này dành cho người bảo trì Nova. Nó ghi lại những gì đã lấy từ Cetee (WebQuanLyCongViec), cách tính năng chạy trong Nova và những điểm cần biết khi sửa.

Kết quả là một hệ thống duy nhất. Lịch & công việc dùng chung backend Next.js, PostgreSQL, đăng nhập/phiên, `ActivityLog`, `Notification` và dữ liệu học tập của Nova. Không có backend, database hay hệ thống đăng nhập thứ hai, và không chạy mã của Cetee.

## 1. Phân loại tính năng Cetee

Cetee là ASP.NET Core MVC dùng EF Core, SQL Server và SignalR, viết cho làm việc nhóm. Nova là ứng dụng học cá nhân.

| Tính năng Cetee | Quyết định | Trong Nova |
|---|---|---|
| Công việc (Title, Description, Priority, Status, DueDate) | **GIỮ** | `PlannerTask` với `title`, `description`, `priority`, `status`, `dueAt` |
| Dự án (`Project`) | **GIỮ** (bỏ phần thành viên) | `PlannerProject`. Chỉ xóa được khi đã trống, nên không mất việc ngoài ý muốn |
| Kanban Todo/Doing/Done | **GIỮ** | Thẻ Kanban có kéo thả và một ô chọn trạng thái (dùng được bằng bàn phím và trên điện thoại) |
| Lịch tuần/tháng, Timeline | **CẢI TIẾN** | Ngày/Tuần (dạng timeline) và Tháng, cùng đọc một nguồn dữ liệu |
| `ScheduledStart` + `DurationMinutes`, kéo thả bước 5 phút (`SNAP=5`) | **VIẾT LẠI** | Lưu `scheduledStart`/`scheduledEnd` (timestamptz). Nhập tay chính xác tới phút. Kéo thả chỉ làm tròn độ dời, không làm tròn giờ |
| `ActivityLog` | **GỘP** | Ghi vào `ActivityLog` có sẵn của Nova với `type = PLANNER_*`. Trang Tổng quan lọc các dòng này ra |
| `Notification` | **GỘP** | Ghi vào `Notification` có sẵn của Nova, nên đi qua kênh đẩy và email hiện có |
| Workspace, WorkspaceMember, ProjectMember (vai trò công ty) | **BỎ** | Không phù hợp hướng học cá nhân, và sẽ tạo hệ phân quyền thứ hai |
| TaskAssignee (giao việc) | **BỎ** | Lịch là của một người |
| TaskComment | **BỎ** | Không có người cộng tác. Ghi chú riêng nằm ở `description` |
| Page (trang ghi chú) | **BỎ** | Nova đã có Ghi chú bài học (`Note`) |
| SignalR RealtimeHub | **BỎ** | Thay bằng khóa lạc quan (`version`) và tải lại khi quay lại tab |
| Đăng nhập, Identity của Cetee | **BỎ** | Dùng phiên, 2FA và Google của Nova |
| (Cetee không có) Việc con, lặp lại, nhắc nhở, thống kê, tìm kiếm | **MỚI** | Xem mục 3 |
| (Cetee không có) Liên kết học tập, Smart Planner | **MỚI** | Xem mục 4 và 5 |

## 2. Dữ liệu

Migration `prisma/migrations/20261219010000_personal_planner` chỉ thêm kiểu và bảng mới. Nó không đổi bảng học tập, tài khoản hay bảo mật nào. Trước khi viết lại migration này đã kiểm tra `_prisma_migrations` ở production và local (2026-12-18): nó chưa được áp dụng ở đâu.

- `PlannerProject`: `(id, userId)` là duy nhất, để khóa ngoại kép của công việc bảo đảm dự án cùng chủ.
- `PlannerTask`:
  - `kind`: STUDY, WORK hoặc PERSONAL.
  - `studyType`: LESSON, FLASHCARDS, MISTAKES hoặc FOCUS. `lessonId` trỏ tới `Lesson` (xóa bài thì set null).
  - `origin`: MANUAL hoặc SMART.
  - `scheduledStart`/`scheduledEnd`/`dueAt`/`completedAt` kiểu `timestamptz`.
  - `estimateMinutes`, `reminderMinutes`, `reminderSentAt`.
  - `recurrence` + `seriesId`.
  - `version` dùng cho khóa lạc quan.
- `PlannerChecklistItem`: việc con, xóa dây chuyền theo công việc.
- Ràng buộc CHECK ở DB (phòng khi tầng ứng dụng có lỗi):
  - Có đủ cả giờ bắt đầu và kết thúc, kết thúc sau bắt đầu, dài tối đa 7 ngày.
  - Chỉ việc STUDY được gắn bài học hoặc việc ôn.
  - Số phút nằm trong khoảng hợp lệ.
- Xóa tài khoản sẽ xóa dây chuyền mọi dữ liệu lịch. `/api/reset` (làm lại tiến độ học) giữ nguyên lịch. `/api/export` (phiên bản 4) xuất kèm dự án, công việc và việc con. Hồ sơ người dùng trong bản xuất chỉ gồm các trường được liệt kê, không có hash mật khẩu hay bí mật 2FA.

## 3. Quy tắc thời gian

Mã nguồn: `src/lib/planner.ts`, có unit test.

- **Lưu thời điểm tuyệt đối (UTC). Nhập và hiển thị theo `Asia/Ho_Chi_Minh` (UTC+7, không đổi giờ mùa hè).** Chuyển đổi không phụ thuộc múi giờ của máy chủ hay trình duyệt.
- Chuỗi API có dạng `YYYY-MM-DDTHH:mm` (giờ Việt Nam). Ngày không tồn tại (31/02) bị từ chối.
- **Không làm tròn khi nhập tay:** 07:17–08:43 được lưu đúng như vậy.
- **Qua nửa đêm:** form nhập "ngày + giờ bắt đầu + giờ kết thúc". Giờ kết thúc nhỏ hơn giờ bắt đầu nghĩa là kết thúc vào ngày hôm sau (23:47 → 00:13 dài 26 phút). Khối hiện ở cả hai ngày. Muốn khoảng dài hơn 24 giờ thì bật "Nhiều ngày".
- **Trùng giờ dùng khoảng nửa mở `[start, end)`:** việc 08:00–09:00 và 09:00–10:00 không trùng, chồng 1 phút thì trùng. Máy chủ từ chối việc trùng với mã 409. Giao diện tô viền đỏ nếu dữ liệu cũ có chỗ trùng.
- **Kéo thả và bàn phím:**
  - Kéo theo bước 5 phút. Giữ Alt để kéo từng phút.
  - Chỉ làm tròn *độ dời*, nên 07:17 kéo xuống 10 phút thành 07:27.
  - Tuần: kéo ngang để đổi ngày.
  - Kéo mép dưới để đổi độ dài (tối thiểu 1 phút).
  - Phím ↑/↓ dời 5 phút, Shift + ↑/↓ dời 1 phút, Alt + ↑/↓ đổi độ dài.
- **Lặp lại:**
  - Kiểu lặp: hằng ngày, Thứ 2–6 hoặc hằng tuần, tới một ngày kết thúc (tối đa 180 ngày, 100 lần).
  - Mọi lần lặp được tạo sẵn và kiểm tra trùng như việc thường.
  - Khi sửa, có thể chọn "Áp dụng cho các lần lặp sau": nội dung đổi theo, giờ dời cùng độ lệch. Trạng thái, hạn chót và việc con giữ riêng từng lần.

## 4. Liên kết học tập

- Một việc STUDY trỏ tới đúng một việc học:
  - Bài học → `/lessons/<slug>`.
  - Ôn flashcards → `/review`.
  - Sửa lỗi sai → `/mistakes`.
  - Phiên tập trung → `/focus?lesson=<slug>`.
  
  Từ lịch, Danh sách hoặc form sửa đều có nút "Mở bài học".
- Trang bài học có nút "Xếp lịch". Nút này mở `/planner?lesson=<id>` với sẵn bài và thời lượng.
- Thông báo nhắc mở `/planner?day=…&task=…`.
- **Đánh dấu xong một việc chỉ ghi `completedAt`.** Không tạo XP, Nova Stars, `StudySession` hay `LessonProgress`. Có test E2E kiểm tra XP, sao, số sự kiện thưởng và tiến độ bài không đổi. Tiến độ học vẫn chỉ đến từ việc học thật trong bài, quiz và flashcards.
- Thống kê "phút đã học" lấy từ `StreakRecord` (do việc học thật ghi), không lấy từ số việc đã đánh dấu xong.

## 4b. Một nguồn dữ liệu cho Tổng quan, Lịch, Kanban, Danh sách và Thống kê

Mọi nơi hiển thị công việc hay lịch đều đọc bảng `PlannerTask` và tính bằng cùng các hàm thuần trong `src/lib/planner.ts` và `src/lib/planner-today.ts`:

| Nơi | Đọc | Ghi |
|---|---|---|
| Tổng quan (`/`): khối **Hôm nay** và lịch tháng | `getPlannerOverview` (việc có giờ trong 6 tuần trước → 2 tháng tới, việc chưa xong có hạn chót hoặc ưu tiên cao) | `PATCH /api/planner/tasks/:id` kèm `version`, rồi tải lại dữ liệu trang |
| Lịch & công việc (`/planner`): Ngày/Tuần/Tháng/Kanban/Danh sách/Thống kê | `getPlanner` + `usePlanner` (một state cho mọi chế độ xem) | API planner, cập nhật lạc quan |
| Thành tích (`/analytics`): **Kế hoạch và thực tế · 7 ngày qua** | `getPlanReport` | — |

- **Thời gian rảnh** (`freeTime`): khung giờ rảnh người dùng chọn (mặc định 07:00–22:30, lưu trong trình duyệt ở khóa `nova_planner_window`, dùng chung cho Smart Planner và Tổng quan) trừ hợp các việc đã xếp giờ; hôm nay thì bỏ phần đã qua.
- **Cần chú ý** (`priorityTasks`): việc chưa xong, thứ tự quá hạn → hạn hôm nay → hạn trong 48 giờ → ưu tiên cao.
- **Dự kiến ≠ thực tế ≠ kết quả** (`planVsActual`): "dự kiến" là phút đã xếp lịch (tách riêng việc học), "thực tế" là phút học thật từ `StreakRecord`, "kết quả" là số việc xong trên số việc bắt đầu trong khoảng, số quá hạn và tỉ lệ xong đúng hạn. Việc qua nửa đêm được tính phút cho cả hai ngày nhưng chỉ đếm là một việc (ở ngày bắt đầu).
- Kế hoạch 7 ngày tự sinh trên Tổng quan (`src/lib/plan-logic.ts`, `src/features/plan.ts`) đã bị gỡ: nó là nguồn lịch thứ hai, không khớp với việc người dùng đã xếp.

### Giao diện

- **Form công việc**: phần trên chỉ có tên, loại, bài học (với việc học) và thời gian. Ưu tiên, trạng thái, dự án, hạn chót, thời lượng dự kiến, nhắc nhở, lặp lại, việc con và ghi chú nằm trong "Tùy chọn nâng cao" (thu gọn kèm tóm tắt; tự mở khi sửa việc đã có các giá trị đó). Bài chưa đủ điều kiện tiên quyết có nhãn "chưa đủ điều kiện" và lời khuyên. Máy không ở UTC+7 thì form ghi rõ giờ là giờ Việt Nam.
- **Lịch Ngày/Tuần**: khi mở, tự cuộn để việc đang diễn ra/kế tiếp nằm trong khung (việc còn xa hơn 4 giờ thì cuộn thẳng tới việc đó); ngày khác hôm nay cuộn tới việc sớm nhất. Nhấp đúp lên một việc không còn mở thêm form việc mới.
- **Kanban**: bảng trống có hướng dẫn và ô thêm nhanh; mỗi cột có mô tả, cột trống có chỗ thả; trong cột, việc quá hạn và ưu tiên cao lên trước; cột Xong mới nhất lên trước và thu gọn sau 20 việc; ô thêm nhanh ở cột "Cần làm" tạo việc chưa xếp giờ (theo dự án đang lọc).
- **Thống kê**: ba nhóm Dự kiến · Thực tế · Kết quả, biểu đồ học thật (cột đặc) so với lịch học (khung nét đứt) theo ngày, có tooltip và dạng bảng.

## 5. Smart Planner

`src/lib/smart-planner.ts` (hàm thuần, có test) và `GET /api/planner/suggestions?day&from&to`.

- **Đầu vào:**
  - Khung giờ rảnh người dùng chọn (mặc định 07:00–22:30, lưu trong trình duyệt).
  - Mọi việc đã xếp giờ, coi là khoảng bận.
  - Việc chưa xếp giờ có hạn chót, ưu tiên và thời lượng dự kiến.
  - Số flashcards đến hạn và số lỗi sai chưa sửa.
  - Bài cần ôn lại (NEEDS_REVIEW, tức kiến thức chưa vững), bài đang học dở và bài tiếp theo trên lộ trình đang theo. "Bài tiếp theo" chỉ gồm bài đã đủ điều kiện tiên quyết (`nextLessonCandidates`).
  - Mục tiêu phút/ngày, phút đã học hôm nay và việc học đã xếp.
- **Thứ tự ưu tiên:**
  1. Việc có hạn chót trong 2 ngày tới. Luôn được xếp.
  2. Flashcards đến hạn.
  3. Bài chưa vững.
  4. Lỗi sai.
  5. Bài đang học dở.
  6. Bài tiếp theo.
  
  Các mục 2–6 dừng khi đã đủ mục tiêu phút. Giữa hai gợi ý chừa 5 phút nghỉ. Không gợi ý vào giờ đã qua.
- **Gợi ý khác lịch đã xác nhận:**
  - Gợi ý không bao giờ được lưu.
  - Trên lịch, gợi ý là khối viền nét đứt có biểu tượng ✦ và không kéo được.
  - Chỉ khi bấm "Thêm", gợi ý mới thành công việc thật (`origin = SMART`), qua cùng API và cùng kiểm tra trùng giờ như khi tự tạo. Gợi ý cho một việc đã có thì chỉ cập nhật giờ của việc đó.

## 6. API

| Phương thức | Đường dẫn | Ghi chú |
|---|---|---|
| GET | `/api/planner/tasks` | Mọi công việc và dự án của người dùng (tối đa 5.000 việc) |
| POST | `/api/planner/tasks` | Tạo mới. Có `recurrence` + `recurrenceUntil` thì tạo chuỗi. Trả về `{ tasks }` |
| PATCH | `/api/planner/tasks/:id` | Sửa một phần, **bắt buộc có `version`**. `scope: "future"` áp cho các lần lặp sau. Nếu phiên bản cũ, trả 409 kèm `task` mới nhất |
| DELETE | `/api/planner/tasks/:id[?scope=future]` | Trả về các id đã xóa |
| POST/PATCH/DELETE | `/api/planner/projects[/:id]` | Không xóa được dự án còn công việc (409) |
| GET | `/api/planner/suggestions` | Chỉ đọc |
| GET | `/api/planner/activity` | 30 dòng nhật ký gần nhất |

## 7. Bảo mật và đồng thời

- **Đăng nhập:** mọi route đi qua middleware của Nova, nên chưa đăng nhập trả 401 và request ghi khác nguồn bị chặn CSRF (403).
- **Chống IDOR:** mọi truy vấn lọc theo `userId`. Việc hay dự án của người khác trả 404. Không gắn được dự án của người khác nhờ kiểm tra trong code cộng khóa ngoại kép.
- **Chống gán hàng loạt:** chỉ nhận các khóa trong `INPUT_KEYS`. `userId`, `version`, `completedAt`, `seriesId` gửi lên đều bị bỏ qua.
- **XSS:** tiêu đề được lưu như văn bản thường (bỏ ký tự điều khiển) và React tự thoát khi hiển thị. Có test E2E với `<img onerror>`.
- **Giới hạn tốc độ:** 120 thao tác ghi mỗi phút cho mỗi người dùng. Giới hạn số lượng: 5.000 việc, 100 dự án, 50 việc con.
- **Chống trùng giờ khi đồng thời:** mọi thao tác ghi chạy trong một giao dịch có `SELECT … FOR UPDATE` trên hàng `User`, nên 5 request cùng khung giờ chỉ 1 thành công (có test E2E).
- **Hai thiết bị cùng sửa:** khóa lạc quan bằng `version` (409 kèm bản mới nhất). Giao diện xếp hàng các lần sửa cùng một việc và tải lại dữ liệu khi quay lại tab.
- **Nhắc nhở:** đánh dấu `reminderSentAt` bằng `updateMany` có điều kiện, nên hai tab cùng kiểm tra cũng chỉ tạo một thông báo (kèm `dedupeKey` duy nhất).

## 8. Kiểm thử

- `tests/unit/planner.test.ts` (unit):
  - Giờ Việt Nam, 07:17–08:43, 23:47–00:13, nửa mở và nối tiếp, kéo thả.
  - Lặp lại, kiểm tra dữ liệu (gán hàng loạt, XSS, giới hạn), thống kê, tìm kiếm không dấu.
  - Smart Planner.
- `tests/unit/planner-today.test.ts` (unit): thời gian rảnh (phút lẻ, chồng nhau, qua nửa đêm, đã qua), lịch trong ngày, việc kế tiếp, việc ưu tiên, dự kiến ↔ thực tế, điều kiện tiên quyết của Smart Planner.
- `tests/e2e/unified.spec.ts`: Tổng quan đọc lịch thật (07:17–08:43, 23:45–00:20, quá hạn), đánh dấu xong ở Tổng quan đồng bộ sau tải lại sang Kanban, Thống kê và Thành tích mà không cộng XP hay tiến độ bài; Kanban trống/thêm nhanh/kéo thả; form tạo nhanh; bài chưa đủ điều kiện; trình duyệt ở New York vẫn lưu đúng giờ Việt Nam.
- `tests/e2e/planner.spec.ts` (API và giao diện thật, chạy trên DB `nova_e2e`):
  - Phút lẻ, qua nửa đêm, trùng giờ.
  - Đồng thời (5 request; hai lần sửa cùng phiên bản), chuỗi lặp.
  - 401, IDOR, CSRF, gán hàng loạt, XSS, xuất dữ liệu.
  - Không cộng XP; gợi ý không tự lưu.
  - Form 23:47–00:13, đồng bộ Danh sách ↔ Kanban ↔ Tuần ↔ Tháng, kéo dời, xác nhận gợi ý, mở bài học từ lịch.
- `/planner` và `/planner?view=board` nằm trong quét axe (sáng/tối, 4 cỡ màn hình) và kiểm tra tràn ngang.

## 9. Hạn chế đã biết

- Không có cộng tác nhiều người (giao việc, bình luận). Đây là chủ ý, xem mục 1.
- Đồng bộ giữa hai thiết bị dựa vào tải lại khi quay lại tab và 409 khi xung đột. Không có đẩy realtime (đã bỏ SignalR).
- Nhắc việc dùng chung bộ xét nhắc nhở của Nova: máy chủ xét mỗi phút (`src/server/scheduler.ts`), app đang mở cũng xét mỗi 60 giây. Nếu máy chủ tắt bộ lập lịch (`SCHEDULER=off`), lời nhắc chỉ đến khi app đang mở. Lời nhắc trễ hơn 5 phút sau giờ bắt đầu sẽ bị bỏ, không gửi dồn.
- Lặp lại được tạo sẵn tới tối đa 180 ngày. Muốn kéo dài thì tạo chuỗi mới.
- Trên màn hình cảm ứng, Kanban dùng ô chọn trạng thái (HTML5 drag-and-drop không chạy trên cảm ứng). Kéo thả trên timeline vẫn dùng được nhờ pointer events.
- Giới hạn tốc độ nằm trong bộ nhớ tiến trình (giống phần đăng nhập). Nếu chạy nhiều instance thì cần thay bằng Redis.
