import type { ModuleContent } from "./types";

export const backend: ModuleContent = {
  slug: "backend-basics",
  title: "Backend Basics",
  description: "Server làm gì, API là gì, thiết kế REST API đơn giản.",
  icon: "Server",
  level: "Trung cấp",
  chapters: [
    {
      slug: "be-c1",
      title: "API và REST",
      lessons: [
        {
          slug: "api-rest",
          title: "Backend làm gì? API & REST",
          estMinutes: 11,
          difficulty: "MEDIUM",
          prerequisites: ["http-co-ban"],
          objectives: ["Hiểu vai trò frontend – backend – database", "Hiểu API là “hợp đồng” giữa hai bên", "Đọc được thiết kế REST API"],
          keyPoints: ["Frontend hiển thị, backend xử lý & bảo vệ dữ liệu", "API = danh sách “cửa” mà backend mở ra", "REST: URL là danh từ, method là động từ"],
          why: `Frontend không thể tự lưu dữ liệu cho hàng triệu người dùng hay tự kiểm tra mật khẩu một cách an toàn. Đó là việc của **backend**. Hiểu backend giúp bạn thấy "bức tranh toàn cảnh" của một ứng dụng.`,
          what: `~~~text
 [Frontend]  ── HTTP ──►  [Backend / API]  ── SQL ──►  [Database]
  hiển thị                 xử lý, kiểm tra             lưu trữ
~~~

**API** (Application Programming Interface) là tập hợp các **endpoint** mà backend cho phép gọi, ví dụ \`GET /api/lessons\`.

**REST** là phong cách thiết kế API phổ biến: dùng **URL cho tài nguyên** (danh từ) và **HTTP method cho hành động** (động từ).`,
          how: `Thiết kế REST cho "ghi chú":

| Method | URL | Ý nghĩa |
|---|---|---|
| GET | /api/notes | Lấy danh sách |
| GET | /api/notes/7 | Lấy ghi chú 7 |
| POST | /api/notes | Tạo mới |
| PATCH | /api/notes/7 | Sửa ghi chú 7 |
| DELETE | /api/notes/7 | Xóa ghi chú 7 |

Route handler trong Next.js:

~~~ts
// app/api/notes/route.ts
export async function GET() {
  const notes = await prisma.note.findMany();
  return Response.json(notes);
}
~~~`,
          visualExample: `~~~text
  ❌ Không REST:  /api/getAllNotes   /api/deleteNote?id=7
  ✅ REST:        GET /api/notes     DELETE /api/notes/7
~~~`,
          realExample: `Ứng dụng này có thư mục \`src/app/api\` — mỗi thư mục con là một nhóm endpoint: \`/api/notes\`, \`/api/flashcards/review\`, \`/api/quiz/submit\`… Mở thử để xem backend "thật" trông thế nào!`,
          summary: `- Frontend hiển thị, backend xử lý, database lưu.
- API = các endpoint backend mở ra.
- REST: danh từ trong URL, động từ là method.`,
          checklist: ["Mình vẽ được sơ đồ frontend – backend – database", "Mình thiết kế được 5 endpoint REST cho một tài nguyên", "Mình biết route handler nằm ở đâu trong Next.js"],
          tags: ["backend", "api", "rest"],
          flashcards: [
            ["API là gì?", "Tập hợp các điểm truy cập (endpoint) mà một hệ thống cho phép hệ thống khác gọi tới."],
            ["Nguyên tắc REST cơ bản?", "URL mô tả tài nguyên (danh từ), HTTP method mô tả hành động."],
            ["Vì sao kiểm tra mật khẩu phải ở backend?", "Code frontend ai cũng xem/sửa được; backend là nơi người dùng không can thiệp."],
            ["Endpoint REST để sửa sản phẩm 3?", "PATCH (hoặc PUT) /api/products/3"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Endpoint nào đúng chuẩn REST để xóa user 9?", options: ["GET /api/deleteUser?id=9", "DELETE /api/users/9", "POST /api/users/delete/9", "DELETE /api/deleteUser"], answer: 1, explanation: "Danh từ số nhiều + id, method DELETE.", topic: "REST" },
            { type: "MCQ", prompt: "Tầng nào chịu trách nhiệm lưu trữ dữ liệu lâu dài?", options: ["Frontend", "CSS", "Database", "Trình duyệt"], answer: 2, explanation: "Database lưu trữ dữ liệu bền vững.", topic: "Kiến trúc" },
            { type: "TRUE_FALSE", prompt: "Có thể đặt việc kiểm tra quyền admin chỉ ở frontend là đủ an toàn.", answer: 1, explanation: "Sai. Frontend có thể bị sửa; phải kiểm tra ở backend.", topic: "Bảo mật" },
            { type: "FILL_BLANK", prompt: "Mỗi URL + method mà API cho phép gọi được gọi là một ____.", answer: ["endpoint", "end point"], explanation: "Endpoint = điểm truy cập của API.", topic: "API" },
            { type: "SCENARIO", prompt: "Frontend cần lấy danh sách bài học. Request phù hợp?", options: ["POST /api/lessons", "GET /api/lessons", "DELETE /api/lessons", "GET /api/getLessonsNow"], answer: 1, explanation: "Lấy danh sách → GET + tên tài nguyên.", topic: "REST" },
          ],
        },
      ],
    },
  ],
};

export const sql: ModuleContent = {
  slug: "sql-database-basics",
  title: "SQL & Database Basics",
  description: "Lưu và truy vấn dữ liệu: bảng, SELECT, WHERE, JOIN.",
  icon: "Database",
  level: "Cơ bản",
  chapters: [
    {
      slug: "sql-c1",
      title: "Truy vấn dữ liệu",
      lessons: [
        {
          slug: "bang-va-select",
          title: "Bảng, hàng, cột & SELECT",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["bien-va-kieu-du-lieu"],
          objectives: ["Hiểu cấu trúc bảng", "Viết câu SELECT cơ bản", "Biết khóa chính (primary key)"],
          keyPoints: ["Bảng = hàng (bản ghi) × cột (thuộc tính)", "SELECT cột FROM bảng", "Primary key định danh duy nhất mỗi hàng"],
          why: `Mọi ứng dụng đều cần **nhớ dữ liệu lâu dài**: tài khoản, đơn hàng, tiến độ học… Database quan hệ + SQL là cách phổ biến nhất. Chính Nova Academy lưu tiến độ của bạn trong SQLite.`,
          what: `Dữ liệu lưu thành **bảng** như Excel:

**Bảng \`lessons\`**

| id | title | minutes |
|---|---|---|
| 1 | Biến | 10 |
| 2 | Vòng lặp | 12 |

- Mỗi **hàng** = một bản ghi
- Mỗi **cột** = một thuộc tính
- \`id\` là **khóa chính**: không trùng, định danh mỗi hàng`,
          how: `~~~sql
SELECT * FROM lessons;               -- lấy tất cả cột
SELECT title, minutes FROM lessons;  -- chỉ lấy 2 cột
SELECT COUNT(*) FROM lessons;        -- đếm số hàng
~~~

SQL đọc gần như tiếng Anh: *"CHỌN tiêu đề, phút TỪ bảng bài học"*.`,
          visualExample: `~~~text
           cột ↓     cột ↓     cột ↓
         ┌────┬──────────┬─────────┐
 hàng →  │ 1  │ Biến     │ 10      │
 hàng →  │ 2  │ Vòng lặp │ 12      │
         └────┴──────────┴─────────┘
          khóa chính
~~~`,
          realExample: `Mở file \`data/app.db\` bằng **Prisma Studio** (\`npm run db:studio\`) để xem chính các bảng \`Lesson\`, \`LessonProgress\`, \`Note\` của bạn!`,
          summary: `- Bảng = hàng × cột; khóa chính định danh mỗi hàng.
- \`SELECT cot1, cot2 FROM bang;\`
- \`*\` = tất cả cột; \`COUNT(*)\` = đếm.`,
          checklist: ["Mình phân biệt hàng và cột", "Mình viết được SELECT lấy 2 cột", "Mình biết khóa chính để làm gì"],
          tags: ["sql", "database"],
          flashcards: [
            ["Khóa chính (primary key) là gì?", "Cột có giá trị duy nhất, dùng để định danh mỗi hàng trong bảng."],
            ["SELECT * nghĩa là gì?", "Lấy tất cả các cột."],
            ["Hàng trong bảng còn gọi là gì?", "Bản ghi (record)."],
            ["Đếm số hàng trong bảng users?", "SELECT COUNT(*) FROM users;"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Câu lệnh lấy cột name từ bảng users?", options: ["GET name FROM users", "SELECT name FROM users", "SELECT users FROM name", "FIND name IN users"], answer: 1, explanation: "Cú pháp: SELECT cột FROM bảng.", topic: "SELECT" },
            { type: "TRUE_FALSE", prompt: "Hai hàng trong một bảng có thể có cùng giá trị khóa chính.", answer: 1, explanation: "Sai. Khóa chính phải duy nhất.", topic: "Primary key" },
            { type: "FILL_BLANK", prompt: "SELECT ____ FROM lessons; (lấy tất cả cột)", answer: ["*"], explanation: "* đại diện cho tất cả cột.", topic: "SELECT" },
            { type: "PREDICT_OUTPUT", prompt: "Bảng lessons có 24 hàng. Kết quả?", code: "SELECT COUNT(*) FROM lessons;", options: ["1", "24", "Tất cả dữ liệu", "Lỗi"], answer: 1, explanation: "COUNT(*) đếm số hàng = 24.", topic: "SELECT" },
            { type: "MCQ", prompt: "Một hàng trong bảng đại diện cho gì?", options: ["Một thuộc tính", "Một bản ghi (một đối tượng cụ thể)", "Một database", "Một câu lệnh"], answer: 1, explanation: "Mỗi hàng là một bản ghi.", topic: "Bảng" },
          ],
        },
        {
          slug: "where-orderby-join",
          title: "WHERE, ORDER BY và JOIN",
          estMinutes: 13,
          difficulty: "HARD",
          prerequisites: ["bang-va-select"],
          objectives: ["Lọc dữ liệu bằng WHERE", "Sắp xếp bằng ORDER BY", "Nối 2 bảng bằng JOIN qua khóa ngoại"],
          keyPoints: ["WHERE = điều kiện lọc", "ORDER BY ... DESC = giảm dần", "JOIN nối bảng qua khóa ngoại (foreign key)"],
          why: `Bạn hiếm khi cần **toàn bộ** dữ liệu. Bạn cần: "các bài chưa học", "điểm cao nhất", "ghi chú kèm tên bài học". Đó là lúc cần WHERE, ORDER BY và JOIN.`,
          what: `- **WHERE**: chỉ lấy hàng thỏa điều kiện
- **ORDER BY**: sắp xếp (ASC tăng – mặc định, DESC giảm)
- **Khóa ngoại**: cột trỏ tới khóa chính của bảng khác, vd \`notes.lesson_id → lessons.id\`
- **JOIN**: ghép hàng của 2 bảng dựa trên khóa ngoại`,
          how: `~~~sql
-- Bài dài hơn 10 phút, dài nhất lên trước
SELECT title, minutes FROM lessons
WHERE minutes > 10
ORDER BY minutes DESC;

-- Ghi chú kèm tên bài học
SELECT notes.title, lessons.title AS lesson
FROM notes
JOIN lessons ON notes.lesson_id = lessons.id;
~~~`,
          visualExample: `~~~text
 notes                      lessons
 ┌────┬────────┬──────────┐ ┌────┬──────────┐
 │ id │ title  │lesson_id │ │ id │ title    │
 │ 1  │ "Mẹo"  │    2  ───┼─┼► 2 │ Vòng lặp │
 └────┴────────┴──────────┘ └────┴──────────┘
        JOIN ON notes.lesson_id = lessons.id
~~~`,
          realExample: `Dashboard Nova hiển thị "Ghi chú gần đây" kèm tên bài học. Prisma (ORM) sinh ra câu SQL có JOIN tương tự từ lệnh:

~~~ts
prisma.note.findMany({ include: { lesson: true }, orderBy: { updatedAt: "desc" } });
~~~`,
          summary: `- \`WHERE\` lọc, \`ORDER BY\` sắp xếp, \`DESC\` giảm dần.
- Khóa ngoại liên kết các bảng.
- \`JOIN ... ON\` ghép dữ liệu nhiều bảng.`,
          checklist: ["Mình viết được WHERE với điều kiện so sánh", "Mình sắp xếp giảm dần được", "Mình giải thích được khóa ngoại và JOIN"],
          tags: ["sql", "join", "database"],
          flashcards: [
            ["WHERE dùng để làm gì?", "Lọc chỉ lấy các hàng thỏa điều kiện."],
            ["Sắp xếp giảm dần?", "ORDER BY cot DESC"],
            ["Khóa ngoại (foreign key) là gì?", "Cột trỏ tới khóa chính của bảng khác để tạo liên kết."],
            ["JOIN dùng để làm gì?", "Ghép dữ liệu từ nhiều bảng dựa trên điều kiện liên kết (thường là khóa ngoại)."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Lấy users trên 18 tuổi?", options: ["SELECT * FROM users IF age > 18", "SELECT * FROM users WHERE age > 18", "SELECT age > 18 FROM users", "FILTER users age > 18"], answer: 1, explanation: "Dùng WHERE để lọc.", topic: "WHERE" },
            { type: "FILL_BLANK", prompt: "ORDER BY score ____; (sắp xếp điểm từ cao xuống thấp)", answer: ["desc"], explanation: "DESC = descending, giảm dần.", topic: "ORDER BY" },
            { type: "CODE_READING", prompt: "Câu truy vấn trả về gì?", code: "SELECT title FROM lessons\nWHERE minutes <= 10\nORDER BY title;", options: ["Mọi bài, sắp theo phút", "Tên các bài ≤ 10 phút, sắp theo tên A→Z", "Số bài ≤ 10 phút", "Lỗi cú pháp"], answer: 1, explanation: "Lọc minutes <= 10, sắp xếp tăng dần theo title.", topic: "WHERE" },
            { type: "TRUE_FALSE", prompt: "Khóa ngoại dùng để liên kết dữ liệu giữa hai bảng.", answer: 0, explanation: "Đúng.", topic: "JOIN" },
            { type: "SCENARIO", prompt: "Bạn cần hiển thị đơn hàng kèm tên khách hàng (2 bảng orders, customers). Dùng?", options: ["Hai câu SELECT * rồi tự ghép bằng tay", "JOIN orders với customers qua customer_id", "ORDER BY", "COUNT(*)"], answer: 1, explanation: "JOIN theo khóa ngoại customer_id.", topic: "JOIN" },
          ],
        },
      ],
    },
  ],
};

export const git: ModuleContent = {
  slug: "git-tooling-basics",
  title: "Git & Tooling Basics",
  description: "Lưu lịch sử code, làm việc nhóm với branch và GitHub.",
  icon: "GitBranch",
  level: "Cơ bản",
  chapters: [
    {
      slug: "git-c1",
      title: "Quản lý phiên bản",
      lessons: [
        {
          slug: "git-commit",
          title: "Git: lưu lịch sử code với commit",
          estMinutes: 10,
          difficulty: "EASY",
          prerequisites: ["chuong-trinh-la-gi"],
          objectives: ["Hiểu Git giải quyết vấn đề gì", "Nắm vòng add → commit", "Viết commit message rõ ràng"],
          keyPoints: ["Git = cỗ máy thời gian cho code", "Working dir → staging (add) → commit", "Commit nhỏ, message rõ"],
          why: `"final.js", "final2.js", "final-that-su.js"… Quen không? **Git** thay thế mớ hỗn loạn đó: lưu **mọi phiên bản**, quay lại bất cứ lúc nào, và biết **ai sửa gì, khi nào**.`,
          what: `Git có 3 vùng:

1. **Working directory**: file bạn đang sửa
2. **Staging area**: những thay đổi bạn *chọn* để lưu (\`git add\`)
3. **Repository**: lịch sử các **commit** (\`git commit\`)

**Commit** = một "ảnh chụp" code tại một thời điểm, kèm lời mô tả.`,
          how: `~~~bash
git init                       # tạo repo mới
git status                     # xem đang có gì thay đổi
git add index.html             # đưa file vào staging
git commit -m "Thêm trang chủ" # lưu ảnh chụp
git log --oneline              # xem lịch sử
~~~

Message tốt: **ngắn, động từ đầu câu, nói rõ làm gì** — "Sửa lỗi tính tổng tiền khi giỏ hàng rỗng".`,
          visualExample: `~~~text
 [Working dir] ──git add──► [Staging] ──git commit──► [History]
    sửa file                 chọn lọc                  ● a1b2 Thêm trang chủ
                                                       ● c3d4 Sửa header
~~~`,
          realExample: `Bạn sửa code và mọi thứ hỏng. Với Git: \`git diff\` để xem đã đổi gì, hoặc \`git restore file.js\` để quay về bản commit gần nhất. **Không còn sợ sửa code.**`,
          summary: `- Git lưu lịch sử code dạng commit.
- Vòng lặp: sửa → \`git add\` → \`git commit -m\`.
- \`git status\` & \`git log\` để quan sát.`,
          checklist: ["Mình biết 3 vùng của Git", "Mình tạo được commit đầu tiên", "Mình viết được commit message rõ nghĩa"],
          tags: ["git", "tooling"],
          flashcards: [
            ["git add làm gì?", "Đưa thay đổi vào staging area, chuẩn bị cho commit."],
            ["Commit là gì?", "Một ảnh chụp trạng thái code tại một thời điểm, kèm message mô tả."],
            ["Xem file nào đang thay đổi?", "git status"],
            ["Commit message tốt trông thế nào?", "Ngắn, bắt đầu bằng động từ, nói rõ thay đổi: \"Sửa lỗi đăng nhập khi mật khẩu rỗng\"."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Thứ tự đúng để lưu thay đổi?", options: ["commit → add", "add → commit", "push → add", "init → log"], answer: 1, explanation: "Phải add vào staging rồi mới commit.", topic: "Git flow" },
            { type: "FILL_BLANK", prompt: "Lệnh xem trạng thái thay đổi hiện tại: git ____", answer: ["status"], explanation: "git status cho biết file nào thay đổi/đã staged.", topic: "Lệnh Git" },
            { type: "MCQ", prompt: "Commit message nào tốt nhất?", options: ["update", "asdf", "Sửa lỗi tính tổng khi giỏ hàng rỗng", "final final"], answer: 2, explanation: "Rõ ràng, mô tả cụ thể thay đổi.", topic: "Commit" },
            { type: "TRUE_FALSE", prompt: "Git cho phép quay lại phiên bản code cũ.", answer: 0, explanation: "Đúng, đó là lợi ích cốt lõi của Git.", topic: "Git" },
            { type: "SCENARIO", prompt: "Bạn sửa 3 file nhưng chỉ muốn commit 1 file. Làm gì?", options: ["git add . rồi commit", "git add file-can-commit rồi commit", "Xóa 2 file kia", "Không thể"], answer: 1, explanation: "Staging cho phép chọn lọc file đưa vào commit.", topic: "Git flow" },
          ],
        },
        {
          slug: "git-branch-github",
          title: "Branch & làm việc với GitHub",
          estMinutes: 11,
          difficulty: "MEDIUM",
          prerequisites: ["git-commit"],
          objectives: ["Hiểu branch để làm việc song song", "Biết push/pull với GitHub", "Hiểu Pull Request"],
          keyPoints: ["Branch = nhánh làm việc độc lập", "push đẩy lên, pull kéo về", "Pull Request = xin gộp code + review"],
          why: `Khi làm tính năng mới, bạn không muốn làm hỏng code đang chạy ổn. **Branch** cho bạn một "không gian thử nghiệm" riêng. **GitHub** giúp lưu code online và làm việc nhóm.`,
          what: `- **Branch**: nhánh phát triển tách ra từ nhánh chính (\`main\`)
- **Merge**: gộp nhánh vào nhau
- **Remote**: bản repo trên server (GitHub)
- **Pull Request (PR)**: đề nghị gộp nhánh, để người khác review`,
          how: `~~~bash
git switch -c tinh-nang-dang-nhap   # tạo + chuyển sang nhánh mới
# ... sửa code, add, commit ...
git push -u origin tinh-nang-dang-nhap   # đẩy nhánh lên GitHub
# Mở Pull Request trên GitHub → review → Merge

git switch main
git pull                              # kéo code mới nhất về
~~~`,
          visualExample: `~~~text
 main    ●────●──────────────●  (merge)
               \\            /
 feature        ●────●────●
              (làm tính năng riêng)
~~~`,
          realExample: `Ở công ty, quy trình phổ biến: **mỗi task = một branch → PR → đồng nghiệp review → merge vào main**. Không ai push thẳng lên main.`,
          summary: `- Branch để làm việc tách biệt, an toàn.
- \`push\` lên GitHub, \`pull\` về máy.
- PR = xin gộp + review code.`,
          checklist: ["Mình tạo và chuyển được branch", "Mình phân biệt push và pull", "Mình hiểu quy trình branch → PR → merge"],
          tags: ["git", "github", "branch"],
          flashcards: [
            ["Branch dùng để làm gì?", "Tạo nhánh làm việc độc lập để phát triển mà không ảnh hưởng nhánh chính."],
            ["push vs pull?", "push: đẩy commit từ máy lên remote; pull: kéo thay đổi từ remote về máy."],
            ["Pull Request là gì?", "Yêu cầu gộp một nhánh vào nhánh khác, kèm review code."],
            ["Tạo và chuyển sang nhánh mới?", "git switch -c ten-nhanh"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Lệnh kéo code mới nhất từ GitHub về?", options: ["git push", "git pull", "git commit", "git add"], answer: 1, explanation: "pull = kéo về.", topic: "Remote" },
            { type: "TRUE_FALSE", prompt: "Nên làm tính năng mới trực tiếp trên nhánh main ở dự án nhóm.", answer: 1, explanation: "Sai. Nên tạo branch riêng rồi mở PR.", topic: "Branch" },
            { type: "FILL_BLANK", prompt: "Hoàn thành lệnh tạo nhánh mới: git switch ____ ten-nhanh", answer: ["-c"], explanation: "-c = create.", topic: "Branch" },
            { type: "MCQ", prompt: "Mục đích chính của Pull Request?", options: ["Xóa nhánh", "Đề nghị gộp code và để người khác review", "Tải code về", "Tạo repo"], answer: 1, explanation: "PR là nơi review và thảo luận trước khi merge.", topic: "GitHub" },
            { type: "SCENARIO", prompt: "Đồng nghiệp vừa merge code mới vào main. Bạn muốn cập nhật main trên máy mình?", options: ["git push", "git switch main rồi git pull", "git init", "git commit"], answer: 1, explanation: "Chuyển về main rồi pull thay đổi mới.", topic: "Remote" },
          ],
        },
      ],
    },
  ],
};
