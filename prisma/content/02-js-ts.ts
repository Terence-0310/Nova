import type { ModuleContent } from "./types";

export const javascript: ModuleContent = {
  slug: "javascript-fundamentals",
  title: "JavaScript Fundamentals",
  description: "Ngôn ngữ của web: hàm, mảng, object — đủ để đọc và viết code thực tế.",
  icon: "Braces",
  level: "Nền tảng",
  chapters: [
    {
      slug: "js-c1",
      title: "Hàm và dữ liệu",
      lessons: [
        {
          slug: "ham-function",
          title: "Hàm (function) – đóng gói hành động",
          estMinutes: 10,
          difficulty: "EASY",
          prerequisites: ["dieu-kien-va-vong-lap"],
          objectives: ["Hiểu hàm là “công thức” có thể dùng lại", "Viết hàm có tham số và return", "Phân biệt in ra (console.log) và trả về (return)"],
          keyPoints: ["Hàm = khối code có tên, dùng lại nhiều lần", "Tham số = dữ liệu đưa vào hàm", "return = kết quả hàm trả ra"],
          why: `Nếu bạn phải tính tổng tiền ở 10 chỗ khác nhau, bạn có muốn copy-paste 10 lần? Khi cần sửa công thức, bạn sẽ phải sửa 10 chỗ. **Hàm** giải quyết đúng vấn đề này: **viết một lần, dùng mọi nơi**.`,
          what: `**Hàm** giống một **công thức nấu ăn**:
- **Tên** công thức: \`tinhTong\`
- **Nguyên liệu** (tham số): \`gia\`, \`soLuong\`
- **Món ăn** (giá trị trả về): tổng tiền

~~~js
function tinhTong(gia, soLuong) {
  return gia * soLuong;
}
~~~`,
          how: `~~~js
function chao(ten) {
  return "Xin chào, " + ten + "!";
}

const loiChao = chao("Lan");  // gọi hàm
console.log(loiChao);          // Xin chào, Lan!

// Cách viết ngắn – arrow function
const binhPhuong = (x) => x * x;
console.log(binhPhuong(4));    // 16
~~~

⚠️ \`return\` **trả giá trị về** cho nơi gọi. \`console.log\` chỉ **in ra màn hình**. Hàm không có \`return\` sẽ trả về \`undefined\`.`,
          visualExample: `~~~text
   gia = 50000 ─┐
                ├──►  [ tinhTong ]  ──►  150000
   soLuong = 3 ─┘      gia * soLuong        (return)
~~~`,
          realExample: `Trong một app thực tế, bạn sẽ thấy rất nhiều hàm nhỏ như:

~~~js
const dinhDangTien = (so) => so.toLocaleString("vi-VN") + "đ";
dinhDangTien(150000); // "150.000đ"
~~~

Mọi chỗ cần hiển thị tiền đều gọi \`dinhDangTien\` — sửa một chỗ, cả app thay đổi.`,
          summary: `- Hàm = khối code có tên, **dùng lại** được.
- **Tham số** vào, **return** ra.
- \`return\` ≠ \`console.log\`.
- Arrow function: \`const f = (x) => x * 2\`.`,
          checklist: ["Mình viết được hàm có 2 tham số", "Mình hiểu return khác console.log", "Mình đọc được arrow function"],
          tags: ["javascript", "hàm"],
          flashcards: [
            ["Hàm (function) là gì?", "Một khối code có tên, nhận tham số, có thể trả về kết quả và dùng lại nhiều lần."],
            ["return khác console.log thế nào?", "return trả giá trị về cho nơi gọi hàm; console.log chỉ in ra màn hình."],
            ["Hàm không có return trả về gì?", "undefined."],
            ["Viết arrow function nhân đôi x?", "const nhanDoi = (x) => x * 2;"],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "function cong(a, b) {\n  return a + b;\n}\nconsole.log(cong(2, 3));", options: ["23", "5", "undefined", "a + b"], answer: 1, explanation: "Hàm trả về 2 + 3 = 5.", topic: "Hàm" },
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "function f(x) {\n  console.log(x * 2);\n}\nconst kq = f(4);\nconsole.log(kq);", options: ["8 rồi 8", "8 rồi undefined", "undefined", "4"], answer: 1, explanation: "f in ra 8 nhưng không return nên kq = undefined.", topic: "return" },
            { type: "MCQ", prompt: "Trong function tinhTong(gia, soLuong), gia và soLuong được gọi là gì?", options: ["Giá trị trả về", "Tham số", "Kiểu dữ liệu", "Vòng lặp"], answer: 1, explanation: "Đây là các tham số – dữ liệu đầu vào của hàm.", topic: "Hàm" },
            { type: "FILL_BLANK", prompt: "Từ khóa dùng để trả kết quả ra khỏi hàm là ____.", answer: ["return"], explanation: "return kết thúc hàm và trả giá trị cho nơi gọi.", topic: "return" },
            { type: "SCENARIO", prompt: "Bạn đang copy cùng một đoạn tính giảm giá ở 5 trang khác nhau. Nên làm gì?", options: ["Tiếp tục copy cho nhanh", "Tách thành một hàm tinhGiamGia() và gọi ở 5 chỗ", "Viết mỗi chỗ một công thức khác", "Dùng vòng lặp vô hạn"], answer: 1, explanation: "Hàm giúp dùng lại và chỉ cần sửa ở một nơi.", topic: "Hàm" },
          ],
        },
        {
          slug: "mang-array",
          title: "Mảng (array) & map / filter",
          estMinutes: 12,
          difficulty: "MEDIUM",
          prerequisites: ["ham-function"],
          objectives: ["Tạo và truy cập phần tử mảng", "Dùng map để biến đổi, filter để lọc", "Biết index bắt đầu từ 0"],
          keyPoints: ["Mảng = danh sách có thứ tự", "Index bắt đầu từ 0", "map → biến đổi từng phần tử; filter → giữ phần tử thỏa điều kiện"],
          why: `Dữ liệu thật hầu như luôn là **danh sách**: danh sách sản phẩm, tin nhắn, bạn bè, bài học… Biết xử lý mảng là bạn đã xử lý được **phần lớn dữ liệu** trong app.`,
          what: `**Mảng** là danh sách các giá trị có thứ tự:

~~~js
const diem = [7, 9, 4, 10];
diem[0];        // 7   (index bắt đầu từ 0!)
diem.length;    // 4
~~~

Hai "công cụ" dùng nhiều nhất:
- \`map\`: tạo mảng **mới** bằng cách biến đổi **từng** phần tử
- \`filter\`: tạo mảng **mới** chỉ giữ phần tử **thỏa điều kiện**`,
          how: `~~~js
const gia = [100, 250, 40];

const giaSauThue = gia.map((g) => g * 1.1);
// [110, 275, 44]

const giaRe = gia.filter((g) => g < 200);
// [100, 40]

gia.push(500);   // thêm vào cuối → [100, 250, 40, 500]
~~~

\`map\` và \`filter\` **không sửa** mảng gốc — chúng trả về mảng mới.`,
          visualExample: `~~~text
 map(x => x * 2)              filter(x => x > 5)
 [ 1,  2,  3 ]                [ 3,  8,  2,  9 ]
   ↓   ↓   ↓                    ✗   ✓   ✗   ✓
 [ 2,  4,  6 ]                [     8,      9 ]
~~~`,
          realExample: `Trang danh sách sản phẩm:

~~~js
const sanPham = [
  { ten: "Áo", gia: 150000, conHang: true },
  { ten: "Quần", gia: 300000, conHang: false },
];

const dangBan = sanPham.filter((sp) => sp.conHang);
const tenHienThi = dangBan.map((sp) => sp.ten.toUpperCase());
// ["ÁO"]
~~~`,
          summary: `- Mảng = danh sách có thứ tự, index từ **0**.
- \`map\` biến đổi, \`filter\` lọc — đều trả **mảng mới**.
- \`push\` thêm phần tử vào cuối.`,
          checklist: ["Mình lấy được phần tử đầu tiên của mảng", "Mình dùng được map", "Mình dùng được filter"],
          tags: ["javascript", "mảng", "map", "filter"],
          flashcards: [
            ["Index của phần tử đầu tiên trong mảng?", "0"],
            ["map dùng để làm gì?", "Tạo mảng mới bằng cách biến đổi từng phần tử."],
            ["filter dùng để làm gì?", "Tạo mảng mới chỉ gồm phần tử thỏa điều kiện."],
            ["Lấy số phần tử của mảng arr?", "arr.length"],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "const a = [\"x\", \"y\", \"z\"];\nconsole.log(a[1]);", options: ["x", "y", "z", "undefined"], answer: 1, explanation: "Index bắt đầu từ 0 → a[1] là phần tử thứ hai: \"y\".", topic: "Mảng" },
            { type: "PREDICT_OUTPUT", prompt: "Kết quả của b?", code: "const a = [1, 2, 3];\nconst b = a.map((x) => x + 10);", options: ["[1, 2, 3]", "[11, 12, 13]", "36", "[10, 20, 30]"], answer: 1, explanation: "map cộng 10 vào từng phần tử.", topic: "map" },
            { type: "PREDICT_OUTPUT", prompt: "Kết quả của c?", code: "const a = [5, 12, 8, 20];\nconst c = a.filter((x) => x >= 10);", options: ["[12, 20]", "[5, 8]", "[true, false]", "2"], answer: 0, explanation: "filter giữ các phần tử >= 10.", topic: "filter" },
            { type: "TRUE_FALSE", prompt: "map làm thay đổi mảng gốc.", answer: 1, explanation: "Sai. map trả về mảng mới, mảng gốc giữ nguyên.", topic: "map" },
            { type: "SCENARIO", prompt: "Bạn có danh sách đơn hàng và chỉ muốn hiển thị đơn “đã giao”. Dùng gì?", options: ["map", "filter", "push", "length"], answer: 1, explanation: "Lọc theo điều kiện → filter.", topic: "filter" },
          ],
        },
        {
          slug: "object-js",
          title: "Object – mô tả một thứ có nhiều thuộc tính",
          estMinutes: 10,
          difficulty: "MEDIUM",
          prerequisites: ["mang-array"],
          objectives: ["Tạo object với key: value", "Truy cập và cập nhật thuộc tính", "Kết hợp mảng chứa object"],
          keyPoints: ["Object = tập hợp cặp key: value", "Truy cập bằng dấu chấm: user.ten", "Mảng các object = dạng dữ liệu phổ biến nhất trong web"],
          why: `Một người dùng không chỉ có **tên** — còn có email, tuổi, avatar… Dùng 4 biến rời rạc rất lộn xộn. **Object** gom tất cả thông tin của **một thứ** vào **một chỗ**.`,
          what: `**Object** là tập hợp các cặp **key: value**:

~~~js
const user = {
  ten: "Lan",
  tuoi: 20,
  laAdmin: false,
};
~~~

Key là "tên thuộc tính", value là giá trị (bất kỳ kiểu nào, kể cả mảng hay object khác).`,
          how: `~~~js
console.log(user.ten);   // "Lan"     – đọc
user.tuoi = 21;          //           – cập nhật
user.email = "a@b.com";  //           – thêm mới

const { ten, tuoi } = user;  // destructuring: lấy nhanh ra biến
~~~

Dữ liệu từ API hầu như luôn có dạng **mảng các object**:

~~~js
const users = [{ ten: "Lan" }, { ten: "Minh" }];
users.map((u) => u.ten); // ["Lan", "Minh"]
~~~`,
          visualExample: `~~~text
 user ┌───────────────────────┐
      │ ten     : "Lan"       │
      │ tuoi    : 21          │
      │ laAdmin : false       │
      └───────────────────────┘
        user.ten  →  "Lan"
~~~`,
          realExample: `Dữ liệu một bài đăng Facebook trông đại khái như:

~~~json
{
  "id": 981,
  "tacGia": { "ten": "Minh", "avatar": "minh.png" },
  "noiDung": "Hôm nay học xong JavaScript!",
  "luotThich": 42,
  "binhLuan": []
}
~~~

Đây là JSON — gần như y hệt object JavaScript.`,
          summary: `- Object = cặp **key: value** mô tả một thứ.
- Đọc/sửa bằng \`obj.key\`.
- Mảng các object = cấu trúc dữ liệu phổ biến nhất.
- JSON ≈ object, dùng để gửi dữ liệu qua mạng.`,
          checklist: ["Mình tạo được object", "Mình đọc và sửa được thuộc tính", "Mình dùng map trên mảng object"],
          tags: ["javascript", "object", "json"],
          flashcards: [
            ["Object là gì?", "Tập hợp các cặp key: value mô tả một thực thể."],
            ["Đọc thuộc tính ten của user?", "user.ten (hoặc user[\"ten\"])"],
            ["JSON là gì?", "Định dạng văn bản để trao đổi dữ liệu, cú pháp gần giống object JavaScript."],
            ["Destructuring là gì?", "Cú pháp lấy nhanh thuộc tính ra biến: const { ten } = user;"],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "const sp = { ten: \"Bút\", gia: 5000 };\nconsole.log(sp.gia);", options: ["Bút", "5000", "gia", "undefined"], answer: 1, explanation: "sp.gia đọc giá trị của key gia.", topic: "Object" },
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "const u = { ten: \"An\" };\nconsole.log(u.tuoi);", options: ["0", "null", "undefined", "Lỗi"], answer: 2, explanation: "Đọc key không tồn tại trả về undefined.", topic: "Object" },
            { type: "FILL_BLANK", prompt: "Định dạng dữ liệu văn bản gần giống object, dùng để gửi qua API là ____.", answer: ["json"], explanation: "JSON – JavaScript Object Notation.", topic: "JSON" },
            { type: "CODE_READING", prompt: "Kết quả của names?", code: "const list = [{ n: \"A\", age: 20 }, { n: \"B\", age: 15 }];\nconst names = list.filter((x) => x.age >= 18).map((x) => x.n);", options: ["[\"A\", \"B\"]", "[\"A\"]", "[\"B\"]", "[20]"], answer: 1, explanation: "filter giữ người >= 18 (A), map lấy tên → [\"A\"].", topic: "Mảng object" },
            { type: "MCQ", prompt: "Cách tốt nhất để lưu thông tin một học viên (tên, tuổi, lớp)?", options: ["3 biến rời", "Một object { ten, tuoi, lop }", "Một chuỗi dài", "Một boolean"], answer: 1, explanation: "Object gom các thuộc tính liên quan của một thực thể.", topic: "Object" },
          ],
        },
      ],
    },
  ],
};

