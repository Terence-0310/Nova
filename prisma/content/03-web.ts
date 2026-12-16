import type { ModuleContent } from "./types";

export const webFundamentals: ModuleContent = {
  slug: "web-fundamentals",
  title: "Web Fundamentals",
  description: "Web hoạt động thế nào: URL, DNS, client – server, HTTP.",
  icon: "Globe",
  level: "Nền tảng",
  chapters: [
    {
      slug: "web-c1",
      title: "Từ URL đến trang web",
      lessons: [
        {
          slug: "go-url",
          title: "Chuyện gì xảy ra khi gõ một URL?",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["chuong-trinh-la-gi"],
          objectives: ["Hiểu mô hình client – server", "Biết DNS làm gì", "Kể lại được hành trình của một URL"],
          keyPoints: ["Client (trình duyệt) hỏi, server trả lời", "DNS = danh bạ: tên miền → địa chỉ IP", "Trình duyệt nhận HTML/CSS/JS rồi vẽ trang"],
          why: `Bạn dùng web mỗi ngày, nhưng khi làm lập trình web, bạn cần biết **đằng sau một cú Enter** có gì. Hiểu luồng này giúp bạn debug "vì sao trang không load" thay vì đoán mò.`,
          what: `- **Client**: máy/trình duyệt của bạn — bên **gửi yêu cầu**.
- **Server**: máy tính ở xa — bên **trả lời**.
- **URL**: địa chỉ tài nguyên, vd \`https://nova.dev/bai-hoc\`.
- **DNS**: "danh bạ điện thoại" đổi \`nova.dev\` thành địa chỉ IP như \`76.76.21.21\`.`,
          how: `1. Bạn gõ \`https://nova.dev\` và nhấn Enter
2. Trình duyệt hỏi **DNS**: "nova.dev ở IP nào?"
3. Trình duyệt kết nối tới server qua IP đó (HTTPS = có mã hóa)
4. Gửi **HTTP request**: "cho tôi trang chủ"
5. Server trả **HTTP response**: file HTML
6. Trình duyệt đọc HTML, tải thêm CSS/JS/ảnh, rồi **vẽ trang** lên màn hình`,
          visualExample: `~~~text
 [Bạn] ──1. nova.dev?──► [DNS]
   ▲  ◄──2. 76.76.21.21──┘
   │
   └──3. GET / ──────────► [Server 76.76.21.21]
      ◄──4. 200 OK + HTML ─┘
   5. Trình duyệt vẽ trang 🖼️
~~~`,
          realExample: `Khi web báo **"DNS_PROBE_FINISHED_NXDOMAIN"** → bước 2 thất bại: tên miền không tìm thấy (gõ sai hoặc domain hết hạn).

Khi báo **"500 Internal Server Error"** → bước 4: server có lỗi trong code.

Biết luồng → biết lỗi nằm ở đâu.`,
          summary: `- Client gửi request, server trả response.
- DNS đổi tên miền → IP.
- Trình duyệt nhận HTML rồi tải thêm CSS/JS để vẽ trang.`,
          checklist: ["Mình phân biệt client và server", "Mình giải thích DNS bằng ví dụ danh bạ", "Mình kể lại được 6 bước khi gõ URL"],
          tags: ["web", "dns", "client-server"],
          flashcards: [
            ["Client và server khác nhau thế nào?", "Client gửi yêu cầu (trình duyệt); server nhận và trả lời yêu cầu."],
            ["DNS làm gì?", "Đổi tên miền (vd google.com) thành địa chỉ IP."],
            ["HTTPS khác HTTP ở điểm nào?", "HTTPS mã hóa dữ liệu truyền đi giữa client và server."],
            ["Trình duyệt nhận gì đầu tiên khi mở trang?", "File HTML, sau đó tải thêm CSS, JS, ảnh."],
          ],
          quiz: [
            { type: "MCQ", prompt: "DNS giống với thứ gì nhất?", options: ["Ổ cứng", "Danh bạ điện thoại", "Bàn phím", "Mật khẩu"], answer: 1, explanation: "DNS tra tên miền → IP, như tra tên → số điện thoại.", topic: "DNS" },
            { type: "TRUE_FALSE", prompt: "Trình duyệt là một client.", answer: 0, explanation: "Đúng, trình duyệt gửi yêu cầu tới server.", topic: "Client-Server" },
            { type: "SCENARIO", prompt: "Trang báo \"DNS_PROBE_FINISHED_NXDOMAIN\". Lỗi ở bước nào?", options: ["Server tính toán sai", "Không tra được IP từ tên miền", "CSS bị lỗi", "Hết pin"], answer: 1, explanation: "NXDOMAIN = tên miền không tồn tại trong DNS.", topic: "DNS" },
            { type: "MCQ", prompt: "Thứ tự đúng?", options: ["Vẽ trang → DNS → request", "DNS → request → response → vẽ trang", "Response → DNS → request", "Request → DNS → vẽ trang"], answer: 1, explanation: "Cần IP trước, rồi gửi request, nhận response, cuối cùng vẽ.", topic: "Luồng URL" },
            { type: "FILL_BLANK", prompt: "Phiên bản có mã hóa của HTTP là ____.", answer: ["https"], explanation: "HTTPS = HTTP + TLS mã hóa.", topic: "HTTP" },
          ],
        },
        {
          slug: "http-co-ban",
          title: "HTTP: request, response, status code",
          estMinutes: 10,
          difficulty: "MEDIUM",
          prerequisites: ["go-url"],
          objectives: ["Biết các method GET, POST, PUT, DELETE", "Đọc được status code 2xx/4xx/5xx", "Hiểu header và body"],
          keyPoints: ["Method nói “muốn làm gì”", "Status code nói “kết quả thế nào”", "4xx: lỗi phía client, 5xx: lỗi phía server"],
          why: `Mọi thứ trên web — xem bài viết, đăng nhập, upload ảnh — đều là **HTTP request/response**. Nắm HTTP, bạn hiểu được cách frontend nói chuyện với backend.`,
          what: `**Request** gồm: method + URL + headers + (body).
**Response** gồm: status code + headers + body.

| Method | Ý nghĩa |
|---|---|
| GET | Lấy dữ liệu |
| POST | Tạo mới |
| PUT/PATCH | Cập nhật |
| DELETE | Xóa |`,
          how: `Status code hay gặp:

| Code | Nghĩa |
|---|---|
| **200** OK | Thành công |
| **201** Created | Đã tạo mới |
| **400** Bad Request | Dữ liệu gửi lên sai |
| **401** Unauthorized | Chưa đăng nhập |
| **404** Not Found | Không tìm thấy |
| **500** Server Error | Server lỗi |

~~~js
const res = await fetch("/api/notes", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "Ghi chú mới" }),
});
console.log(res.status); // 201
~~~`,
          visualExample: `~~~text
  REQUEST                          RESPONSE
  POST /api/notes                  201 Created
  Content-Type: application/json   Content-Type: application/json

  { "title": "Ghi chú mới" }       { "id": 7, "title": "Ghi chú mới" }
~~~`,
          realExample: `Mở DevTools (F12) → tab **Network**, rồi tải lại trang bất kỳ: bạn sẽ thấy hàng chục request, mỗi cái có method và status. Đây là công cụ debug số 1 của lập trình viên web.`,
          summary: `- Method: GET lấy, POST tạo, PUT/PATCH sửa, DELETE xóa.
- 2xx thành công, 4xx lỗi client, 5xx lỗi server.
- Dùng tab **Network** để xem request thật.`,
          checklist: ["Mình nhớ 4 method chính", "Mình phân biệt 4xx và 5xx", "Mình đã mở thử tab Network"],
          tags: ["web", "http", "api"],
          flashcards: [
            ["GET và POST khác nhau?", "GET để lấy dữ liệu; POST để gửi dữ liệu lên tạo mới."],
            ["Status 404 nghĩa là gì?", "Not Found – không tìm thấy tài nguyên."],
            ["4xx và 5xx khác nhau?", "4xx: lỗi do phía client (request sai); 5xx: lỗi phía server."],
            ["Xem request thật ở đâu?", "DevTools (F12) → tab Network."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Method nào dùng để xóa dữ liệu?", options: ["GET", "POST", "DELETE", "FETCH"], answer: 2, explanation: "DELETE dùng để xóa tài nguyên.", topic: "Method" },
            { type: "MCQ", prompt: "Đăng nhập sai mật khẩu, server nên trả về nhóm code nào?", options: ["2xx", "3xx", "4xx", "5xx"], answer: 2, explanation: "Lỗi do dữ liệu từ client → 4xx (thường là 401).", topic: "Status code" },
            { type: "FILL_BLANK", prompt: "Status code của \"Not Found\" là ____.", answer: ["404"], explanation: "404 = không tìm thấy.", topic: "Status code" },
            { type: "TRUE_FALSE", prompt: "Status 500 nghĩa là người dùng nhập sai dữ liệu.", answer: 1, explanation: "Sai. 500 là lỗi xảy ra phía server.", topic: "Status code" },
            { type: "CODE_READING", prompt: "Request này đang làm gì?", code: "fetch(\"/api/notes/5\", { method: \"DELETE\" })", options: ["Lấy ghi chú 5", "Tạo ghi chú 5", "Xóa ghi chú có id 5", "Sửa ghi chú 5"], answer: 2, explanation: "DELETE + /api/notes/5 → xóa ghi chú id 5.", topic: "Method" },
          ],
        },
      ],
    },
  ],
};

export const htmlCss: ModuleContent = {
  slug: "html-css-basics",
  title: "HTML/CSS Basics",
  description: "Dựng khung trang bằng HTML, trang trí và bố cục bằng CSS.",
  icon: "Palette",
  level: "Cơ bản",
  chapters: [
    {
      slug: "hc-c1",
      title: "Khung và giao diện",
      lessons: [
        {
          slug: "html-khung-xuong",
          title: "HTML: khung xương của trang",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["go-url"],
          objectives: ["Hiểu thẻ (tag) và thuộc tính", "Dùng các thẻ phổ biến", "Biết thẻ ngữ nghĩa (semantic)"],
          keyPoints: ["HTML mô tả NỘI DUNG và CẤU TRÚC", "Thẻ có mở và đóng: <p>...</p>", "Thẻ ngữ nghĩa giúp SEO và người dùng trình đọc màn hình"],
          why: `Mọi trang web đều bắt đầu từ **HTML**. Dù dùng React hay framework nào, cuối cùng trình duyệt vẫn chỉ hiểu HTML. Đây là nền móng bắt buộc.`,
          what: `**HTML** dùng các **thẻ** để đánh dấu nội dung:

~~~html
<h1>Tiêu đề lớn</h1>
<p>Một đoạn văn.</p>
<a href="https://nova.dev">Một liên kết</a>
<img src="meo.png" alt="Con mèo" />
<button>Bấm tôi</button>
~~~

\`href\`, \`src\`, \`alt\` là **thuộc tính** — thông tin bổ sung cho thẻ.`,
          how: `Một trang tối thiểu:

~~~html
<!DOCTYPE html>
<html lang="vi">
  <head>
    <title>Trang của tôi</title>
  </head>
  <body>
    <header>Logo + menu</header>
    <main>
      <h1>Xin chào</h1>
      <p>Đây là nội dung chính.</p>
    </main>
    <footer>© 2026</footer>
  </body>
</html>
~~~

\`header\`, \`main\`, \`footer\`, \`nav\`, \`article\` là **thẻ ngữ nghĩa**: nói rõ vai trò của từng vùng.`,
          visualExample: `~~~text
 ┌─────────── <header> ───────────┐
 │  Logo          <nav> Menu      │
 ├─────────── <main> ─────────────┤
 │  <h1> Xin chào                 │
 │  <p>  Nội dung…                │
 ├─────────── <footer> ───────────┤
 │  © 2026                        │
 └────────────────────────────────┘
~~~`,
          realExample: `Nhấn chuột phải trên bất kỳ trang nào → **Inspect** (Kiểm tra). Bạn sẽ thấy cây HTML thật của trang, kể cả Facebook hay YouTube — tất cả đều là thẻ HTML.`,
          summary: `- HTML = cấu trúc nội dung bằng thẻ.
- Thẻ + thuộc tính: \`<a href="...">\`.
- Dùng thẻ ngữ nghĩa: header, main, nav, footer.`,
          checklist: ["Mình viết được trang HTML tối thiểu", "Mình biết thuộc tính href, src, alt", "Mình kể được 3 thẻ ngữ nghĩa"],
          tags: ["html", "web"],
          flashcards: [
            ["HTML dùng để làm gì?", "Mô tả nội dung và cấu trúc của trang web bằng các thẻ."],
            ["Thuộc tính alt của <img> để làm gì?", "Mô tả ảnh bằng chữ – cho trình đọc màn hình và khi ảnh lỗi."],
            ["Thẻ ngữ nghĩa là gì? Ví dụ?", "Thẻ thể hiện vai trò nội dung: header, nav, main, article, footer."],
            ["Thẻ tạo liên kết?", "<a href=\"url\">chữ</a>"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Thẻ nào tạo liên kết?", options: ["<link>", "<a>", "<href>", "<url>"], answer: 1, explanation: "<a href=\"...\"> tạo liên kết.", topic: "Thẻ HTML" },
            { type: "FILL_BLANK", prompt: "Thuộc tính chứa đường dẫn ảnh trong thẻ <img> là ____.", answer: ["src"], explanation: "src = source, nguồn của ảnh.", topic: "Thuộc tính" },
            { type: "MCQ", prompt: "Thẻ nào phù hợp cho nội dung chính của trang?", options: ["<div>", "<main>", "<span>", "<b>"], answer: 1, explanation: "<main> là thẻ ngữ nghĩa cho nội dung chính.", topic: "Semantic" },
            { type: "TRUE_FALSE", prompt: "Thuộc tính alt giúp người khiếm thị hiểu nội dung ảnh.", answer: 0, explanation: "Đúng, trình đọc màn hình sẽ đọc alt.", topic: "Thuộc tính" },
            { type: "CODE_READING", prompt: "Đoạn HTML này hiển thị gì?", code: "<h1>Nova</h1>\n<p>Học mỗi ngày</p>", options: ["Một ảnh", "Tiêu đề 'Nova' và đoạn văn 'Học mỗi ngày'", "Một nút bấm", "Không hiển thị gì"], answer: 1, explanation: "h1 là tiêu đề, p là đoạn văn.", topic: "Thẻ HTML" },
          ],
        },
        {
          slug: "css-box-flexbox",
          title: "CSS Box Model & Flexbox",
          estMinutes: 12,
          difficulty: "MEDIUM",
          prerequisites: ["html-khung-xuong"],
          objectives: ["Hiểu margin, border, padding, content", "Căn hàng ngang bằng Flexbox", "Căn giữa một phần tử"],
          keyPoints: ["Mỗi phần tử là một cái hộp", "padding: trong viền; margin: ngoài viền", "display: flex + justify-content + align-items"],
          why: `90% vấn đề bố cục ("sao nó lệch?", "sao không nằm giữa?") đến từ việc chưa hiểu **Box Model** và **Flexbox**. Nắm 2 thứ này là bạn dựng được hầu hết giao diện.`,
          what: `**Box Model**: mọi phần tử là một hộp gồm 4 lớp:

~~~text
 ┌──────── margin ────────┐
 │ ┌────── border ──────┐ │
 │ │ ┌── padding ─────┐ │ │
 │ │ │    content     │ │ │
 │ │ └────────────────┘ │ │
 │ └────────────────────┘ │
 └────────────────────────┘
~~~

**Flexbox**: cách sắp xếp các phần tử con theo hàng/cột.`,
          how: `~~~css
.card {
  padding: 16px;          /* khoảng cách bên trong */
  margin-bottom: 24px;    /* khoảng cách với phần tử khác */
  border: 1px solid #272343;
  border-radius: 12px;
}

.toolbar {
  display: flex;
  justify-content: space-between; /* trục chính (ngang) */
  align-items: center;            /* trục phụ (dọc) */
  gap: 12px;
}

.center {
  display: flex;
  justify-content: center;
  align-items: center;            /* căn giữa cả 2 chiều */
}
~~~`,
          visualExample: `~~~text
 justify-content:
 flex-start     [A][B][C]·········
 center         ····[A][B][C]·····
 space-between  [A]·····[B]·····[C]
~~~`,
          realExample: `Thanh điều hướng (navbar) của hầu hết website: **logo bên trái, menu bên phải** → chính là \`display: flex; justify-content: space-between; align-items: center;\``,
          summary: `- Box: content → padding → border → margin.
- \`display: flex\` để xếp con theo hàng.
- \`justify-content\` (ngang), \`align-items\` (dọc), \`gap\` (khoảng cách).`,
          checklist: ["Mình phân biệt padding và margin", "Mình căn giữa được một phần tử bằng flex", "Mình làm được navbar logo trái – menu phải"],
          tags: ["css", "flexbox", "layout"],
          flashcards: [
            ["padding và margin khác nhau?", "padding là khoảng trong viền; margin là khoảng ngoài viền."],
            ["Thứ tự Box Model từ trong ra ngoài?", "content → padding → border → margin."],
            ["Căn giữa bằng flex?", "display:flex; justify-content:center; align-items:center;"],
            ["justify-content: space-between làm gì?", "Đẩy phần tử đầu về đầu, cuối về cuối, chia đều khoảng giữa."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Muốn tăng khoảng cách giữa chữ và viền của nút, chỉnh gì?", options: ["margin", "padding", "border", "gap"], answer: 1, explanation: "padding là khoảng bên trong viền.", topic: "Box Model" },
            { type: "MCQ", prompt: "Logo trái, menu phải trong navbar flex. Dùng?", options: ["justify-content: center", "justify-content: space-between", "align-items: stretch", "flex-direction: column"], answer: 1, explanation: "space-between đẩy hai phần tử về hai đầu.", topic: "Flexbox" },
            { type: "FILL_BLANK", prompt: "Để bật Flexbox cho phần tử cha: display: ____;", answer: ["flex"], explanation: "display: flex biến phần tử thành flex container.", topic: "Flexbox" },
            { type: "TRUE_FALSE", prompt: "margin nằm bên trong viền (border).", answer: 1, explanation: "Sai. margin nằm ngoài viền; padding mới nằm trong.", topic: "Box Model" },
            { type: "CODE_READING", prompt: "Các phần tử con sẽ được căn thế nào?", code: ".box {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n}", options: ["Góc trên trái", "Chính giữa cả ngang và dọc", "Chỉ giữa theo chiều dọc", "Dàn đều hai bên"], answer: 1, explanation: "Cả hai trục đều center → chính giữa.", topic: "Flexbox" },
          ],
        },
      ],
    },
  ],
};

export const reactNext: ModuleContent = {
  slug: "react-nextjs-basics",
  title: "React/Next.js Basics",
  description: "Xây giao diện bằng component, quản lý dữ liệu thay đổi bằng state.",
  icon: "Atom",
  level: "Trung cấp",
  chapters: [
    {
      slug: "react-c1",
      title: "Component tư duy",
      lessons: [
        {
          slug: "component-props",
          title: "Component & props",
          estMinutes: 11,
          difficulty: "MEDIUM",
          prerequisites: ["object-js", "html-khung-xuong"],
          objectives: ["Hiểu component là “mảnh LEGO” giao diện", "Truyền dữ liệu bằng props", "Render danh sách bằng map"],
          keyPoints: ["Component = hàm trả về giao diện (JSX)", "Props = dữ liệu cha truyền cho con", "Render list cần key"],
          why: `Một trang web có hàng chục thẻ bài học giống hệt nhau, chỉ khác nội dung. Thay vì viết lại HTML 30 lần, **React** cho bạn tạo **một component** rồi tái sử dụng với dữ liệu khác nhau.`,
          what: `**Component** là một hàm JavaScript trả về **JSX** (cú pháp giống HTML):

~~~tsx
function LessonCard(props: { title: string; minutes: number }) {
  return (
    <div className="card">
      <h3>{props.title}</h3>
      <p>{props.minutes} phút</p>
    </div>
  );
}
~~~

**Props** = "tham số" của component.`,
          how: `~~~tsx
const lessons = [
  { id: 1, title: "Biến", minutes: 10 },
  { id: 2, title: "Vòng lặp", minutes: 12 },
];

function LessonList() {
  return (
    <div>
      {lessons.map((l) => (
        <LessonCard key={l.id} title={l.title} minutes={l.minutes} />
      ))}
    </div>
  );
}
~~~

\`{...}\` trong JSX để chèn biểu thức JS. \`key\` giúp React nhận diện từng phần tử trong danh sách.`,
          visualExample: `~~~text
        <LessonList>
        ┌──────┴──────┐
  <LessonCard>   <LessonCard>
  title="Biến"   title="Vòng lặp"
  minutes=10     minutes=12
~~~`,
          realExample: `Chính Nova Academy được xây bằng React: thẻ bài học, thanh tiến độ, nút bấm… đều là component được tái sử dụng khắp nơi.`,
          summary: `- Component = hàm trả về JSX.
- Props truyền dữ liệu từ cha xuống con.
- Render danh sách bằng \`map\` + \`key\`.`,
          checklist: ["Mình viết được một component nhận props", "Mình dùng map để render danh sách", "Mình hiểu vì sao cần key"],
          tags: ["react", "component", "props"],
          flashcards: [
            ["Component trong React là gì?", "Một hàm trả về JSX, mô tả một phần giao diện có thể tái sử dụng."],
            ["Props là gì?", "Dữ liệu component cha truyền xuống component con (chỉ đọc)."],
            ["Vì sao cần key khi render list?", "Giúp React nhận diện phần tử nào thay đổi để cập nhật hiệu quả."],
            ["Chèn biến JS vào JSX thế nào?", "Dùng dấu ngoặc nhọn: <h1>{title}</h1>"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Props được truyền theo hướng nào?", options: ["Con → cha", "Cha → con", "Hai chiều tự do", "Từ CSS"], answer: 1, explanation: "Props đi từ component cha xuống con.", topic: "Props" },
            { type: "PREDICT_OUTPUT", prompt: "Component hiển thị chữ gì?", code: "function Hi({ name }) {\n  return <p>Chào {name}</p>;\n}\n// <Hi name=\"Lan\" />", options: ["Chào {name}", "Chào Lan", "Chào name", "Lỗi"], answer: 1, explanation: "{name} được thay bằng giá trị prop \"Lan\".", topic: "JSX" },
            { type: "FILL_BLANK", prompt: "Khi render list bằng map, mỗi phần tử cần prop ____.", answer: ["key"], explanation: "key giúp React theo dõi phần tử.", topic: "List" },
            { type: "TRUE_FALSE", prompt: "Component React thực chất là một hàm trả về giao diện.", answer: 0, explanation: "Đúng với function component.", topic: "Component" },
            { type: "SCENARIO", prompt: "Trang có 20 thẻ sản phẩm cùng bố cục. Cách làm đúng tinh thần React?", options: ["Copy HTML 20 lần", "Tạo component ProductCard và map qua mảng dữ liệu", "Dùng 20 file CSS", "Dùng iframe"], answer: 1, explanation: "Một component + dữ liệu khác nhau = tái sử dụng.", topic: "Component" },
          ],
        },
        {
          slug: "state-usestate",
          title: "State với useState",
          estMinutes: 11,
          difficulty: "MEDIUM",
          prerequisites: ["component-props"],
          objectives: ["Phân biệt props và state", "Dùng useState để lưu dữ liệu thay đổi", "Cập nhật state đúng cách"],
          keyPoints: ["State = dữ liệu component tự quản lý, thay đổi theo thời gian", "Đổi state → React vẽ lại giao diện", "Không sửa state trực tiếp, dùng hàm set"],
          why: `Giao diện thật luôn **thay đổi**: số lượt thích tăng, ô nhập có chữ, menu đóng/mở. **State** là cách React ghi nhớ những thay đổi đó và tự cập nhật màn hình.`,
          what: `~~~tsx
import { useState } from "react";

function LikeButton() {
  const [likes, setLikes] = useState(0);
  return <button onClick={() => setLikes(likes + 1)}>👍 {likes}</button>;
}
~~~

\`useState(0)\` trả về: **giá trị hiện tại** (\`likes\`) và **hàm cập nhật** (\`setLikes\`).`,
          how: `Quy tắc vàng:

1. **Không** gán trực tiếp: \`likes = 5\` ❌
2. Luôn dùng hàm set: \`setLikes(5)\` ✅
3. Khi state mới phụ thuộc state cũ: \`setLikes((n) => n + 1)\`
4. Với mảng/object: tạo **bản mới** thay vì sửa trực tiếp

~~~tsx
const [todos, setTodos] = useState<string[]>([]);
setTodos([...todos, "Học useState"]); // tạo mảng mới
~~~`,
          visualExample: `~~~text
  click ──► setLikes(1) ──► React vẽ lại ──► 👍 1
  click ──► setLikes(2) ──► React vẽ lại ──► 👍 2
~~~`,
          realExample: `Ô tìm kiếm trên Nova Academy:

~~~tsx
const [q, setQ] = useState("");
<input value={q} onChange={(e) => setQ(e.target.value)} />
~~~

Mỗi lần gõ một chữ, state đổi → giao diện cập nhật.`,
          summary: `- State = dữ liệu thay đổi của component.
- \`const [x, setX] = useState(init)\`.
- Đổi bằng \`setX\`, không gán trực tiếp; mảng/object thì tạo bản mới.`,
          checklist: ["Mình phân biệt props và state", "Mình làm được nút đếm bằng useState", "Mình biết thêm phần tử vào mảng state đúng cách"],
          tags: ["react", "state", "hooks"],
          flashcards: [
            ["Props vs State?", "Props: dữ liệu từ cha, chỉ đọc. State: dữ liệu component tự quản lý, có thể thay đổi."],
            ["useState trả về gì?", "Một mảng [giá trị hiện tại, hàm cập nhật]."],
            ["Điều gì xảy ra khi gọi setState?", "React lên lịch vẽ lại component với giá trị mới."],
            ["Thêm phần tử vào mảng state?", "setArr([...arr, item]) – tạo mảng mới, không push trực tiếp."],
          ],
          quiz: [
            { type: "CODE_READING", prompt: "Cách cập nhật state nào ĐÚNG?", code: "const [count, setCount] = useState(0);", options: ["count = count + 1", "count++", "setCount(count + 1)", "useState(count + 1)"], answer: 2, explanation: "Phải dùng hàm setCount để React biết và vẽ lại.", topic: "useState" },
            { type: "MCQ", prompt: "Dữ liệu nào nên là state?", options: ["Tên app cố định", "Nội dung ô input người dùng đang gõ", "Màu thương hiệu", "Hằng số PI"], answer: 1, explanation: "Dữ liệu thay đổi theo tương tác → state.", topic: "State" },
            { type: "TRUE_FALSE", prompt: "Gọi todos.push(x) rồi setTodos(todos) là cách tốt nhất để thêm phần tử.", answer: 1, explanation: "Sai. Nên tạo mảng mới: setTodos([...todos, x]).", topic: "Immutability" },
            { type: "FILL_BLANK", prompt: "Hook dùng để tạo state trong function component là ____.", answer: ["usestate", "usestate()"], explanation: "useState là hook cơ bản nhất.", topic: "useState" },
            { type: "PREDICT_OUTPUT", prompt: "Bấm nút 3 lần, nút hiển thị gì?", code: "const [n, setN] = useState(10);\n<button onClick={() => setN(n - 1)}>{n}</button>", options: ["10", "7", "13", "0"], answer: 1, explanation: "Mỗi lần trừ 1: 10 → 9 → 8 → 7.", topic: "useState" },
          ],
        },
      ],
    },
  ],
};
