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
    {
      slug: "sql-c2",
      title: "Thay đổi & tổng hợp dữ liệu",
      lessons: [
        {
          slug: "them-sua-xoa-du-lieu",
          title: "INSERT, UPDATE, DELETE, RETURNING & UPSERT",
          estMinutes: 15,
          difficulty: "MEDIUM",
          prerequisites: ["where-orderby-join"],
          objectives: [
            "Thêm dữ liệu bằng INSERT có danh sách cột",
            "Sửa và xóa đúng hàng bằng UPDATE/DELETE có WHERE",
            "Lấy lại dữ liệu vừa thay đổi bằng RETURNING",
            "Thêm-hoặc-cập-nhật bằng INSERT … ON CONFLICT (UPSERT)",
          ],
          keyPoints: [
            "Cột bị bỏ qua khi INSERT nhận DEFAULT, không có DEFAULT thì là NULL",
            "UPDATE/DELETE thiếu WHERE tác động lên CẢ bảng",
            "Không khớp hàng nào không phải lỗi — 0 hàng bị ảnh hưởng",
            "RETURNING trả về hàng vừa thay đổi; excluded là hàng định thêm trong UPSERT",
          ],
          why: `Đọc dữ liệu mới là một nửa công việc. Mỗi lần bạn đăng ký tài khoản, đánh dấu hoàn thành bài học hay lưu ghi chú, ứng dụng phải **ghi** vào database. Ghi sai nguy hiểm hơn đọc sai: một câu \`UPDATE\` quên \`WHERE\` có thể sửa toàn bộ bảng chỉ trong một giây.`,
          what: `Bốn nhóm lệnh thay đổi dữ liệu (DML):

| Lệnh | Việc làm | Chọn hàng bằng |
|---|---|---|
| \`INSERT\` | thêm hàng mới | — |
| \`UPDATE\` | sửa giá trị hàng đang có | \`WHERE\` |
| \`DELETE\` | xóa hàng | \`WHERE\` |
| \`INSERT … ON CONFLICT\` | thêm, hoặc xử lý khi trùng khóa (UPSERT) | ràng buộc UNIQUE / PRIMARY KEY |

- Cột không được ghi trong \`INSERT\` nhận giá trị **DEFAULT**; không có DEFAULT thì là **NULL**.
- \`UPDATE\`/\`DELETE\` chỉ tác động lên hàng có điều kiện \`WHERE\` là **TRUE** — hàng có điều kiện NULL không bị đụng tới.
- \`RETURNING\` (PostgreSQL, SQLite ≥ 3.35) trả về dữ liệu của chính các hàng vừa thay đổi.
- \`ON CONFLICT\` chỉ xử lý **trùng khóa**; vi phạm \`NOT NULL\`, \`CHECK\`, khóa ngoại vẫn báo lỗi.`,
          how: `~~~sql
-- Bảng kho: stock(sku PRIMARY KEY, name NOT NULL, qty NOT NULL DEFAULT 0 CHECK (qty >= 0), price)

-- 1) INSERT: luôn ghi rõ cột; qty lấy DEFAULT 0, price là NULL
INSERT INTO stock(sku, name) VALUES ('A1', 'Bút');

-- 2) UPDATE: SET dùng được giá trị cũ; WHERE chọn hàng
UPDATE stock SET qty = qty + 10 WHERE sku = 'A1';

-- 3) DELETE: chạy thử điều kiện bằng SELECT trước khi xóa
SELECT * FROM stock WHERE qty = 0;
DELETE FROM stock WHERE qty = 0;

-- 4) RETURNING: lấy id vừa sinh (bảng notes có id serial)
INSERT INTO notes(body) VALUES ('Ôn lại JOIN') RETURNING id;

-- 5) UPSERT: có rồi thì cộng dồn, chưa có thì thêm
INSERT INTO stock(sku, name, qty) VALUES ('A1', 'Bút', 5), ('A9', 'Ghim', 7)
ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + excluded.qty;
~~~

Trong \`DO UPDATE\`: \`excluded.qty\` là số lượng **định thêm**, \`stock.qty\` là số lượng **đang có**. PostgreSQL bắt buộc ghi conflict target \`(sku)\` khi dùng \`DO UPDATE\`.`,
          visualExample: `~~~text
 UPSERT  INSERT … VALUES ('A1',5), ('A9',7) ON CONFLICT (sku) DO UPDATE …

   hàng định thêm        đã có sku này?        kết quả
   ('A1', 5)      ──►    có  (qty = 10)  ──►   UPDATE: 10 + 5 = 15
   ('A9', 7)      ──►    chưa            ──►   INSERT: 7

 UPDATE stock SET price = price * 2 WHERE price < 10;
   A1  price 5     → 5 < 10 là TRUE   → sửa thành 10
   A2  price 12    → FALSE            → giữ 12
   A3  price NULL  → NULL (không biết) → giữ NULL
~~~`,
          realExample: `Bảng \`LessonProgress\` của Nova có ràng buộc duy nhất \`(userId, lessonId)\`. Khi bạn mở một bài, ứng dụng cần "**có rồi thì cập nhật, chưa có thì tạo**" — đúng ý tưởng UPSERT. Với Prisma có thể viết:

~~~ts
prisma.lessonProgress.upsert({
  where: { userId_lessonId: { userId, lessonId } },
  create: { userId, lessonId, status: "IN_PROGRESS" },
  update: { lastVisitedAt: new Date() },
});
~~~

Viết bằng SQL thuần, ý tưởng này tương ứng với \`INSERT … ON CONFLICT (user_id, lesson_id) DO UPDATE\` — một câu lệnh thay vì "SELECT kiểm tra rồi mới INSERT" (hai câu, dễ đụng độ khi nhiều yêu cầu đến cùng lúc).`,
          summary: `- \`INSERT INTO t(c1, c2) VALUES (…)\` — luôn ghi cột; cột bỏ qua nhận DEFAULT hoặc NULL.
- \`UPDATE … SET … WHERE …\`, \`DELETE FROM … WHERE …\` — thiếu WHERE là cả bảng; điều kiện NULL không chọn hàng.
- Không khớp hàng nào không phải lỗi: tự kiểm tra số hàng nếu nghiệp vụ cần.
- \`RETURNING\` lấy lại hàng vừa thay đổi (id vừa sinh, giá trị trước khi xóa).
- \`ON CONFLICT DO NOTHING / DO UPDATE\` chỉ xử lý trùng khóa; dùng \`excluded.cot\` cho giá trị định thêm.`,
          checklist: [
            "Mình luôn ghi danh sách cột khi INSERT",
            "Mình chạy thử điều kiện bằng SELECT trước khi UPDATE/DELETE",
            "Mình lấy được id vừa tạo bằng RETURNING",
            "Mình viết được UPSERT cộng dồn bằng excluded",
          ],
          tags: ["sql", "dml", "database"],
          flashcards: [
            ["Cột không được ghi trong INSERT nhận giá trị gì?", "Giá trị DEFAULT đã khai báo; nếu không có DEFAULT thì là NULL."],
            ["UPDATE không có WHERE thì sao?", "Sửa TẤT CẢ các hàng trong bảng."],
            ["UPDATE không khớp hàng nào có báo lỗi không?", "Không. Lệnh thành công với 0 hàng bị ảnh hưởng."],
            ["Lấy id vừa INSERT trong PostgreSQL?", "INSERT … RETURNING id;"],
            ["Trong ON CONFLICT DO UPDATE, excluded là gì?", "Hàng định thêm vào (bị gạt ra vì trùng khóa); tên bảng trỏ tới hàng đang có."],
            ["ON CONFLICT DO NOTHING có bỏ qua lỗi CHECK không?", "Không. ON CONFLICT chỉ xử lý xung đột khóa duy nhất."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "stock có qty NOT NULL DEFAULT 0 và price không có DEFAULT. Kết quả trên PostgreSQL?", code: "INSERT INTO stock(sku, name) VALUES ('A1','Bút');\nSELECT sku, qty, price IS NULL FROM stock;", options: ["A1|0|t", "A1|NULL|t", "A1|0|f", "Lỗi vì thiếu qty"], answer: 0, explanation: "qty nhận DEFAULT 0; price không có DEFAULT nên là NULL.", topic: "INSERT" },
            { type: "PREDICT_OUTPUT", prompt: "Kho có A1 giá 5, A2 giá 12, A3 chưa có giá (NULL). Kết quả sau lệnh UPDATE?", code: "UPDATE stock SET price = price * 2 WHERE price < 10;\nSELECT sku, price FROM stock ORDER BY sku;", options: ["A1|10, A2|12, A3|NULL", "A1|10, A2|12, A3|0", "A1|10, A2|24, A3|NULL", "A1|5, A2|12, A3|NULL"], answer: 0, explanation: "Chỉ A1 có điều kiện TRUE. A3 có price NULL nên điều kiện là NULL, không bị sửa.", topic: "UPDATE" },
            { type: "TRUE_FALSE", prompt: "Câu UPDATE có WHERE không khớp hàng nào sẽ bị database báo lỗi.", answer: 1, explanation: "Sai. Lệnh vẫn thành công, chỉ là 0 hàng bị ảnh hưởng.", topic: "UPDATE" },
            { type: "SCENARIO", prompt: "Bạn định giảm giá một sản phẩm nhưng lỡ chạy UPDATE stock SET price = 1; (không có WHERE). Điều gì xảy ra?", options: ["Chỉ hàng đầu tiên bị sửa", "Mọi hàng trong bảng bị đổi giá thành 1", "Database báo lỗi vì thiếu WHERE", "Không hàng nào bị sửa"], answer: 1, explanation: "Thiếu WHERE thì UPDATE áp dụng cho toàn bộ bảng. Hãy chạy thử điều kiện bằng SELECT và đặt thay đổi lớn trong transaction.", topic: "UPDATE" },
            { type: "PREDICT_OUTPUT", prompt: "Kho đang có A1 tồn 10, chưa có A9. Kết quả sau câu UPSERT?", code: "INSERT INTO stock(sku, name, qty) VALUES ('A1','Bút',5), ('A9','Ghim',7)\nON CONFLICT (sku) DO UPDATE SET qty = stock.qty + excluded.qty;\nSELECT sku, qty FROM stock WHERE sku IN ('A1','A9') ORDER BY sku;", options: ["A1|15, A9|7", "A1|5, A9|7", "A1|10, A9|7", "Lỗi duplicate key"], answer: 0, explanation: "A1 trùng khóa nên cộng 10 + 5; A9 chưa có nên được thêm.", topic: "UPSERT" },
            { type: "MCQ", prompt: "Ứng dụng tạo đơn hàng và cần ngay id của đơn để thêm chi tiết. Nhiều người đặt hàng cùng lúc. Cách lấy id đúng?", options: ["SELECT max(id) FROM orders sau khi INSERT", "INSERT … RETURNING id", "SELECT count(*) FROM orders", "Tự đoán id ở phía ứng dụng"], answer: 1, explanation: "RETURNING trả đúng id của hàng vừa thêm; max(id) có thể là đơn của người khác.", topic: "RETURNING" },
            { type: "FILL_BLANK", prompt: "INSERT … ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + ____.qty; (giá trị định thêm)", answer: ["excluded"], explanation: "Bảng đặc biệt excluded chứa hàng định thêm vào.", topic: "UPSERT" },
          ],
        },
        {
          slug: "gom-nhom-group-by",
          title: "Hàm gộp, GROUP BY & HAVING",
          estMinutes: 14,
          difficulty: "MEDIUM",
          prerequisites: ["where-orderby-join"],
          objectives: [
            "Dùng count, sum, avg, max, min và hiểu cách chúng xử lý NULL",
            "Thống kê theo nhóm bằng GROUP BY",
            "Lọc nhóm bằng HAVING và phân biệt với WHERE",
          ],
          keyPoints: [
            "count(*) đếm hàng, count(cot) bỏ qua NULL",
            "sum/avg chỉ tính giá trị khác NULL; sum của tập rỗng là NULL",
            "Cột trong SELECT phải nằm trong GROUP BY hoặc trong hàm gộp",
            "WHERE lọc hàng TRƯỚC khi gộp, HAVING lọc nhóm SAU khi gộp",
          ],
          why: `Dashboard nào cũng có những con số tổng hợp: "đã học bao nhiêu bài", "điểm trung bình", "số câu sai theo chủ đề". Thay vì tải hết dữ liệu về rồi tự cộng, bạn để database **gộp** — nhanh hơn và ít lỗi hơn. Nhưng gộp có vài cái bẫy với NULL mà người mới hay vấp.`,
          what: `**Hàm gộp** biến nhiều hàng thành một giá trị:

| Hàm | Ý nghĩa | Với NULL |
|---|---|---|
| \`count(*)\` | đếm hàng | đếm cả hàng có NULL |
| \`count(cot)\` | đếm giá trị | bỏ qua NULL |
| \`sum\`, \`avg\` | tổng, trung bình | bỏ qua NULL; tập rỗng → NULL |
| \`max\`, \`min\` | lớn nhất, nhỏ nhất | bỏ qua NULL |

- **GROUP BY** chia hàng thành nhóm theo giá trị cột; hàm gộp tính riêng cho từng nhóm. Các hàng NULL ở cột nhóm rơi vào cùng một nhóm.
- **HAVING** lọc các nhóm sau khi gộp (được dùng hàm gộp). **WHERE** lọc từng hàng trước khi gộp (không được dùng hàm gộp).
- Thứ tự xử lý: \`FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY\`.`,
          how: `~~~sql
-- sales(id, region, rep, amount)
-- Bắc: 100, 50, NULL · Nam: 70, 30 · chưa rõ vùng (NULL): 20, NULL

SELECT count(*), count(amount), sum(amount) FROM sales;
-- 7 | 5 | 270   (2 đơn chưa có giá trị không được đếm, không được cộng)

SELECT region, count(*), sum(amount)
FROM sales
GROUP BY region
ORDER BY region NULLS LAST;
-- Bắc | 3 | 150
-- Nam | 2 | 100
-- NULL| 2 | 20

SELECT region, sum(amount)
FROM sales
WHERE region IS NOT NULL      -- lọc HÀNG trước khi gộp
GROUP BY region
HAVING sum(amount) >= 100     -- lọc NHÓM sau khi gộp
ORDER BY sum(amount) DESC;

-- Tập rỗng: dùng COALESCE để hiện 0
SELECT coalesce(sum(amount), 0) FROM sales WHERE amount > 1000;  -- 0
~~~`,
          visualExample: `~~~text
 sales (7 hàng)                 GROUP BY region            HAVING sum > 90
 ┌───────┬────────┐            ┌───────┬─────┬─────┐     ┌───────┬─────┐
 │ Bắc   │ 100    │──┐         │ vùng  │ cnt │ sum │     │ Bắc   │ 150 │
 │ Bắc   │ 50     │──┼──►      │ Bắc   │  3  │ 150 │ ──► │ Nam   │ 100 │
 │ Bắc   │ NULL   │──┘         │ Nam   │  2  │ 100 │     └───────┴─────┘
 │ Nam   │ 70,30  │─────►      │ NULL  │  2  │  20 │  ✗ bị loại (20 ≤ 90)
 │ NULL  │ 20,NULL│─────►      └───────┴─────┴─────┘
 └───────┴────────┘
~~~`,
          realExample: `Muốn biết bạn có bao nhiêu bài ở mỗi trạng thái (đang học, đã qua, cần ôn…) trong bảng \`LessonProgress\`, với Prisma có thể viết:

~~~ts
prisma.lessonProgress.groupBy({
  by: ["status"],
  where: { userId },
  _count: { _all: true },
});
~~~

Về mặt SQL, đây là một truy vấn \`SELECT status, count(*) … WHERE user_id = … GROUP BY status\`: \`WHERE\` chọn tiến độ của bạn trước, rồi mới gom theo trạng thái.`,
          summary: `- \`count(*)\` đếm hàng; \`count(cot)\`, \`sum\`, \`avg\`, \`max\`, \`min\` bỏ qua NULL.
- Tập rỗng: \`count\` = 0 nhưng \`sum\` = NULL → \`COALESCE(sum(x), 0)\`.
- Không dùng hàm gộp trong \`WHERE\`; dùng \`HAVING\` hoặc subquery.
- Cột trong \`SELECT\` phải nằm trong \`GROUP BY\` hoặc trong hàm gộp (PostgreSQL báo lỗi; SQLite cho chạy nhưng lấy giá trị từ hàng tùy ý).
- Điều kiện trên từng hàng → \`WHERE\`; điều kiện trên tổng nhóm → \`HAVING\`.`,
          checklist: [
            "Mình phân biệt được count(*) và count(cot)",
            "Mình biết sum của tập rỗng là NULL và dùng COALESCE",
            "Mình viết được thống kê theo nhóm bằng GROUP BY",
            "Mình chọn đúng WHERE hay HAVING cho một điều kiện",
          ],
          tags: ["sql", "group-by", "aggregate", "database"],
          flashcards: [
            ["count(*) khác count(cot) thế nào?", "count(*) đếm mọi hàng; count(cot) chỉ đếm các hàng mà cột đó khác NULL."],
            ["sum của tập không có hàng nào?", "NULL (không phải 0). Dùng COALESCE(sum(x), 0)."],
            ["avg có tính hàng NULL là 0 không?", "Không. avg chỉ chia cho số giá trị khác NULL."],
            ["WHERE khác HAVING?", "WHERE lọc hàng trước khi gộp; HAVING lọc nhóm sau khi gộp và được dùng hàm gộp."],
            ["Vì sao WHERE amount = max(amount) bị lỗi?", "WHERE chạy trước khi tính hàm gộp. Dùng subquery: WHERE amount = (SELECT max(amount) FROM …)."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "Cột amount của 7 hàng gồm 100, 50, NULL, 70, 30, 20, NULL. Kết quả?", code: "SELECT count(*), count(amount), sum(amount) FROM sales;", options: ["7|7|270", "7|5|270", "5|5|270", "7|5|NULL"], answer: 1, explanation: "count(*) đếm 7 hàng; count(amount) bỏ 2 NULL; sum cộng các giá trị khác NULL = 270.", topic: "Hàm gộp" },
            { type: "MCQ", prompt: "Cùng dữ liệu trên (5 giá trị khác NULL, tổng 270). avg(amount) bằng?", options: ["270 / 7 ≈ 38.6", "270 / 5 = 54", "NULL vì có NULL", "0"], answer: 1, explanation: "avg chỉ tính trên giá trị khác NULL: 270 / 5 = 54.", topic: "Hàm gộp" },
            { type: "PREDICT_OUTPUT", prompt: "Không có đơn nào trên 1000. Kết quả trên PostgreSQL?", code: "SELECT count(*), sum(amount) IS NULL, coalesce(sum(amount), 0)\nFROM sales WHERE amount > 1000;", options: ["0|t|0", "0|f|0", "NULL|t|0", "Không có hàng nào"], answer: 0, explanation: "Truy vấn gộp không GROUP BY vẫn trả một hàng: count = 0, sum = NULL, COALESCE đổi thành 0.", topic: "Hàm gộp" },
            { type: "PREDICT_OUTPUT", prompt: "Bắc có các đơn 100, 50, NULL; Nam 70, 30; vùng NULL có 20 và NULL. Kết quả trên PostgreSQL?", code: "SELECT region, count(*), sum(amount) FROM sales\nGROUP BY region ORDER BY region NULLS LAST;", options: ["Bắc|3|150, Nam|2|100, NULL|2|20", "Bắc|2|150, Nam|2|100, NULL|1|20", "Bắc|3|150, Nam|2|100", "Bắc|150, Nam|100, NULL|20"], answer: 0, explanation: "Mỗi vùng thành một nhóm; hai hàng vùng NULL gom chung một nhóm; count(*) đếm cả hàng amount NULL.", topic: "GROUP BY" },
            { type: "CODE_READING", prompt: "Câu sau chạy được trên SQLite nhưng lỗi trên PostgreSQL. Vì sao?", code: "SELECT region, rep, sum(amount) FROM sales GROUP BY region;", options: ["sum không dùng được với GROUP BY", "rep không nằm trong GROUP BY và không nằm trong hàm gộp", "Phải có ORDER BY", "region phải là khóa chính"], answer: 1, explanation: "Mỗi vùng có nhiều rep nên không có một giá trị duy nhất. PostgreSQL báo lỗi; SQLite lấy rep từ một hàng tùy ý.", topic: "GROUP BY" },
            { type: "PREDICT_OUTPUT", prompt: "Lọc từng đơn trên 60 bằng WHERE trước khi gộp (Bắc: 100, 50; Nam: 70, 30; vùng NULL: 20). Kết quả?", code: "SELECT region, sum(amount) FROM sales WHERE amount > 60\nGROUP BY region ORDER BY region;", options: ["Bắc|150, Nam|100", "Bắc|100, Nam|70", "Bắc|100", "Nam|70"], answer: 1, explanation: "WHERE bỏ các đơn ≤ 60 trước khi cộng. So sánh: HAVING sum(amount) > 90 sẽ cho Bắc|150, Nam|100.", topic: "HAVING" },
            { type: "FILL_BLANK", prompt: "Điều kiện dùng hàm gộp như sum(amount) > 90 phải đặt trong mệnh đề ____.", answer: ["having"], explanation: "WHERE chạy trước khi gộp; HAVING lọc nhóm sau khi gộp.", topic: "HAVING" },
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