export const typescript: ModuleContent = {
  slug: "typescript-basics",
  title: "TypeScript Basics",
  description: "Thêm “kiểu” cho JavaScript để bắt lỗi sớm trước khi chạy.",
  icon: "FileType",
  level: "Cơ bản",
  chapters: [
    {
      slug: "ts-c1",
      title: "Kiểu dữ liệu tĩnh",
      lessons: [
        {
          slug: "vi-sao-typescript",
          title: "Vì sao cần TypeScript? Kiểu cơ bản",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["object-js"],
          objectives: ["Hiểu TypeScript giải quyết vấn đề gì", "Khai báo kiểu cho biến và hàm", "Đọc được lỗi kiểu cơ bản"],
          keyPoints: ["TypeScript = JavaScript + kiểu", "Lỗi được báo NGAY khi viết, không phải khi chạy", "Cú pháp: tenBien: kieu"],
          why: `Trong JavaScript, \`"5" + 1\` cho ra \`"51"\` — không báo lỗi, nhưng sai. Những lỗi kiểu này thường chỉ lộ ra khi **người dùng gặp**. **TypeScript** bắt chúng **ngay khi bạn gõ code**.`,
          what: `**TypeScript** là JavaScript có thêm **chú thích kiểu**. Trình soạn thảo đọc kiểu và cảnh báo khi bạn dùng sai.

~~~ts
let tuoi: number = 20;
let ten: string = "Lan";
let daXong: boolean = false;
let diem: number[] = [7, 8, 9];
~~~

Cuối cùng TS vẫn được **biên dịch** thành JavaScript để chạy.`,
          how: `~~~ts
function tinhTong(gia: number, soLuong: number): number {
  return gia * soLuong;
}

tinhTong(50000, 3);     // ✅
tinhTong("50000", 3);   // ❌ Argument of type 'string' is not
                        //    assignable to parameter of type 'number'.
~~~

Đọc lỗi: *"kiểu string không gán được vào tham số kiểu number"* → bạn đang truyền chuỗi thay vì số.`,
          visualExample: `~~~text
 JavaScript:  viết code ──► chạy ──► 💥 lỗi lúc người dùng dùng
 TypeScript:  viết code ──► ⚠️ báo lỗi ngay ──► sửa ──► chạy ✅
~~~`,
          realExample: `Trong dự án nhóm, đồng nghiệp gọi hàm \`guiEmail(user)\` mà quên truyền \`email\`. Với TypeScript, editor gạch đỏ **ngay lập tức**, thay vì 3 ngày sau khách hàng báo "không nhận được email".`,
          summary: `- TS = JS + kiểu → bắt lỗi sớm.
- Cú pháp: \`ten: kieu\`; mảng: \`number[]\`.
- Kiểu trả về của hàm: \`(...): number\`.`,
          checklist: ["Mình khai báo được biến có kiểu", "Mình viết được hàm có kiểu tham số và kiểu trả về", "Mình đọc được thông báo lỗi kiểu"],
          tags: ["typescript", "kiểu"],
          flashcards: [
            ["TypeScript là gì?", "JavaScript có thêm hệ thống kiểu tĩnh, giúp bắt lỗi khi viết code."],
            ["Khai báo mảng số trong TS?", "let a: number[] = [1, 2, 3];"],
            ["Trình duyệt chạy TypeScript trực tiếp không?", "Không, TS được biên dịch sang JavaScript rồi mới chạy."],
            ["Kiểu trả về của hàm viết ở đâu?", "Sau dấu ngoặc tham số: function f(x: number): string { ... }"],
          ],
          quiz: [
            { type: "MCQ", prompt: "Lợi ích chính của TypeScript?", options: ["Chạy nhanh hơn JS", "Bắt lỗi kiểu ngay khi viết code", "Không cần học JavaScript", "Thay thế HTML"], answer: 1, explanation: "TS phát hiện lỗi kiểu sớm trong lúc viết code.", topic: "TypeScript" },
            { type: "CODE_READING", prompt: "Dòng nào bị TypeScript báo lỗi?", code: "let soLuong: number = 3;   // 1\nsoLuong = 5;               // 2\nsoLuong = \"năm\";           // 3", options: ["1", "2", "3", "Không dòng nào"], answer: 2, explanation: "Gán string cho biến kiểu number là lỗi.", topic: "Kiểu" },
            { type: "FILL_BLANK", prompt: "Hoàn thành: let ten: ____ = \"Lan\";", answer: ["string"], explanation: "Chuỗi có kiểu string.", topic: "Kiểu" },
            { type: "TRUE_FALSE", prompt: "Trình duyệt chạy được file .ts trực tiếp mà không cần biên dịch.", answer: 1, explanation: "Sai. TypeScript cần được biên dịch sang JavaScript.", topic: "TypeScript" },
            { type: "PREDICT_OUTPUT", prompt: "Trong JavaScript thuần, kết quả của biểu thức này là?", code: "\"5\" + 1", options: ["6", "\"51\"", "Lỗi", "NaN"], answer: 1, explanation: "Cộng chuỗi với số → nối chuỗi \"51\". Đây là loại lỗi TS giúp phòng tránh.", topic: "Kiểu" },
          ],
        },
        {
          slug: "interface-type",
          title: "Interface & type cho object",
          estMinutes: 10,
          difficulty: "MEDIUM",
          prerequisites: ["vi-sao-typescript"],
          objectives: ["Mô tả hình dạng object bằng interface", "Dùng thuộc tính tùy chọn (?)", "Dùng union type cho giá trị có giới hạn"],
          keyPoints: ["interface mô tả object cần có những gì", "? = thuộc tính không bắt buộc", "Union: \"a\" | \"b\" giới hạn giá trị hợp lệ"],
          why: `Object là dữ liệu phổ biến nhất. Nếu không mô tả rõ object có gì, bạn sẽ gõ nhầm \`user.emial\` và chỉ phát hiện khi chạy. **Interface** là "bản thiết kế" giúp editor gợi ý và kiểm tra cho bạn.`,
          what: `~~~ts
interface User {
  id: number;
  ten: string;
  email?: string;               // không bắt buộc
  vaiTro: "admin" | "hocVien";  // chỉ 1 trong 2 giá trị
}
~~~

\`type\` cũng làm được việc tương tự: \`type Diem = number;\`, \`type TrangThai = "dang-hoc" | "da-xong";\``,
          how: `~~~ts
const u: User = { id: 1, ten: "Lan", vaiTro: "hocVien" }; // ✅

const v: User = { id: 2, ten: "Minh", vaiTro: "giaoVien" };
// ❌ Type '"giaoVien"' is not assignable to type '"admin" | "hocVien"'.

function hienThi(user: User) {
  return user.ten + " (" + user.vaiTro + ")";
}
~~~

Khi gõ \`user.\` editor sẽ **gợi ý** đủ các thuộc tính — đỡ nhớ, đỡ gõ nhầm.`,
          visualExample: `~~~text
  interface User (bản thiết kế)        object thật
  ┌──────────────────────────┐     ┌─────────────────────┐
  │ id: number               │ ──► │ id: 1               │ ✅
  │ ten: string              │     │ ten: "Lan"          │ ✅
  │ email?: string           │     │ (không có email)    │ ✅ vì ?
  │ vaiTro: admin | hocVien  │     │ vaiTro: "hocVien"   │ ✅
  └──────────────────────────┘     └─────────────────────┘
~~~`,
          realExample: `Ứng dụng Nova Academy này dùng chính kiểu union cho trạng thái bài học:

~~~ts
type LessonStatus = "NOT_STARTED" | "IN_PROGRESS" | "NEEDS_REVIEW" | "PASSED" | "MASTERED";
~~~

Gõ sai một chữ là editor báo ngay.`,
          summary: `- \`interface\` mô tả hình dạng object.
- \`?\` → thuộc tính tùy chọn.
- Union \`"a" | "b"\` → giới hạn giá trị hợp lệ.`,
          checklist: ["Mình viết được interface cho một object", "Mình biết dùng ? cho thuộc tính tùy chọn", "Mình đọc được union type"],
          tags: ["typescript", "interface", "type"],
          flashcards: [
            ["interface dùng để làm gì?", "Mô tả hình dạng (các thuộc tính và kiểu) mà một object phải có."],
            ["Dấu ? sau tên thuộc tính nghĩa là gì?", "Thuộc tính đó không bắt buộc (optional)."],
            ["Union type là gì?", "Kiểu cho phép một trong nhiều giá trị/kiểu: \"a\" | \"b\" hoặc string | number."],
            ["interface vs type?", "Đều mô tả kiểu; interface chuyên cho object, type linh hoạt hơn (union, alias…)."],
          ],
          quiz: [
            { type: "CODE_READING", prompt: "Object nào HỢP LỆ với interface?", code: "interface SP {\n  ten: string;\n  gia: number;\n  moTa?: string;\n}", options: ["{ ten: \"Bút\" }", "{ ten: \"Bút\", gia: 5000 }", "{ gia: 5000, moTa: \"x\" }", "{ ten: 1, gia: 2 }"], answer: 1, explanation: "ten và gia bắt buộc, moTa tùy chọn.", topic: "Interface" },
            { type: "FILL_BLANK", prompt: "Ký hiệu đánh dấu thuộc tính tùy chọn trong interface là ____.", answer: ["?"], explanation: "Ví dụ: email?: string.", topic: "Interface" },
            { type: "MCQ", prompt: "type Size = \"S\" | \"M\" | \"L\"; Giá trị nào KHÔNG hợp lệ?", options: ["\"S\"", "\"M\"", "\"XL\"", "\"L\""], answer: 2, explanation: "\"XL\" không nằm trong union.", topic: "Union" },
            { type: "TRUE_FALSE", prompt: "Interface giúp editor gợi ý thuộc tính khi gõ dấu chấm.", answer: 0, explanation: "Đúng, đây là lợi ích lớn về năng suất.", topic: "Interface" },
            { type: "SCENARIO", prompt: "Trạng thái đơn hàng chỉ có thể là: chờ, đang giao, đã giao. Cách mô tả tốt nhất?", options: ["string", "type TrangThai = \"cho\" | \"dang-giao\" | \"da-giao\"", "number", "boolean"], answer: 1, explanation: "Union giới hạn giá trị hợp lệ, tránh gõ sai.", topic: "Union" },
          ],
        },
      ],
    },
  ],
};
