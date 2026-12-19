import type { ModuleContent } from "./types";

/**
 * Đợt đầu mở rộng nội dung (docs/content-expansion-plan.md): một bài mẫu cho mỗi nhóm còn thiếu — SQL, Git, Flutter/Dart.
 * Cả ba dùng chung bài toán "lịch học" của Nova.
 *
 * Kiểm chứng: mỗi khối ~~~sql / ~~~bash / ~~~dart trong phần "how" được theo sau bởi khối ~~~text là kết quả mong đợi.
 * `node scripts/verify-sample-lessons.mjs` chạy thật từng khối (PostgreSQL 18 bảng tạm, git trong thư mục tạm, dart run)
 * rồi so khớp từng dòng. Không ghi PASS khi chưa chạy.
 */
export const lichHocMau: ModuleContent = {
  slug: "lich-hoc-sql-git-offline",
  title: "Lịch học thực chiến: SQL, Git, mất mạng",
  description: "Ba bài mẫu: cộng phút học theo tuần đúng giờ Việt Nam, lỡ tay sửa sai thì khôi phục an toàn, mất mạng vẫn xem được lịch.",
  icon: "CalendarCheck",
  level: "Cơ bản",
  chapters: [
    {
      slug: "lhm-c1",
      title: "Dữ liệu, lịch sử và khi mạng chập chờn",
      lessons: [
        {
          slug: "sql-phut-hoc-moi-tuan",
          title: "SQL: cộng phút học mỗi tuần theo giờ Việt Nam",
          estMinutes: 12,
          difficulty: "MEDIUM",
          prerequisites: ["gom-nhom-group-by"],
          objectives: [
            "Dùng date_trunc('week', …) để gộp các buổi học theo tuần (tuần bắt đầu thứ Hai)",
            "Giải thích vì sao buổi 00:30 sáng thứ Hai giờ Việt Nam bị tính vào tuần trước nếu quên múi giờ",
            "Viết được truy vấn tổng phút mỗi tuần đúng giờ Asia/Ho_Chi_Minh",
          ],
          keyPoints: [
            "timestamptz lưu một thời điểm tuyệt đối; cách hiển thị phụ thuộc múi giờ của phiên",
            "date_trunc('week', t) đưa t về 00:00 thứ Hai của tuần chứa nó",
            "Gộp theo ngày/tuần phải đổi sang giờ địa phương trước: started_at AT TIME ZONE 'Asia/Ho_Chi_Minh'",
          ],
          why: `Trang **Thống kê** cần trả lời: *tuần này bạn học bao nhiêu phút?* Nghe đơn giản: cộng phút theo tuần là xong.

Nhưng máy chủ cơ sở dữ liệu thường chạy giờ **UTC**, chậm hơn Việt Nam 7 tiếng. Buổi học lúc **00:30 sáng thứ Hai** ở Việt Nam là **17:30 Chủ nhật** theo UTC. Gộp theo UTC thì buổi đó rơi vào **tuần trước**. Tuần trước bỗng dư phút, tuần này bị thiếu, và chuỗi ngày học của bạn có thể bị tính sai.

**Đoán trước:** một buổi học bắt đầu 00:30 thứ Hai 21/12/2026 (giờ Việt Nam) thuộc tuần nào nếu gộp theo UTC?`,
          what: `- **timestamptz** lưu một *thời điểm* (cùng một khoảnh khắc trên cả trái đất). Khi in ra, PostgreSQL đổi sang múi giờ của phiên (\`SET TIME ZONE\`).
- **date_trunc('week', t)** cắt t về **00:00 thứ Hai** của tuần chứa t (tuần theo ISO 8601).
- **t AT TIME ZONE 'Asia/Ho_Chi_Minh'** đổi thời điểm t thành *giờ đồng hồ treo tường ở Việt Nam* (kiểu timestamp không múi giờ). Sau bước này, cắt theo tuần mới đúng với lịch của bạn.

| Buổi | Giờ Việt Nam | Giờ UTC | Tuần (VN) | Tuần nếu gộp theo UTC |
|---|---|---|---|---|
| 3 | CN 20/12 23:45 | CN 20/12 16:45 | 14/12 | 14/12 |
| 4 | **T2 21/12 00:30** | **CN 20/12 17:30** | **21/12** | **14/12 (sai)** |`,
          how: `Bảng \`study_session\` lưu mỗi buổi học: lúc bắt đầu (timestamptz) và số phút. Chạy được trên PostgreSQL 18 (bảng tạm, tự mất khi đóng phiên):

~~~sql
SET TIME ZONE 'UTC'; -- máy chủ thường chạy giờ UTC
CREATE TEMP TABLE study_session (
  id int PRIMARY KEY,
  started_at timestamptz NOT NULL,
  minutes int NOT NULL CHECK (minutes > 0)
);
INSERT INTO study_session VALUES
  (1, '2026-12-14 07:17+07', 86),
  (2, '2026-12-16 20:00+07', 45),
  (3, '2026-12-20 23:45+07', 35),
  (4, '2026-12-21 00:30+07', 20),
  (5, '2026-12-22 19:00+07', 30);

-- SAI: gộp theo giờ UTC của máy chủ
SELECT date_trunc('week', started_at)::date AS tuan, SUM(minutes) AS phut
FROM study_session GROUP BY 1 ORDER BY 1;

-- ĐÚNG: đổi sang giờ Việt Nam rồi mới cắt theo tuần
SELECT date_trunc('week', started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS tuan, SUM(minutes) AS phut
FROM study_session GROUP BY 1 ORDER BY 1;
~~~

Kết quả:

~~~text
    tuan    | phut
------------+------
 2026-12-14 |  186
 2026-12-21 |   30
(2 rows)

    tuan    | phut
------------+------
 2026-12-14 |  166
 2026-12-21 |   50
(2 rows)
~~~

Buổi 4 (20 phút) đã về đúng tuần 21/12: 30 + 20 = **50**, tuần trước còn 86 + 45 + 35 = **166**.

**Lỗi thường gặp**

- Gộp theo \`started_at\` trực tiếp khi máy chủ chạy UTC (truy vấn "SAI" ở trên).
- Lưu giờ bằng kiểu \`timestamp\` không múi giờ rồi không biết đó là giờ nào.
- Nghĩ tuần bắt đầu Chủ nhật: \`date_trunc('week', …)\` luôn trả **thứ Hai**.`,
          visualExample: `~~~text
Giờ Việt Nam:  ... CN 20/12 ──23:45──┤ 00:00 T2 21/12 ──00:30──> ...
                       tuần 14/12    │       tuần 21/12
Giờ UTC:       ... CN 20/12 ──16:45──────17:30── ┤ 00:00 T2 21/12 UTC
                       ↑ cả hai buổi đều trước mốc tuần UTC → dồn vào tuần 14/12
~~~`,
          realExample: `Trang **Lịch & công việc → Thống kê** của Nova gộp việc theo ngày và tuần **theo giờ Asia/Ho_Chi_Minh** vì đúng lỗi này: việc làm lúc nửa đêm phải thuộc ngày bạn thấy trên lịch.

**Bài tự làm** (ghi đáp án trước khi chạy):
1. Thêm buổi \`(6, '2026-12-27 23:59+07', 10)\`. Tổng tuần 21/12 (giờ VN) là bao nhiêu?
2. Thêm buổi \`(7, '2026-12-28 00:01+07', 15)\`. Buổi này thuộc tuần nào (giờ VN)? Gộp theo UTC thì thuộc tuần nào?
3. Viết truy vấn đếm **số buổi** và **tổng phút** trong tuần 21/12–27/12 theo giờ VN.

**Đáp án:** (1) 60 · (2) giờ VN: tuần 28/12; theo UTC: tuần 21/12 · (3) \`WHERE started_at AT TIME ZONE 'Asia/Ho_Chi_Minh' >= '2026-12-21' AND started_at AT TIME ZONE 'Asia/Ho_Chi_Minh' < '2026-12-28'\` → 2 buổi, 50 phút (chưa tính bài 1).`,
          summary: `- \`date_trunc('week', t)\` → 00:00 **thứ Hai** của tuần.
- Gộp theo ngày/tuần phải đổi sang giờ địa phương trước: \`started_at AT TIME ZONE 'Asia/Ho_Chi_Minh'\`.
- Quên bước này, buổi học sau nửa đêm thứ Hai rơi vào tuần trước.

**Nguồn kiểm chứng:** [PostgreSQL 18 – Date/Time Functions (date_trunc, AT TIME ZONE)](https://www.postgresql.org/docs/18/functions-datetime.html) · [PostgreSQL 18 – Date/Time Types (timestamptz)](https://www.postgresql.org/docs/18/datatype-datetime.html)`,
          checklist: ["Mình giải thích được vì sao buổi 00:30 thứ Hai bị đếm vào tuần trước", "Mình viết được truy vấn tổng phút theo tuần giờ Việt Nam", "Mình biết date_trunc('week') bắt đầu từ thứ Hai"],
          tags: ["sql", "postgresql", "múi giờ", "group by", "thống kê", "lịch học"],
          flashcards: [
            ["date_trunc('week', t) trả về gì?", "00:00 thứ Hai của tuần chứa t (tuần ISO)."],
            ["Vì sao phải viết started_at AT TIME ZONE 'Asia/Ho_Chi_Minh' trước khi gộp theo tuần?", "Máy chủ thường chạy UTC; không đổi thì buổi học sau nửa đêm thứ Hai (giờ VN) bị tính vào tuần trước."],
            ["00:30 thứ Hai giờ Việt Nam là mấy giờ UTC?", "17:30 Chủ nhật hôm trước (VN = UTC+7)."],
          ],
          quiz: [
            { type: "MCQ", prompt: "date_trunc('week', TIMESTAMP '2026-12-19 10:00') trả về ngày nào?", options: ["2026-12-13 (Chủ nhật)", "2026-12-14 (thứ Hai)", "2026-12-19", "2026-12-21"], answer: 1, explanation: "Tuần ISO bắt đầu thứ Hai; 19/12/2026 là thứ Bảy nên về 14/12.", topic: "date_trunc" },
            { type: "PREDICT_OUTPUT", prompt: "Phiên đặt SET TIME ZONE 'UTC'. Câu lệnh in ra gì?", code: "SELECT TIMESTAMPTZ '2026-12-21 00:30+07' AT TIME ZONE 'UTC';", options: ["2026-12-21 00:30:00", "2026-12-20 17:30:00", "2026-12-21 07:30:00", "2026-12-20 23:30:00"], answer: 1, explanation: "00:30 giờ VN (UTC+7) trừ 7 tiếng = 17:30 hôm trước theo UTC.", topic: "Múi giờ" },
            { type: "TRUE_FALSE", prompt: "Nếu máy chủ chạy UTC, GROUP BY date_trunc('week', started_at) vẫn đúng tuần theo lịch Việt Nam.", answer: 1, explanation: "Sai. Buổi từ 00:00 đến 06:59 sáng thứ Hai (giờ VN) bị tính vào tuần trước.", topic: "Múi giờ" },
            { type: "SCENARIO", prompt: "Tuần này bạn học 50 phút nhưng thống kê chỉ hiện 30, tuần trước lại dư 20. Nguyên nhân dễ nhất là gì?", options: ["SUM bị làm tròn", "Gộp theo giờ UTC, một buổi sau nửa đêm thứ Hai rơi vào tuần trước", "GROUP BY sai cột", "Thiếu ORDER BY"], answer: 1, explanation: "Đúng lỗi trong bài: 20 phút lúc 00:30 thứ Hai (VN) là Chủ nhật theo UTC.", topic: "Gỡ lỗi" },
            { type: "FILL_BLANK", prompt: "Để cắt theo tuần đúng giờ Việt Nam: date_trunc('week', started_at ____ 'Asia/Ho_Chi_Minh').", answer: ["AT TIME ZONE", "at time zone"], explanation: "AT TIME ZONE đổi thời điểm thành giờ địa phương trước khi cắt.", topic: "Múi giờ" },
          ],
        },
        {
          slug: "git-khoi-phuc-an-toan",
          title: "Git: lỡ tay thì khôi phục an toàn (restore, revert)",
          estMinutes: 11,
          difficulty: "EASY",
          prerequisites: ["git-commit"],
          objectives: [
            "Bỏ thay đổi chưa commit của một tệp bằng git restore",
            "Bỏ một tệp khỏi vùng chuẩn bị (staged) bằng git restore --staged mà không mất nội dung",
            "Hoàn tác một commit đã đẩy lên bằng git revert (tạo commit mới, không viết lại lịch sử)",
          ],
          keyPoints: [
            "git restore <tệp>: trả tệp về bản đã commit gần nhất, mất thay đổi chưa lưu",
            "git restore --staged <tệp>: chỉ bỏ khỏi staged, nội dung trong tệp giữ nguyên",
            "git revert <commit>: thêm một commit đảo ngược; an toàn với code đã chia sẻ",
          ],
          why: `Bạn sửa tệp cấu hình lịch, gõ nhầm \`gio=999\`, rồi lại còn **commit và đẩy lên** bản đặt thời lượng bằng 0. Bạn cùng nhóm đã kéo về.

Hoảng lên rồi xóa thư mục, tải lại từ đầu? Không cần. Git có lệnh cho từng mức "lỡ tay". Chọn sai lệnh (ví dụ viết lại lịch sử đã chia sẻ) mới là thứ làm cả nhóm rối.

**Đoán trước:** sau \`git revert\`, số commit trong lịch sử **tăng**, **giảm** hay **giữ nguyên**?`,
          what: `| Tình huống | Lệnh | Mất gì? |
|---|---|---|
| Sửa nhầm, **chưa add** | \`git restore lich.txt\` | Mất thay đổi chưa lưu của tệp đó |
| Đã \`git add\` nhầm | \`git restore --staged lich.txt\` | Không mất gì, chỉ bỏ khỏi staged |
| Đã **commit** (có thể đã đẩy lên) | \`git revert <commit>\` | Không mất gì: thêm commit đảo ngược |

\`git reset --hard\` cũng "quay lại" được nhưng **xóa commit khỏi lịch sử**. Nếu commit đó đã đẩy lên và người khác đã kéo về, lịch sử của mọi người lệch nhau. Với code đã chia sẻ, dùng \`revert\`.`,
          how: `Kịch bản chạy được trong một thư mục trống (bash/Git Bash):

~~~bash
git init -q -b main
git config user.name "Ban hoc"; git config user.email "ban@example.invalid"
printf 'gio=86\\n' > lich.txt
git add lich.txt; git commit -qm "Them thoi luong"

printf 'gio=999\\n' > lich.txt     # sửa nhầm
git status --short
git restore lich.txt               # bỏ thay đổi chưa add
cat lich.txt

printf 'gio=999\\n' > lich.txt
git add lich.txt                    # lỡ add
git restore --staged lich.txt       # bỏ khỏi staged, tệp vẫn là 999
git status --short
git restore lich.txt

printf 'gio=0\\n' > lich.txt
git commit -qam "Lo dat thoi luong 0"   # lỡ commit
git revert --no-edit HEAD > /dev/null   # hoàn tác bằng commit mới
git log --format=%s
cat lich.txt
git rev-list --count HEAD
~~~

Kết quả:

~~~text
 M lich.txt
gio=86
 M lich.txt
Revert "Lo dat thoi luong 0"
Lo dat thoi luong 0
Them thoi luong
gio=86
3
~~~

\`M\` ở **cột thứ hai** nghĩa là "đã sửa, chưa add". Sau \`revert\`, lịch sử có **3** commit: commit sai vẫn còn (để cả nhóm thấy chuyện gì đã xảy ra) và một commit đảo ngược nó.

**Lỗi thường gặp**

- Dùng \`git reset --hard\` rồi \`push --force\` lên nhánh chung: xóa lịch sử của người khác.
- Gõ \`git restore\` khi muốn bỏ staged: mất luôn nội dung đang sửa. Muốn giữ nội dung thì thêm \`--staged\`.
- Revert nhầm commit: cứ \`revert\` tiếp commit "Revert …" đó, không cần hoảng.`,
          visualExample: `~~~text
Trước revert:  A "Them thoi luong" ── B "Lo dat thoi luong 0"            (main)
Sau revert:    A ── B ── C "Revert ..." (C = đảo ngược B)                (main)
               lịch sử chỉ thêm, không xóa → ai đã kéo B vẫn kéo tiếp C bình thường
~~~`,
          realExample: `Repo Nova dùng đúng quy tắc này: nhánh \`main\` đã đẩy lên thì **không viết lại lịch sử**. Sửa sai bằng commit mới (hoặc \`git revert\`), rồi mở pull request như bình thường.

**Bài tự làm**
1. Bạn sửa 2 tệp, chỉ muốn bỏ thay đổi ở \`lich.txt\`, giữ \`ghi-chu.txt\`. Gõ lệnh gì?
2. Bạn đã \`git add .\` nhưng lỡ kèm tệp \`.env\`. Bỏ \`.env\` khỏi lần commit sắp tới mà không xóa tệp?
3. Commit \`B\` đã đẩy lên và bạn cùng nhóm đã kéo về. Hoàn tác B thế nào?

**Đáp án:** (1) \`git restore lich.txt\` · (2) \`git restore --staged .env\` (và thêm \`.env\` vào \`.gitignore\`) · (3) \`git revert <mã B>\` rồi \`git push\`.`,
          summary: `- Chưa add: \`git restore <tệp>\` (mất thay đổi của tệp đó).
- Đã add: \`git restore --staged <tệp>\` (giữ nội dung).
- Đã commit, nhất là đã đẩy lên: \`git revert <commit>\` — thêm commit đảo ngược, không xóa lịch sử.

**Nguồn kiểm chứng:** [git-restore – Git documentation](https://git-scm.com/docs/git-restore) · [git-revert – Git documentation](https://git-scm.com/docs/git-revert)`,
          checklist: ["Mình phân biệt được restore và restore --staged", "Mình biết vì sao dùng revert thay vì reset với code đã đẩy lên", "Mình tự chạy lại kịch bản và ra 3 commit"],
          tags: ["git", "restore", "revert", "khôi phục", "lịch sử"],
          flashcards: [
            ["Bỏ một tệp khỏi staged nhưng giữ nội dung?", "git restore --staged <tệp>"],
            ["git revert khác git reset --hard thế nào?", "revert thêm một commit đảo ngược (lịch sử giữ nguyên); reset --hard xóa commit khỏi nhánh, nguy hiểm nếu đã đẩy lên."],
            ["Bỏ thay đổi chưa add của một tệp?", "git restore <tệp> — tệp trở về bản đã commit gần nhất."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Bạn đã add nhầm tệp nhưng vẫn muốn giữ nội dung đang sửa. Lệnh nào?", options: ["git restore lich.txt", "git restore --staged lich.txt", "git reset --hard", "git revert HEAD"], answer: 1, explanation: "--staged chỉ bỏ khỏi vùng chuẩn bị; nội dung tệp giữ nguyên.", topic: "restore" },
            { type: "PREDICT_OUTPUT", prompt: "Lịch sử đang có 2 commit. Chạy lệnh dưới, rồi `git rev-list --count HEAD` in ra gì?", code: "git revert --no-edit HEAD", options: ["1", "2", "3", "0"], answer: 2, explanation: "revert thêm một commit mới đảo ngược HEAD: 2 + 1 = 3.", topic: "revert" },
            { type: "TRUE_FALSE", prompt: "Với commit đã đẩy lên nhánh chung, git revert an toàn hơn git reset --hard + push --force.", answer: 0, explanation: "Đúng. revert chỉ thêm lịch sử; reset + force push xóa commit mà người khác đã kéo về.", topic: "revert" },
            { type: "SCENARIO", prompt: "Bạn sửa lich.txt thành gio=999 (chưa add) và muốn quay về bản đã commit gio=86. Làm gì?", options: ["git revert HEAD", "git restore lich.txt", "git restore --staged lich.txt", "Xóa thư mục, clone lại"], answer: 1, explanation: "Thay đổi chưa add → git restore trả tệp về bản đã commit.", topic: "restore" },
            { type: "FILL_BLANK", prompt: "Hoàn tác commit cuối mà không viết lại lịch sử: git ____ HEAD", answer: ["revert"], explanation: "git revert HEAD tạo commit đảo ngược commit cuối.", topic: "revert" },
          ],
        },
        {
          slug: "dart-offline-ban-luu",
          title: "Flutter/Dart: mất mạng vẫn xem được lịch",
          estMinutes: 12,
          difficulty: "MEDIUM",
          prerequisites: ["nova-27-async-await-future-va-goi-api"],
          objectives: [
            "Bắt lỗi gọi mạng bằng try/on quanh một await",
            "Trả về bản lưu sẵn (cache) và nói rõ cho người dùng là đang offline",
            "Giải thích vì sao return một Future thiếu await làm lỗi lọt khỏi try",
          ],
          keyPoints: [
            "Lỗi của Future chỉ bị try bắt khi bạn await nó bên trong try",
            "Gọi mạng thành công thì cập nhật bản lưu; thất bại thì đọc bản lưu",
            "Luôn cho người dùng biết dữ liệu đang là bản cũ (offline)",
          ],
          why: `Bạn mở app lịch học trên xe buýt, mạng chập chờn. App trắng màn hình hoặc báo "Đã có lỗi" → bạn không biết 15 phút nữa học gì.

App tốt sẽ **hiện bản lịch lần trước tải được** kèm dòng "Đang offline". Phần code cho việc này chỉ vài dòng, nhưng có một lỗi rất hay gặp khiến \`try\` **không bắt được lỗi**.

**Đoán trước:** trong hàm \`async\`, viết \`try { return fetchSchedule(); } on TimeoutException { … }\`. Khi mạng lỗi, nhánh \`on\` có chạy không?`,
          what: `- **Future**: một giá trị sẽ có sau (kết quả gọi mạng). Có thể **thành công** hoặc **lỗi**.
- **await** chờ Future xong. Nếu Future lỗi, \`await\` ném lỗi **tại chỗ đó**, nên \`try … on\` bao quanh bắt được.
- **Bản lưu (cache)**: lần gọi mạng thành công gần nhất. Mất mạng thì hiển thị bản này và báo là đang offline.

Thiếu \`await\` (\`return fetchSchedule();\`) thì hàm trả nguyên Future ra ngoài. Lỗi xảy ra **sau khi** đã rời khỏi \`try\`, nên nhánh \`on\` không chạy và lỗi lọt lên người gọi.`,
          how: `Chạy được bằng \`dart run\` (lưu thành tệp \`offline.dart\`). \`fetchSchedule\` giả lập gọi mạng: \`online: false\` thì ném \`TimeoutException\`.

~~~dart
import 'dart:async';

Future<List<String>> fetchSchedule({required bool online}) async {
  await Future.delayed(const Duration(milliseconds: 10));
  if (!online) throw TimeoutException('Không kết nối được máy chủ');
  return ['07:17–08:43 Ôn SQL'];
}

List<String> cache = ['07:00–08:00 Ôn Git (bản lưu)'];

Future<String> loadSchedule({required bool online}) async {
  try {
    final items = await fetchSchedule(online: online);
    cache = items; // thành công → cập nhật bản lưu
    return 'Trực tuyến: \${items.join(', ')}';
  } on TimeoutException {
    return 'Đang offline – xem bản lưu: \${cache.join(', ')}';
  }
}

Future<List<String>> quenAwait({required bool online}) async {
  try {
    return fetchSchedule(online: online); // THIẾU await
  } on TimeoutException {
    return cache;
  }
}

void main() async {
  print(await loadSchedule(online: false));
  print(await loadSchedule(online: true));
  print(await loadSchedule(online: false));
  try {
    print(await quenAwait(online: false));
  } on TimeoutException catch (e) {
    print('Lọt lỗi: \${e.message}');
  }
}
~~~

Kết quả:

~~~text
Đang offline – xem bản lưu: 07:00–08:00 Ôn Git (bản lưu)
Trực tuyến: 07:17–08:43 Ôn SQL
Đang offline – xem bản lưu: 07:17–08:43 Ôn SQL
Lọt lỗi: Không kết nối được máy chủ
~~~

Dòng 3: bản lưu đã là lịch mới nhất (lần gọi thứ hai thành công). Dòng 4: \`quenAwait\` **không** bắt được lỗi vì thiếu \`await\`.

**Lỗi thường gặp**

- \`return future;\` trong \`try\` mà không \`await\`.
- Mất mạng thì xóa trắng danh sách: người dùng mất luôn lịch đang có.
- Hiện bản lưu mà không báo "đang offline": người dùng tưởng đó là lịch mới nhất.`,
          visualExample: `~~~text
loadSchedule(online: false)
  try ─ await fetchSchedule() ──✗ TimeoutException
   └─ on TimeoutException ──> "Đang offline – xem bản lưu: …"      ✓ bắt được

quenAwait(online: false)
  try ─ return fetchSchedule()  (Future chưa xong, rời try ngay)
                     ...sau đó ✗ TimeoutException ──> lọt ra người gọi
~~~`,
          realExample: `Nova trên web cũng làm tương tự ở trang Lịch: khi lưu thất bại vì mất mạng, việc vừa sửa **không bị xóa**, app báo lỗi và cho thử lại; tác vụ bị máy chủ từ chối thì trả về trạng thái cũ.

**Bài tự làm**
1. Sửa \`quenAwait\` để nhánh \`on\` bắt được lỗi.
2. Thêm biến \`DateTime? lastSync\` và in "Đang offline – bản lưu lúc HH:mm".
3. Nếu chưa từng có bản lưu (cache rỗng) và mất mạng, app nên hiện gì?

**Đáp án:** (1) \`return await fetchSchedule(online: online);\` · (2) gán \`lastSync = DateTime.now()\` khi thành công, in giờ đó ở nhánh offline · (3) trạng thái rỗng có lời giải thích ("Chưa tải được lịch lần nào — kiểm tra mạng rồi thử lại") và nút **Thử lại**, không phải màn hình trắng.`,
          summary: `- Lỗi của Future chỉ bị bắt khi \`await\` **bên trong** \`try\`.
- Thành công → cập nhật bản lưu; mất mạng → hiện bản lưu **và** báo đang offline.
- Chưa có bản lưu → trạng thái rỗng có lời giải thích và nút thử lại.

**Nguồn kiểm chứng:** [Asynchronous programming: futures, async, await – dart.dev](https://dart.dev/libraries/async/async-await) · [Offline-first support – Flutter docs](https://docs.flutter.dev/app-architecture/design-patterns/offline-first)`,
          checklist: ["Mình giải thích được vì sao thiếu await thì try không bắt được lỗi", "Mình viết được hàm trả bản lưu khi mất mạng", "Mình biết phải báo cho người dùng là đang xem bản cũ"],
          tags: ["dart", "flutter", "offline", "future", "async await", "lịch học"],
          flashcards: [
            ["Vì sao `try { return fetch(); }` (thiếu await) không bắt được lỗi mạng?", "Hàm trả Future ra ngoài ngay; lỗi xảy ra sau khi đã rời try nên nhánh on không chạy."],
            ["Mất mạng thì app lịch nên làm gì?", "Hiện bản lưu lần trước kèm dòng 'đang offline'; không xóa trắng danh sách."],
            ["Khi gọi mạng thành công, việc gì cần làm với bản lưu?", "Cập nhật bản lưu (cache = dữ liệu mới) để lần offline sau có lịch mới nhất."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "Với hàm loadSchedule trong bài (cache ban đầu là bản Git), lệnh dưới in ra gì?", code: "print(await loadSchedule(online: false));", options: ["Trực tuyến: 07:17–08:43 Ôn SQL", "Đang offline – xem bản lưu: 07:00–08:00 Ôn Git (bản lưu)", "Lọt lỗi: Không kết nối được máy chủ", "Không in gì"], answer: 1, explanation: "Mất mạng → fetch ném TimeoutException → nhánh on trả bản lưu ban đầu.", topic: "Offline" },
            { type: "TRUE_FALSE", prompt: "Trong hàm async, `try { return fetchSchedule(); } on TimeoutException {…}` bắt được lỗi của fetchSchedule.", answer: 1, explanation: "Sai. Thiếu await nên lỗi xảy ra sau khi rời try (đã chạy thật: dòng 'Lọt lỗi').", topic: "await" },
            { type: "MCQ", prompt: "Gọi mạng thành công thì nên làm gì với bản lưu?", options: ["Xóa bản lưu", "Giữ nguyên bản cũ", "Cập nhật bản lưu bằng dữ liệu mới", "Chỉ lưu khi người dùng bấm Lưu"], answer: 2, explanation: "Bản lưu phải là lần thành công gần nhất (dòng 3 của kết quả).", topic: "Cache" },
            { type: "SCENARIO", prompt: "Người dùng mở app lần đầu, chưa có bản lưu, và đang mất mạng. Màn hình nên hiện gì?", options: ["Màn hình trắng", "Danh sách rỗng không giải thích", "Lời giải thích 'chưa tải được lịch' kèm nút Thử lại", "Lịch mẫu bịa ra"], answer: 2, explanation: "Trạng thái rỗng phải nói rõ lý do và có hành động tiếp theo.", topic: "Trạng thái rỗng" },
            { type: "FILL_BLANK", prompt: "Sửa dòng `return fetchSchedule(online: online);` để try bắt được lỗi: return ____ fetchSchedule(online: online);", answer: ["await"], explanation: "await làm lỗi ném ra ngay trong try.", topic: "await" },
          ],
        },
      ],
    },
  ],
};
