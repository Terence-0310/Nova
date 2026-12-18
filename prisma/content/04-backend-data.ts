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
    {
      slug: "sql-c3",
      title: "Transaction nâng cao",
      lessons: [
        {
          slug: "transaction-nang-cao",
          title: "SAVEPOINT, mức cô lập & transaction trên SQLite",
          estMinutes: 18,
          difficulty: "HARD",
          prerequisites: ["them-sua-xoa-du-lieu"],
          objectives: [
            "Dùng SAVEPOINT / ROLLBACK TO / RELEASE để hủy một phần transaction",
            "Cứu một transaction PostgreSQL đang bị lỗi bằng savepoint",
            "Dự đoán kết quả SELECT của hai phiên ở READ COMMITTED và REPEATABLE READ",
            "So sánh cách SQLite và PostgreSQL xử lý lỗi ràng buộc trong transaction",
          ],
          keyPoints: [
            "ROLLBACK TO chỉ quay về mốc — transaction vẫn mở, vẫn phải COMMIT",
            "PostgreSQL: một lệnh lỗi làm cả transaction bị hủy, trừ khi quay về savepoint",
            "Mức mặc định của PostgreSQL là READ COMMITTED; REPEATABLE READ giữ một snapshot cho cả transaction",
            "SQLite: lỗi ràng buộc chỉ hủy câu lệnh lỗi; BEGIN không lồng nhau, dùng SAVEPOINT để lồng",
          ],
          why: `Ở bài trước, bạn đã ghi dữ liệu bằng \`INSERT\`/\`UPDATE\`/\`DELETE\`. Trong ứng dụng thật, một thao tác nghiệp vụ thường gồm **nhiều** câu lệnh: tạo đơn hàng, trừ tồn kho, ghi lịch sử thanh toán. Transaction gói chúng lại để "hoặc xong hết, hoặc không có gì".

Nhưng chỉ có \`BEGIN\`/\`COMMIT\`/\`ROLLBACK\` thì còn thiếu ba câu trả lời:
- Muốn bỏ **một phần** việc đã làm mà vẫn giữ phần còn lại thì sao?
- Hai người cùng đọc và sửa một dòng **cùng lúc** thì mỗi người thấy gì?
- Cùng một đoạn SQL, chạy trên PostgreSQL và SQLite có cho kết quả giống nhau không? (Không — bài này chỉ ra chỗ khác.)`,
          what: `**1. Savepoint (PostgreSQL và SQLite)** — một mốc đặt *bên trong* transaction.

| Lệnh | Tác dụng |
|---|---|
| \`SAVEPOINT ten\` | đặt mốc |
| \`ROLLBACK TO SAVEPOINT ten\` | hủy mọi thứ làm **sau** mốc; mốc vẫn còn, quay về được nhiều lần |
| \`RELEASE SAVEPOINT ten\` | bỏ mốc, **giữ** thay đổi |

- PostgreSQL chỉ cho đặt savepoint khi đang trong \`BEGIN … COMMIT\`; gọi ngoài transaction sẽ báo lỗi.
- Trong PostgreSQL, khi một lệnh trong transaction bị lỗi, transaction chuyển sang trạng thái **aborted**: mọi lệnh sau đều bị từ chối cho tới khi \`ROLLBACK\` cả transaction, hoặc \`ROLLBACK TO\` một savepoint đặt trước lỗi.

**2. Mức cô lập (isolation level) trong PostgreSQL 18**

| Mức | Hai SELECT giống nhau trong cùng transaction |
|---|---|
| \`READ COMMITTED\` (**mặc định**) | có thể khác nhau — mỗi câu lệnh thấy dữ liệu đã commit tính tới lúc câu lệnh đó bắt đầu |
| \`REPEATABLE READ\` | luôn giống nhau — cả transaction dùng một snapshot; PostgreSQL cũng không để lộ hàng mới (phantom) |
| \`SERIALIZABLE\` | chặt nhất — như thể các transaction chạy lần lượt |

- PostgreSQL nhận cú pháp \`READ UNCOMMITTED\` nhưng xử lý như \`READ COMMITTED\`: **không** đọc được dữ liệu chưa commit.
- Ở \`REPEATABLE READ\`/\`SERIALIZABLE\`, PostgreSQL có thể từ chối với lỗi *serialization failure* (SQLSTATE \`40001\`). Ứng dụng phải **chạy lại cả transaction**.
- Đặt mức cô lập ngay khi mở transaction; sau câu truy vấn đầu tiên thì không đổi được nữa.

**3. Transaction trên SQLite 3**

- Lệnh ghi không nằm trong \`BEGIN\` vẫn chạy trong một transaction tự động và **tự commit** khi lệnh xong.
- \`BEGIN\` không lồng nhau: gọi \`BEGIN\` lần hai khi đang trong transaction sẽ báo lỗi. Muốn lồng thì dùng \`SAVEPOINT\`; savepoint ngoài cùng (không có \`BEGIN\`) đóng vai trò mở transaction, \`RELEASE\` nó là commit.
- Lỗi ràng buộc (cách xử lý mặc định ABORT) chỉ hủy **câu lệnh lỗi**; các câu trước vẫn còn và transaction chạy tiếp — **khác PostgreSQL**.`,
          how: `~~~sql
-- PostgreSQL 18 — bảng orders(id int PRIMARY KEY, item text NOT NULL)

-- 1) Bỏ món quà tặng, giữ phần còn lại
BEGIN;
INSERT INTO orders VALUES (101, 'Laptop');
SAVEPOINT before_gift;
INSERT INTO orders VALUES (102, 'Quà tặng');
ROLLBACK TO SAVEPOINT before_gift;   -- hủy đơn 102
INSERT INTO orders VALUES (103, 'Chuột');
COMMIT;
SELECT id FROM orders ORDER BY id;   -- 101, 103

-- 2) Nhập lô: bọc từng bản ghi bằng savepoint để một dòng lỗi không làm hỏng cả lô
BEGIN;
SAVEPOINT row_1;
INSERT INTO orders VALUES (104, 'Bàn phím');
RELEASE SAVEPOINT row_1;             -- thành công: bỏ mốc, giữ dữ liệu
SAVEPOINT row_2;
INSERT INTO orders VALUES (104, 'Trùng id');  -- lỗi trùng khóa → transaction aborted
ROLLBACK TO SAVEPOINT row_2;         -- chỉ bỏ dòng lỗi, transaction chạy tiếp
COMMIT;

-- 3) Báo cáo cần số liệu nhất quán từ đầu tới cuối
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM orders;
SELECT sum(...) FROM ...;            -- cùng snapshot với câu trên
COMMIT;
~~~

Ở mức \`REPEATABLE READ\`, nếu PostgreSQL báo *could not serialize access…*, hãy \`ROLLBACK\` rồi chạy lại **toàn bộ** transaction từ đầu (không chỉ câu bị lỗi).`,
          visualExample: `~~~text
 Hai phiên cùng đọc dòng id = 1 (v = 10). Phiên B sửa thành 20 và tự commit ở giữa.

   thời gian   Phiên A (READ COMMITTED)      Phiên A (REPEATABLE READ)     Phiên B
   ─────────   ─────────────────────────     ─────────────────────────     ─────────────────────
      t1       BEGIN; SELECT v  → 10         BEGIN; SELECT v  → 10
      t2                                                                   UPDATE t SET v = 20
      t3       SELECT v         → 20         SELECT v         → 10
      t4       COMMIT                        COMMIT; SELECT v → 20

 Cùng chuỗi lệnh, hai hệ quản trị:
   BEGIN; INSERT (1); INSERT (1) ← lỗi trùng khóa; INSERT (2); COMMIT;
   PostgreSQL : lỗi → transaction aborted → COMMIT thực chất là ROLLBACK → bảng rỗng
   SQLite     : chỉ câu lỗi bị hủy        → COMMIT ghi 1 và 2
~~~`,
          realExample: `Nova Academy dùng PostgreSQL với mức mặc định \`READ COMMITTED\`. Khi bạn nộp bài quiz, server cần: ghi lượt làm bài, ghi từng câu trả lời, cập nhật điểm cao nhất của bài học và cộng XP. Gói các bước này vào một transaction (với Prisma là \`prisma.$transaction(...)\`) bảo đảm không có trạng thái "đã cộng XP mà chưa lưu bài làm".

Nếu sau này cần một báo cáo thống kê đọc nhiều bảng và các con số phải khớp nhau tuyệt đối, có thể mở transaction ở \`REPEATABLE READ\` — kèm vòng lặp thử lại khi gặp lỗi \`40001\`.

Ở phía ứng dụng di động (Flutter/Android) thường dùng SQLite: hãy nhớ một lỗi ràng buộc **không** tự hủy cả transaction như trên PostgreSQL. Nếu nghiệp vụ là "lỗi một dòng thì bỏ cả lô", code phải tự \`ROLLBACK\` khi bắt được lỗi.`,
          summary: `- \`SAVEPOINT\` đặt mốc; \`ROLLBACK TO\` hủy phần sau mốc (mốc vẫn còn, transaction vẫn mở); \`RELEASE\` bỏ mốc, giữ thay đổi.
- PostgreSQL: lệnh lỗi → transaction aborted; chỉ \`ROLLBACK\` cả transaction hoặc \`ROLLBACK TO\` savepoint mới chạy tiếp được.
- PostgreSQL mặc định \`READ COMMITTED\` (mỗi câu lệnh một snapshot). \`REPEATABLE READ\` dùng một snapshot cho cả transaction và cần logic thử lại khi gặp SQLSTATE 40001.
- \`READ UNCOMMITTED\` trên PostgreSQL vẫn không đọc được dữ liệu chưa commit.
- SQLite: lệnh lẻ tự commit; \`BEGIN\` không lồng nhau; lỗi ràng buộc chỉ hủy câu lệnh lỗi.`,
          checklist: [
            "Mình dùng được SAVEPOINT / ROLLBACK TO để bỏ một phần transaction",
            "Mình giải thích được vì sao PostgreSQL từ chối mọi lệnh sau khi có lỗi",
            "Mình dự đoán đúng hai SELECT ở READ COMMITTED và REPEATABLE READ",
            "Mình biết SQLite xử lý lỗi ràng buộc khác PostgreSQL ở chỗ nào",
          ],
          tags: ["sql", "transaction", "postgresql", "sqlite", "database"],
          flashcards: [
            ["ROLLBACK TO SAVEPOINT có kết thúc transaction không?", "Không. Chỉ hủy phần sau mốc; transaction vẫn mở cho tới COMMIT hoặc ROLLBACK."],
            ["RELEASE SAVEPOINT làm gì?", "Bỏ mốc nhưng giữ nguyên các thay đổi đã làm sau mốc."],
            ["PostgreSQL: lệnh trong transaction bị lỗi thì sao?", "Transaction vào trạng thái aborted; mọi lệnh sau bị từ chối cho tới ROLLBACK hoặc ROLLBACK TO một savepoint đặt trước lỗi."],
            ["Mức cô lập mặc định của PostgreSQL?", "READ COMMITTED (đổi được bằng tham số default_transaction_isolation)."],
            ["READ COMMITTED khác REPEATABLE READ ở đâu?", "READ COMMITTED: mỗi câu lệnh một snapshot mới. REPEATABLE READ: một snapshot cho cả transaction."],
            ["Gặp SQLSTATE 40001 thì ứng dụng làm gì?", "ROLLBACK rồi chạy lại toàn bộ transaction."],
            ["SQLite: lỗi UNIQUE giữa transaction thì sao?", "Chỉ câu lệnh lỗi bị hủy; các câu trước vẫn còn và transaction chạy tiếp."],
            ["Lồng transaction trong SQLite bằng gì?", "SAVEPOINT / RELEASE. BEGIN lần hai khi đang trong transaction sẽ báo lỗi."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "PostgreSQL, bảng orders(id int PRIMARY KEY, item text NOT NULL) đang rỗng. Kết quả SELECT?", code: "BEGIN;\nINSERT INTO orders VALUES (101, 'Laptop');\nSAVEPOINT before_gift;\nINSERT INTO orders VALUES (102, 'Quà tặng');\nROLLBACK TO SAVEPOINT before_gift;\nINSERT INTO orders VALUES (103, 'Chuột');\nCOMMIT;\nSELECT id FROM orders ORDER BY id;", options: ["101, 103", "101, 102, 103", "103", "Không có hàng nào"], answer: 0, explanation: "ROLLBACK TO chỉ hủy đơn 102 (làm sau mốc). Đơn 101 trước mốc và 103 sau khi quay lại đều được commit.", topic: "SAVEPOINT" },
            { type: "PREDICT_OUTPUT", prompt: "PostgreSQL, bảng t(x int) đang rỗng. Kết quả SELECT (vẫn trong transaction)?", code: "BEGIN;\nINSERT INTO t VALUES (1);\nSAVEPOINT s;\nINSERT INTO t VALUES (2);\nROLLBACK TO s;\nINSERT INTO t VALUES (3);\nROLLBACK TO s;\nSELECT x FROM t ORDER BY x;", options: ["1", "1, 3", "1, 2, 3", "Lỗi: savepoint s không còn tồn tại"], answer: 0, explanation: "Sau ROLLBACK TO, mốc s vẫn còn nên quay về nó lần hai được; cả 2 và 3 đều bị hủy.", topic: "SAVEPOINT" },
            { type: "PREDICT_OUTPUT", prompt: "PostgreSQL, bảng t(x int PRIMARY KEY) đang rỗng. Bỏ qua lỗi ở dòng 3, kết quả SELECT cuối?", code: "BEGIN; INSERT INTO t VALUES (1); SAVEPOINT s;\nINSERT INTO t VALUES (1);   -- lỗi trùng khóa\nROLLBACK TO SAVEPOINT s;\nINSERT INTO t VALUES (2);\nCOMMIT;\nSELECT x FROM t ORDER BY x;", options: ["1, 2", "2", "Không có hàng nào", "1"], answer: 0, explanation: "Lỗi đưa transaction vào trạng thái aborted; ROLLBACK TO s gỡ lỗi mà vẫn giữ giá trị 1 đặt trước mốc, sau đó thêm 2 và commit.", topic: "SAVEPOINT" },
            { type: "PREDICT_OUTPUT", prompt: "Cùng chuỗi lệnh nhưng KHÔNG có savepoint, chạy trên PostgreSQL. Kết quả?", code: "BEGIN; INSERT INTO t VALUES (1);\nINSERT INTO t VALUES (1);   -- lỗi trùng khóa\nCOMMIT;\nSELECT count(*) FROM t;", options: ["0", "1", "2", "Lỗi ở câu SELECT"], answer: 0, explanation: "Transaction đã aborted nên COMMIT thực chất là ROLLBACK — cả lệnh INSERT đầu tiên cũng không được ghi.", topic: "PostgreSQL vs SQLite" },
            { type: "PREDICT_OUTPUT", prompt: "Chạy trên SQLite 3, bảng t(x int PRIMARY KEY) đang rỗng. Kết quả SELECT cuối?", code: "BEGIN; INSERT INTO t VALUES (1);\nINSERT INTO t VALUES (1);   -- UNIQUE constraint failed\nINSERT INTO t VALUES (2); COMMIT;\nSELECT x FROM t ORDER BY x;", options: ["1, 2", "2", "Không có hàng nào", "1"], answer: 0, explanation: "SQLite (mặc định ABORT) chỉ hủy câu lệnh lỗi; transaction chạy tiếp nên 1 và 2 đều được commit — khác PostgreSQL.", topic: "PostgreSQL vs SQLite" },
            { type: "PREDICT_OUTPUT", prompt: "PostgreSQL, t có dòng (1, 10). Phiên A ở READ COMMITTED; giữa hai câu SELECT, phiên B chạy UPDATE t SET v = 20 WHERE id = 1 (tự commit). Câu SELECT thứ hai của A trả về?", code: "-- Phiên A\nBEGIN ISOLATION LEVEL READ COMMITTED;\nSELECT v FROM t WHERE id = 1;   -- 10\n-- (phiên B cập nhật và commit)\nSELECT v FROM t WHERE id = 1;   -- ?", options: ["20", "10", "Lỗi serialization failure", "NULL"], answer: 0, explanation: "Ở READ COMMITTED, mỗi câu lệnh thấy dữ liệu đã commit tính tới lúc nó bắt đầu, nên thấy giá trị mới 20.", topic: "Isolation level" },
            { type: "PREDICT_OUTPUT", prompt: "Cùng tình huống nhưng phiên A mở ở REPEATABLE READ. Câu SELECT thứ hai của A trả về?", code: "-- Phiên A\nBEGIN ISOLATION LEVEL REPEATABLE READ;\nSELECT v FROM t WHERE id = 1;   -- 10\n-- (phiên B cập nhật và commit)\nSELECT v FROM t WHERE id = 1;   -- ?", options: ["10", "20", "Lỗi serialization failure", "NULL"], answer: 0, explanation: "REPEATABLE READ dùng một snapshot cho cả transaction. A chỉ thấy 20 sau khi COMMIT và mở truy vấn mới.", topic: "Isolation level" },
            { type: "SCENARIO", prompt: "Phiên A (REPEATABLE READ) đã đọc dòng id = 1, sau đó phiên B sửa và commit dòng đó. Phiên A chạy UPDATE t SET v = v + 1 WHERE id = 1 và nhận lỗi \"could not serialize access due to concurrent update\". Ứng dụng nên làm gì?", options: ["ROLLBACK rồi chạy lại toàn bộ transaction", "Chạy lại riêng câu UPDATE trong transaction cũ", "COMMIT để giữ phần đã đọc", "Hạ xuống READ UNCOMMITTED để tránh lỗi"], answer: 0, explanation: "Lỗi serialization failure (SQLSTATE 40001) nghĩa là transaction phải được làm lại từ đầu với snapshot mới.", topic: "Isolation level" },
            { type: "TRUE_FALSE", prompt: "Trong PostgreSQL, mở transaction ở READ UNCOMMITTED cho phép đọc dữ liệu mà phiên khác chưa commit.", answer: 1, explanation: "Sai. PostgreSQL xử lý READ UNCOMMITTED như READ COMMITTED, nên không có dirty read.", topic: "Isolation level" },
            { type: "PREDICT_OUTPUT", prompt: "SQLite 3, bảng t(x int) đang rỗng, không có BEGIN. Kết quả SELECT?", code: "SAVEPOINT outer_sp;\nINSERT INTO t VALUES (1);\nSAVEPOINT inner_sp;\nINSERT INTO t VALUES (2);\nROLLBACK TO inner_sp;\nRELEASE outer_sp;\nSELECT x FROM t;", options: ["1", "1, 2", "2", "Không có hàng nào"], answer: 0, explanation: "ROLLBACK TO inner_sp bỏ giá trị 2; savepoint ngoài cùng đóng vai trò mở transaction nên RELEASE nó là commit giá trị 1.", topic: "SQLite" },
            { type: "FILL_BLANK", prompt: "Mức cô lập mặc định của PostgreSQL (cấu hình mặc định) là READ ____.", answer: ["committed"], explanation: "PostgreSQL mặc định READ COMMITTED.", topic: "Isolation level" },
          ],
        },
      ],
    },
    {
      slug: "sql-c4",
      title: "Truy vấn nâng cao & index",
      lessons: [
        {
          slug: "truy-van-con-cte",
          title: "Truy vấn con (subquery) & CTE",
          estMinutes: 18,
          difficulty: "MEDIUM",
          prerequisites: ["gom-nhom-group-by"],
          objectives: [
            "Dùng subquery vô hướng để so sánh với một giá trị tổng hợp",
            "Lọc bằng EXISTS / NOT EXISTS / IN và tránh bẫy NOT IN với NULL",
            "Chia truy vấn phức tạp thành các bước có tên bằng WITH (CTE)",
            "Duyệt dữ liệu dạng cây bằng WITH RECURSIVE",
          ],
          keyPoints: [
            "Subquery vô hướng trả về 0 hàng → NULL; nhiều hàng → PostgreSQL báo lỗi, SQLite lấy hàng đầu",
            "EXISTS/IN không làm nhân bản hàng như JOIN",
            "NOT IN gặp NULL trong subquery sẽ không trả hàng nào — dùng NOT EXISTS",
            "CTE chỉ sống trong một câu lệnh; CTE đệ quy cần điều kiện dừng",
          ],
          why: `Ở bài GROUP BY, bạn đã tính được tổng và trung bình. Nhưng câu hỏi thật thường có **hai bước**: "sản phẩm nào đắt hơn giá trung bình?", "học viên nào **chưa** làm bài quiz nào?", "bài này cần học những bài nào **trước** nó?".

Mỗi câu hỏi như vậy cần kết quả của một truy vấn để làm đầu vào cho truy vấn khác. Truy vấn con (subquery) và CTE (\`WITH\`) là hai cách viết điều đó — CTE giúp đọc từ trên xuống thay vì đọc từ trong ra ngoài.`,
          what: `**1. Subquery vô hướng** — một \`SELECT\` trong ngoặc trả về **một giá trị**, dùng được ở bất cứ đâu cần một giá trị.

| Subquery trả về | PostgreSQL 18 | SQLite 3 |
|---|---|---|
| đúng 1 hàng | giá trị đó | giá trị đó |
| 0 hàng | \`NULL\` | \`NULL\` |
| nhiều hàng | **lỗi** | lấy **hàng đầu tiên** |

Subquery **tương quan** nhắc tới cột của truy vấn ngoài (ví dụ \`p.id\`) và được tính lại cho từng hàng ngoài.

**2. Subquery như một tập: \`EXISTS\`, \`IN\`, \`NOT IN\`**
- \`EXISTS (…)\` chỉ hỏi "có ít nhất một hàng không" — cột trả về không quan trọng, nên hay viết \`EXISTS (SELECT 1 …)\`.
- Lọc bằng \`EXISTS\`/\`IN\` giữ mỗi hàng ngoài **nhiều nhất một lần**; \`JOIN\` thì lặp hàng theo số dòng khớp.
- **Bẫy:** \`x NOT IN (subquery)\` cho \`NULL\` (không phải TRUE) khi subquery có \`NULL\` mà không có giá trị bằng \`x\` → \`WHERE\` loại hết. Dùng \`NOT EXISTS\`, hoặc thêm \`WHERE cot IS NOT NULL\` trong subquery.

**3. CTE — mệnh đề \`WITH\`**
- \`WITH ten AS (SELECT …) SELECT … FROM ten\`: đặt tên cho một bước trung gian.
- Tên chỉ tồn tại **trong đúng câu lệnh đó**; câu sau gọi lại sẽ báo không có bảng.
- PostgreSQL thường tính một CTE **một lần** dù được tham chiếu nhiều lần.

**4. CTE đệ quy — \`WITH RECURSIVE\`**
- Dạng: *phần khởi đầu* \`UNION ALL\` *phần đệ quy* (phần đệ quy đọc lại chính CTE).
- Database lặp phần đệ quy chừng nào còn sinh được hàng mới → **phải có điều kiện dừng**.
- SQLite không cho dùng hàm gộp trong phần đệ quy.`,
          how: `~~~sql
-- products(id, name, price): pen 5, notebook 12, ruler 8, backpack 150
-- order_items(order_id, product_id): (10,1), (10,2), (11,1), (12,NULL)

-- 1) So với giá trị tổng hợp: đắt hơn trung bình (43.75)
SELECT name FROM products WHERE price > (SELECT avg(price) FROM products) ORDER BY id;
-- backpack

-- 2) Subquery tương quan: số lần đặt của từng sản phẩm
SELECT name, (SELECT count(*) FROM order_items oi WHERE oi.product_id = p.id)
FROM products p ORDER BY p.id;
-- pen|2, notebook|1, ruler|0, backpack|0

-- 3) "Chưa từng được đặt": dùng NOT EXISTS (an toàn với NULL)
SELECT name FROM products p
WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)
ORDER BY p.id;
-- ruler, backpack

-- 4) CTE: đặt tên cho bước trung gian
WITH cheap AS (SELECT * FROM products WHERE price < 10)
SELECT count(*), sum(price) FROM cheap;
-- 2|13
~~~

Bốn câu trên cho cùng kết quả trên PostgreSQL 18 và SQLite 3.`,
          visualExample: `~~~text
 Bẫy NOT IN — order_items.product_id = {1, 2, 1, NULL}

   sản phẩm   id NOT IN (1, 2, 1, NULL)            WHERE giữ lại?
   pen    1   1 = 1 → có trong tập → FALSE         không
   ruler  3   3 ≠ 1, 3 ≠ 2, 3 ≠ NULL → NULL (?)     không   ← tưởng là có!
   backpack   tương tự ruler → NULL                 không

   ⇒ SELECT count(*) … NOT IN (…)            = 0
   ⇒ NOT IN (… WHERE product_id IS NOT NULL) = 2
   ⇒ NOT EXISTS (…)                          → ruler, backpack

 WITH RECURSIVE — chuỗi bài tiên quyết của 'subquery'
   khởi đầu : 4 subquery  (depth 0)
   vòng 1   : 3 group-by  (depth 1)   ← bài có id = prereq_id của hàng vừa có
   vòng 2   : 2 join      (depth 2)
   vòng 3   : 1 select    (depth 3)   prereq_id = NULL → vòng sau không có hàng → dừng
~~~`,
          realExample: `Trang lộ trình của Nova cần biết **mọi** bài phải học trước một bài (trực tiếp lẫn gián tiếp). Với bảng \`lessons(id, name, prereq_id)\`, một câu CTE đệ quy làm được việc đó:

~~~sql
WITH RECURSIVE chain(id, name, prereq_id, depth) AS (
  SELECT id, name, prereq_id, 0 FROM lessons WHERE id = 4
  UNION ALL
  SELECT l.id, l.name, l.prereq_id, c.depth + 1
  FROM lessons l JOIN chain c ON l.id = c.prereq_id
)
SELECT depth, name FROM chain ORDER BY depth;
-- 0|subquery, 1|group-by, 2|join, 3|select
~~~

Còn câu "học viên nào chưa làm quiz nào?" là đúng mẫu \`NOT EXISTS\`. Nếu viết bằng \`NOT IN\` mà cột liên kết có thể NULL, báo cáo sẽ lặng lẽ trả về danh sách rỗng — một lỗi rất khó phát hiện.`,
          summary: `- Subquery vô hướng: 1 giá trị; 0 hàng → NULL; nhiều hàng → PostgreSQL lỗi, SQLite lấy hàng đầu.
- Subquery tương quan được tính lại cho từng hàng ngoài.
- \`EXISTS\`/\`IN\` lọc mà không nhân bản hàng; \`JOIN\` thì có.
- \`NOT IN\` + NULL trong subquery → 0 hàng. Ưu tiên \`NOT EXISTS\`.
- \`WITH\` đặt tên cho bước trung gian, chỉ trong một câu lệnh. \`WITH RECURSIVE\` = khởi đầu \`UNION ALL\` đệ quy, cần điều kiện dừng.`,
          checklist: [
            "Mình viết được subquery so với avg/max",
            "Mình giải thích được vì sao NOT IN có thể trả về 0 hàng",
            "Mình viết lại được truy vấn lồng thành WITH",
            "Mình viết được CTE đệ quy có điều kiện dừng",
          ],
          tags: ["sql", "subquery", "cte", "database"],
          flashcards: [
            ["Subquery vô hướng không trả hàng nào thì sao?", "Giá trị là NULL, không phải lỗi. Dùng COALESCE nếu cần 0."],
            ["Subquery vô hướng trả nhiều hàng?", "PostgreSQL báo lỗi; SQLite lấy hàng đầu tiên."],
            ["EXISTS kiểm tra điều gì?", "Subquery có ít nhất một hàng hay không; nội dung cột không quan trọng."],
            ["Vì sao NOT IN có thể trả về 0 hàng?", "Nếu subquery có NULL, x NOT IN (…) cho NULL thay vì TRUE với các giá trị không khớp."],
            ["IN (subquery) khác JOIN ở số hàng thế nào?", "IN giữ mỗi hàng ngoài nhiều nhất một lần; JOIN lặp theo số dòng khớp."],
            ["Tên CTE tồn tại bao lâu?", "Chỉ trong đúng câu lệnh có mệnh đề WITH."],
            ["Cấu trúc CTE đệ quy?", "Phần khởi đầu UNION ALL phần đệ quy (đọc lại chính CTE), kèm điều kiện dừng."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "products: pen 5, notebook 12, ruler 8, backpack 150. order_items có các product_id 1, 2, 1, NULL. Kết quả?", code: "SELECT name, (SELECT count(*) FROM order_items oi WHERE oi.product_id = p.id)\nFROM products p ORDER BY p.id;", options: ["pen|2, notebook|1, ruler|0, backpack|0", "pen|2, notebook|1", "pen|1, notebook|1, ruler|0, backpack|0", "pen|2, notebook|1, ruler|NULL, backpack|NULL"], answer: 0, explanation: "Subquery tương quan được tính cho từng sản phẩm; không có dòng khớp thì count(*) = 0 và sản phẩm vẫn xuất hiện.", topic: "Subquery vô hướng" },
            { type: "PREDICT_OUTPUT", prompt: "Cùng dữ liệu (giá trung bình 43.75). Kết quả?", code: "SELECT name FROM products WHERE price > (SELECT avg(price) FROM products) ORDER BY id;", options: ["backpack", "notebook, backpack", "pen, ruler", "Lỗi: không dùng được avg trong WHERE"], answer: 0, explanation: "Subquery tính avg một lần rồi dùng như hằng số; chỉ backpack (150) lớn hơn 43.75.", topic: "Subquery vô hướng" },
            { type: "PREDICT_OUTPUT", prompt: "Chạy trên SQLite 3 với cùng dữ liệu. Kết quả?", code: "SELECT (SELECT name FROM products ORDER BY id);", options: ["pen", "pen, notebook, ruler, backpack", "NULL", "Lỗi: subquery trả nhiều hàng"], answer: 0, explanation: "SQLite lấy hàng đầu tiên. Trên PostgreSQL, câu này báo lỗi more than one row returned by a subquery used as an expression.", topic: "Subquery vô hướng" },
            { type: "PREDICT_OUTPUT", prompt: "Không có sản phẩm id = 99. Kết quả?", code: "SELECT coalesce((SELECT price FROM products WHERE id = 99), 0);", options: ["0", "NULL", "Không có hàng nào", "Lỗi: subquery không trả hàng"], answer: 0, explanation: "Subquery không có hàng nào cho NULL; coalesce đổi thành 0.", topic: "Subquery vô hướng" },
            { type: "PREDICT_OUTPUT", prompt: "Cùng dữ liệu. Những sản phẩm nào được trả về?", code: "SELECT name FROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)\nORDER BY p.id;", options: ["ruler, backpack", "pen, notebook", "ruler", "Không có hàng nào"], answer: 0, explanation: "pen và notebook có dòng đặt hàng; ruler và backpack không có nên NOT EXISTS đúng.", topic: "EXISTS / IN" },
            { type: "PREDICT_OUTPUT", prompt: "order_items có một dòng product_id NULL. Kết quả?", code: "SELECT count(*) FROM products WHERE id NOT IN (SELECT product_id FROM order_items);", options: ["0", "2", "1", "Lỗi vì subquery có NULL"], answer: 0, explanation: "Với ruler và backpack, NOT IN cho NULL (không phải TRUE) nên không hàng nào qua WHERE. NOT EXISTS hoặc lọc IS NOT NULL sẽ cho 2.", topic: "EXISTS / IN" },
            { type: "MCQ", prompt: "A: SELECT count(*) FROM products WHERE id IN (SELECT product_id FROM order_items);  B: SELECT count(*) FROM products p JOIN order_items oi ON oi.product_id = p.id;  Kết quả lần lượt?", options: ["A = 2, B = 3", "A = 3, B = 3", "A = 2, B = 2", "A = 0, B = 3"], answer: 0, explanation: "IN tính pen một lần; JOIN tạo một hàng cho mỗi cặp khớp nên pen xuất hiện hai lần.", topic: "EXISTS / IN" },
            { type: "TRUE_FALSE", prompt: "Sau khi chạy WITH cheap AS (…) SELECT …; ta có thể dùng SELECT * FROM cheap; ở câu lệnh tiếp theo.", answer: 1, explanation: "Sai. Tên CTE chỉ tồn tại trong một câu lệnh; câu sau báo không có bảng cheap.", topic: "CTE" },
            { type: "PREDICT_OUTPUT", prompt: "Kết quả?", code: "WITH RECURSIVE week(day_no) AS (\n  SELECT 1\n  UNION ALL\n  SELECT day_no + 1 FROM week WHERE day_no < 7\n)\nSELECT count(*), sum(day_no) FROM week;", options: ["7|28", "6|21", "8|36", "Chạy mãi không dừng"], answer: 0, explanation: "Bắt đầu từ 1, cộng 1 khi day_no < 7 nên sinh 1..7: 7 hàng, tổng 28.", topic: "CTE đệ quy" },
            { type: "PREDICT_OUTPUT", prompt: "lessons: (1,'select',NULL), (2,'join',1), (3,'group-by',2), (4,'subquery',3), (5,'html',NULL). Kết quả của CTE chuỗi bài tiên quyết bắt đầu từ id = 4?", code: "WITH RECURSIVE chain(id, name, prereq_id, depth) AS (\n  SELECT id, name, prereq_id, 0 FROM lessons WHERE id = 4\n  UNION ALL\n  SELECT l.id, l.name, l.prereq_id, c.depth + 1\n  FROM lessons l JOIN chain c ON l.id = c.prereq_id\n)\nSELECT depth, name FROM chain ORDER BY depth;", options: ["0|subquery, 1|group-by, 2|join, 3|select", "0|subquery, 1|group-by", "0|select, 1|join, 2|group-by, 3|subquery", "0|subquery, 1|group-by, 2|join, 3|select, 4|html"], answer: 0, explanation: "Mỗi vòng lấy bài tiên quyết của bài vừa tìm; dừng ở select vì prereq_id là NULL. html không liên quan.", topic: "CTE đệ quy" },
            { type: "FILL_BLANK", prompt: "Để tìm sản phẩm chưa từng được đặt mà không bị bẫy NULL, nên dùng NOT ____ (SELECT 1 FROM order_items …).", answer: ["exists"], explanation: "NOT EXISTS chỉ hỏi có dòng khớp hay không nên không bị ảnh hưởng bởi NULL.", topic: "EXISTS / IN" },
          ],
        },
        {
          slug: "chi-muc-index",
          title: "Chỉ mục (index) & đọc kế hoạch truy vấn",
          estMinutes: 15,
          difficulty: "MEDIUM",
          prerequisites: ["where-orderby-join", "them-sua-xoa-du-lieu"],
          objectives: [
            "Giải thích index giúp tìm hàng nhanh hơn quét cả bảng thế nào",
            "Tạo index và đọc EXPLAIN / EXPLAIN QUERY PLAN",
            "Dùng unique index để chặn dữ liệu trùng và hiểu cách nó xử lý NULL",
            "Cân nhắc chi phí ghi trước khi thêm index",
          ],
          keyPoints: [
            "Không có index phù hợp → database đọc toàn bộ bảng",
            "Index tự cập nhật; bộ lập kế hoạch tự quyết có dùng hay không",
            "Mỗi index làm INSERT/UPDATE/DELETE chậm hơn",
            "Unique index chặn giá trị trùng nhưng mặc định cho phép nhiều NULL",
          ],
          why: `Khi bảng chỉ có vài chục hàng, mọi truy vấn đều nhanh. Khi bảng nhật ký học có vài triệu hàng, câu \`SELECT … WHERE user_id = 7\` mà phải đọc **cả bảng** sẽ chậm thấy rõ — và chậm hơn mỗi ngày dữ liệu tăng lên.

Index giống mục lục cuối sách: thay vì lật từng trang, bạn tra mục lục rồi mở đúng trang. Nhưng mục lục cũng phải viết lại mỗi khi sách sửa — nên index không miễn phí.`,
          what: `**1. Index là gì**
- Cấu trúc dữ liệu phụ (mặc định là B-tree) sắp xếp giá trị của một hoặc nhiều cột, kèm vị trí hàng tương ứng.
- Không có index phù hợp, database phải **quét toàn bộ bảng** (PostgreSQL: \`Seq Scan\`, SQLite: \`SCAN\`).
- Sau khi tạo, index **tự cập nhật** theo bảng; bộ lập kế hoạch **tự chọn** có dùng hay không — với bảng nhỏ, đọc cả bảng có thể rẻ hơn.

**2. Xem kế hoạch**

| Hệ quản trị | Lệnh | Đọc kết quả |
|---|---|---|
| PostgreSQL | \`EXPLAIN (COSTS OFF) SELECT …\` | \`Seq Scan\` = đọc cả bảng; \`Index Scan\` / \`Bitmap Index Scan on <index>\` = dùng index |
| SQLite | \`EXPLAIN QUERY PLAN SELECT …\` | \`SCAN\` = đọc cả bảng; \`SEARCH … USING INDEX\` = chỉ đọc một phần hàng |

Định dạng output của SQLite có thể đổi giữa các phiên bản — đừng để code ứng dụng phụ thuộc vào nó.

**3. Unique index**
- Chặn hai hàng trùng giá trị ở các cột được đánh index.
- Mặc định **nhiều NULL vẫn được phép** (NULL không bằng NULL). PostgreSQL có \`NULLS NOT DISTINCT\` để coi các NULL là bằng nhau.
- Index nhiều cột chỉ chặn khi **mọi** cột đều trùng.
- \`PRIMARY KEY\` và \`UNIQUE\` đã tự có unique index (PostgreSQL) — không tạo thêm index trùng.

**4. Cái giá**
- Mỗi index phải cập nhật khi \`INSERT\`/\`UPDATE\`/\`DELETE\` → ghi chậm hơn, tốn thêm dung lượng. Xóa index không dùng tới.
- Index nhiều cột phát huy tốt nhất khi điều kiện lọc có các cột **đứng đầu** của index.`,
          how: `~~~sql
-- study_log(id, user_id, note) — chưa có index trên user_id
EXPLAIN (COSTS OFF) SELECT note FROM study_log WHERE user_id = 7;
-- Seq Scan on study_log
--   Filter: (user_id = 7)

CREATE INDEX study_log_user_idx ON study_log(user_id);

-- SQLite: so sánh trước/sau khi tạo index
EXPLAIN QUERY PLAN SELECT note FROM study_log WHERE user_id = 7;
-- trước:  \`--SCAN study_log
-- sau:    \`--SEARCH study_log USING INDEX study_log_user_idx (user_id=?)

-- Unique index: mỗi email một tài khoản
CREATE UNIQUE INDEX accounts_email_uq ON accounts(email);

-- Unique theo cặp: mỗi học viên một dòng tiến độ cho mỗi bài
CREATE UNIQUE INDEX progress_user_lesson_uq ON progress(user_id, lesson_id);
~~~

Đặt tên index theo mẫu \`<bảng>_<cột>_idx\` (hoặc \`_uq\` cho unique) để sau này biết ngay index dùng cho việc gì.`,
          visualExample: `~~~text
 Tìm user_id = 7 trong bảng 1.000.000 hàng

 Không index (SCAN / Seq Scan)          Có index trên user_id (SEARCH / Index Scan)
 ┌───┬───┬───┬─── … ───┬───┐            index (đã sắp xếp)        bảng
 │ 1 │ 9 │ 7 │   …     │ 3 │            … 6 │ 7 │ 7 │ 8 …  ──►   chỉ mở đúng các hàng có 7
 └───┴───┴───┴─── … ───┴───┘
  đọc và kiểm tra TỪNG hàng              vài bước trong cây tìm kiếm

 Unique index trên email (mặc định)
   'an@nova.dev'  ✓
   'an@nova.dev'  ✗ duplicate key
   NULL           ✓
   NULL           ✓   ← NULL không bằng NULL
~~~`,
          realExample: `Bảng \`LessonProgress\` của Nova có ràng buộc duy nhất \`(userId, lessonId)\` — Prisma tạo nó thành một **unique index nhiều cột**. Nhờ vậy:
- mỗi học viên chỉ có một dòng tiến độ cho mỗi bài (thêm trùng sẽ bị database từ chối, kể cả khi hai yêu cầu đến cùng lúc);
- câu tra cứu "tiến độ của học viên X ở bài Y" đi thẳng vào index thay vì đọc cả bảng.

Ngược lại, thêm index cho mọi cột "cho chắc" sẽ làm chậm mỗi lần lưu tiến độ, mà phần lớn index đó không truy vấn nào dùng tới. Quy tắc thực tế: tạo index cho cột xuất hiện thường xuyên trong \`WHERE\`/\`JOIN\`, rồi kiểm lại bằng \`EXPLAIN\`.`,
          summary: `- Không index → quét cả bảng. Index giúp tìm nhanh nhưng làm ghi chậm hơn.
- Index tự cập nhật; bộ lập kế hoạch tự quyết có dùng hay không — kiểm bằng \`EXPLAIN\` / \`EXPLAIN QUERY PLAN\`.
- SQLite: \`SCAN\` = cả bảng, \`SEARCH … USING INDEX\` = một phần.
- Unique index chặn trùng; mặc định cho nhiều NULL; \`NULLS NOT DISTINCT\` (PostgreSQL) thì không.
- Unique nhiều cột chỉ chặn khi mọi cột cùng trùng. PRIMARY KEY/UNIQUE đã có index sẵn.`,
          checklist: [
            "Mình tạo được index cho cột hay lọc",
            "Mình đọc được Seq Scan/SCAN và Index Scan/SEARCH",
            "Mình dự đoán được unique index xử lý NULL thế nào",
            "Mình biết khi nào KHÔNG nên thêm index",
          ],
          tags: ["sql", "index", "performance", "database"],
          flashcards: [
            ["Không có index phù hợp, database tìm hàng thế nào?", "Đọc và kiểm tra toàn bộ bảng (Seq Scan / SCAN)."],
            ["Tạo index xong có phải tự cập nhật nó không?", "Không. Database tự cập nhật index khi bảng thay đổi."],
            ["Tạo index thì truy vấn có chắc chắn dùng nó không?", "Không. Bộ lập kế hoạch tự quyết; bảng nhỏ có thể vẫn quét tuần tự."],
            ["SCAN và SEARCH trong EXPLAIN QUERY PLAN của SQLite?", "SCAN đọc cả bảng; SEARCH chỉ đọc một phần hàng (thường nhờ index)."],
            ["Unique index có cho nhiều NULL không?", "Mặc định có (NULL không bằng NULL). PostgreSQL: NULLS NOT DISTINCT thì không."],
            ["Có cần tạo index cho cột PRIMARY KEY không?", "Không. PostgreSQL đã tự tạo unique index cho PRIMARY KEY và UNIQUE."],
          ],
          quiz: [
            { type: "MCQ", prompt: "SQLite 3, study_log đã có CREATE INDEX study_log_user_idx ON study_log(user_id). EXPLAIN QUERY PLAN SELECT note FROM study_log WHERE user_id = 7; cho dòng nào?", options: ["`--SEARCH study_log USING INDEX study_log_user_idx (user_id=?)", "`--SCAN study_log", "`--SEARCH study_log USING INTEGER PRIMARY KEY (rowid=?)", "`--SCAN study_log USING INDEX study_log_user_idx"], answer: 0, explanation: "SEARCH nghĩa là chỉ đọc một phần hàng nhờ index. Trước khi tạo index, kế hoạch là SCAN study_log.", topic: "EXPLAIN" },
            { type: "TRUE_FALSE", prompt: "Trong PostgreSQL, sau khi tạo index ta phải tự chạy lệnh cập nhật index mỗi lần INSERT dữ liệu mới.", answer: 1, explanation: "Sai. Index được tự cập nhật khi bảng thay đổi.", topic: "Index" },
            { type: "SCENARIO", prompt: "Bảng nhật ký học được ghi liên tục và hiếm khi tìm theo cột note. Có nên tạo index trên note \"cho chắc\" không?", options: ["Không — mỗi index làm thao tác ghi chậm hơn; chỉ tạo khi có truy vấn cần", "Có — index không có chi phí gì", "Có — index làm INSERT nhanh hơn", "Không — không thể tạo index trên cột text"], answer: 0, explanation: "Index phải được cập nhật theo mọi thay đổi của bảng; index không dùng tới chỉ làm chậm ghi.", topic: "Index" },
            { type: "PREDICT_OUTPUT", prompt: "accounts có CREATE UNIQUE INDEX accounts_email_uq ON accounts(email). Câu INSERT thứ hai bị lỗi. Kết quả SELECT cuối?", code: "INSERT INTO accounts VALUES (1, 'an@nova.dev');\nINSERT INTO accounts VALUES (2, 'an@nova.dev');   -- lỗi\nINSERT INTO accounts VALUES (3, NULL), (4, NULL);\nSELECT count(*) FROM accounts WHERE email IS NULL;", options: ["2", "1", "0", "Lỗi: NULL bị trùng"], answer: 0, explanation: "Mặc định unique index không coi hai NULL là bằng nhau nên cả hai hàng NULL được thêm.", topic: "Unique index" },
            { type: "PREDICT_OUTPUT", prompt: "progress có CREATE UNIQUE INDEX progress_user_lesson_uq ON progress(user_id, lesson_id). Câu INSERT thứ hai bị lỗi. Kết quả?", code: "INSERT INTO progress VALUES (1, 1), (1, 2), (2, 1);\nINSERT INTO progress VALUES (1, 1);   -- lỗi\nSELECT count(*) FROM progress;", options: ["3", "4", "1", "0"], answer: 0, explanation: "(1,2) và (2,1) chỉ trùng một cột nên được phép; (1,1) trùng cả hai cột nên bị từ chối.", topic: "Unique index" },
            { type: "MCQ", prompt: "Bảng members(id int PRIMARY KEY, email text UNIQUE) trên PostgreSQL đã có những index nào mà không cần CREATE INDEX?", options: ["members_email_key và members_pkey", "Chỉ members_pkey", "Không có index nào", "Chỉ members_email_key"], answer: 0, explanation: "PostgreSQL tự tạo unique index cho PRIMARY KEY và ràng buộc UNIQUE.", topic: "Unique index" },
            { type: "TRUE_FALSE", prompt: "Trên PostgreSQL, unique index tạo với NULLS NOT DISTINCT vẫn cho phép hai hàng có email NULL.", answer: 1, explanation: "Sai. NULLS NOT DISTINCT coi các NULL là bằng nhau nên hàng NULL thứ hai bị từ chối.", topic: "Unique index" },
            { type: "FILL_BLANK", prompt: "Lệnh xem kế hoạch thực thi trong SQLite: EXPLAIN ____ PLAN SELECT …", answer: ["query"], explanation: "EXPLAIN QUERY PLAN cho biết SQLite quét cả bảng (SCAN) hay dùng index (SEARCH).", topic: "EXPLAIN" },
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
