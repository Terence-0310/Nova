import type { ModuleContent } from "./types";

export const programmingFundamentals: ModuleContent = {
  slug: "programming-fundamentals",
  title: "Programming Fundamentals",
  description: "Những khái niệm nền tảng mọi ngôn ngữ đều có: chương trình, biến, điều kiện, vòng lặp.",
  icon: "Cpu",
  level: "Nền tảng",
  chapters: [
    {
      slug: "pf-c1",
      title: "Chương trình hoạt động thế nào",
      lessons: [
        {
          slug: "chuong-trinh-la-gi",
          title: "Chương trình là gì? Input → Xử lý → Output",
          estMinutes: 8,
          difficulty: "EASY",
          objectives: ["Hiểu chương trình là một dãy lệnh", "Nhận ra mô hình Input → Xử lý → Output ở mọi phần mềm", "Đọc được một chương trình 3 dòng"],
          keyPoints: ["Máy tính chỉ làm đúng những gì được bảo, theo thứ tự", "Mọi chương trình: nhận dữ liệu → xử lý → trả kết quả", "Code được chạy từ trên xuống dưới"],
          why: `Trước khi học cú pháp, bạn cần hiểu **máy tính thực sự làm gì**. Khi hiểu điều này, code không còn là "ký tự bí ẩn" mà là **một danh sách việc cần làm**.`,
          what: `**Chương trình** = một dãy **lệnh** (instruction) được viết cho máy tính, chạy **lần lượt từ trên xuống**.

Gần như mọi chương trình đều theo mô hình:

**Input** (dữ liệu vào) → **Xử lý** (tính toán, so sánh) → **Output** (kết quả ra)`,
          how: `Máy tính rất "ngoan" nhưng cũng rất "ngốc": nó **không đoán ý** bạn.

~~~js
let gia = 50000;          // Input: giá món hàng
let soLuong = 3;          // Input: số lượng
let tong = gia * soLuong; // Xử lý: nhân
console.log(tong);        // Output: in ra 150000
~~~

Từng dòng được chạy theo thứ tự. Nếu đổi chỗ dòng 3 lên đầu, chương trình sẽ lỗi vì \`gia\` chưa tồn tại.`,
          visualExample: `~~~text
 ┌──────────┐     ┌──────────────┐     ┌──────────┐
 │  INPUT   │ ──► │   XỬ LÝ      │ ──► │  OUTPUT  │
 │ gia=50k  │     │ tong=gia*sl  │     │ 150000   │
 │ sl=3     │     │              │     │          │
 └──────────┘     └──────────────┘     └──────────┘
~~~`,
          realExample: `**Ứng dụng giao đồ ăn** bạn dùng hằng ngày:

- **Input**: món bạn chọn, địa chỉ, mã giảm giá
- **Xử lý**: tính tiền món + phí ship – giảm giá, tìm tài xế gần nhất
- **Output**: tổng tiền, thời gian giao dự kiến

Phức tạp đến đâu, nó vẫn chỉ là **rất nhiều** cụm Input → Xử lý → Output nhỏ ghép lại.`,
          summary: `- Chương trình = dãy lệnh chạy **từ trên xuống**.
- Mô hình chung: **Input → Xử lý → Output**.
- Máy tính không đoán ý: thứ tự và độ chính xác đều quan trọng.`,
          checklist: ["Mình giải thích được chương trình là gì bằng lời của mình", "Mình chỉ ra được Input/Xử lý/Output của một app quen thuộc", "Mình hiểu code chạy theo thứ tự từ trên xuống"],
          tags: ["cơ bản", "chương trình"],
          flashcards: [
            ["Chương trình là gì?", "Một dãy lệnh viết cho máy tính, được chạy lần lượt từ trên xuống."],
            ["Mô hình chung của mọi chương trình?", "Input → Xử lý → Output."],
            ["Vì sao thứ tự dòng code quan trọng?", "Vì máy chạy lần lượt; dùng một thứ trước khi nó được tạo sẽ gây lỗi."],
            ["console.log() dùng để làm gì?", "In giá trị ra màn hình console (một dạng Output)."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Trong app tính tiền điện, “số kWh đã dùng” thuộc phần nào?", options: ["Input", "Xử lý", "Output", "Không thuộc phần nào"], answer: 0, explanation: "Số kWh là dữ liệu đưa vào để tính toán → Input.", topic: "Input/Output" },
            { type: "PREDICT_OUTPUT", prompt: "Đoạn code sau in ra gì?", code: "let a = 4;\nlet b = 5;\nconsole.log(a * b);", options: ["9", "20", "45", "a * b"], answer: 1, explanation: "4 × 5 = 20. console.log in ra giá trị của biểu thức.", topic: "Thực thi" },
            { type: "TRUE_FALSE", prompt: "Máy tính có thể tự đoán ý người lập trình nếu code viết thiếu.", answer: 1, explanation: "Sai. Máy tính chỉ làm chính xác những gì được viết.", topic: "Thực thi" },
            { type: "CODE_READING", prompt: "Vì sao đoạn code này lỗi?", code: "console.log(tong);\nlet tong = 10;", options: ["Thiếu dấu chấm phẩy", "Dùng biến tong trước khi tạo nó", "console.log viết sai", "10 không phải số"], answer: 1, explanation: "Code chạy từ trên xuống: dòng 1 dùng `tong` khi nó chưa được khai báo.", topic: "Thực thi" },
            { type: "FILL_BLANK", prompt: "Mô hình chung: Input → ____ → Output.", answer: ["xử lý", "xu ly", "xử lí", "process", "processing"], explanation: "Phần giữa là Xử lý: tính toán, so sánh, biến đổi dữ liệu.", topic: "Input/Output" },
          ],
        },
        {
          slug: "bien-va-kieu-du-lieu",
          title: "Biến và kiểu dữ liệu",
          estMinutes: 10,
          difficulty: "EASY",
          prerequisites: ["chuong-trinh-la-gi"],
          objectives: ["Hiểu biến là “chiếc hộp có tên”", "Phân biệt số, chuỗi, boolean", "Biết khi nào dùng const, khi nào dùng let"],
          keyPoints: ["Biến = tên gắn với một giá trị", "Kiểu cơ bản: number, string, boolean", "const: không gán lại; let: có thể gán lại"],
          why: `Chương trình cần **nhớ** thông tin: tên người dùng, số tiền, trạng thái đăng nhập… **Biến** chính là cách chương trình ghi nhớ. Không có biến, bạn không viết được chương trình nào có ích.`,
          what: `**Biến** giống một **chiếc hộp có dán nhãn**: nhãn là tên biến, bên trong là giá trị.

Ba **kiểu dữ liệu** gặp nhiều nhất:

| Kiểu | Ví dụ | Dùng cho |
|---|---|---|
| \`number\` | \`25\`, \`3.14\` | tuổi, giá tiền, điểm |
| \`string\` | \`"Lan"\` | chữ, tên, tin nhắn |
| \`boolean\` | \`true\` / \`false\` | đúng/sai, bật/tắt |`,
          how: `Trong JavaScript:

~~~js
const ten = "Lan";      // string – không đổi
let tuoi = 20;          // number – có thể đổi
let daDangNhap = false; // boolean

tuoi = 21;              // ✅ let cho phép gán lại
// ten = "Hoa";         // ❌ lỗi: const không cho gán lại
~~~

**Mẹo**: mặc định dùng \`const\`. Chỉ đổi sang \`let\` khi bạn biết chắc giá trị sẽ thay đổi.`,
          visualExample: `~~~text
   ┌─────────┐   ┌─────────┐   ┌──────────────┐
   │  "Lan"  │   │   21    │   │    false     │
   └─────────┘   └─────────┘   └──────────────┘
      ten           tuoi          daDangNhap
    (string)      (number)        (boolean)
~~~`,
          realExample: `Một **giỏ hàng** online lưu:

~~~js
const tenSanPham = "Tai nghe";   // string
let soLuong = 2;                  // number – người dùng có thể tăng/giảm
const conHang = true;             // boolean
~~~

Khi bạn bấm "+", chương trình làm \`soLuong = soLuong + 1\`.`,
          summary: `- Biến = hộp có tên chứa giá trị.
- 3 kiểu cơ bản: **number, string, boolean**.
- \`const\` mặc định; \`let\` khi cần gán lại.`,
          checklist: ["Mình tạo được biến với const và let", "Mình phân biệt được number, string, boolean", "Mình biết lỗi gì xảy ra khi gán lại const"],
          tags: ["biến", "kiểu dữ liệu", "javascript"],
          flashcards: [
            ["Biến là gì?", "Một cái tên gắn với một giá trị — như chiếc hộp có dán nhãn."],
            ["3 kiểu dữ liệu cơ bản?", "number (số), string (chuỗi), boolean (true/false)."],
            ["Khác nhau giữa const và let?", "const không cho gán lại; let cho phép gán lại."],
            ["Nên dùng const hay let mặc định?", "const — chỉ dùng let khi giá trị thật sự cần thay đổi."],
          ],
          quiz: [
            { type: "MCQ", prompt: "\"Hello\" thuộc kiểu dữ liệu nào?", options: ["number", "string", "boolean", "biến"], answer: 1, explanation: "Giá trị nằm trong dấu nháy là chuỗi (string).", topic: "Kiểu dữ liệu" },
            { type: "PREDICT_OUTPUT", prompt: "Kết quả in ra?", code: "let diem = 7;\ndiem = diem + 2;\nconsole.log(diem);", options: ["7", "2", "9", "72"], answer: 2, explanation: "diem = 7 + 2 = 9 nhờ let cho phép gán lại.", topic: "Biến" },
            { type: "CODE_READING", prompt: "Dòng nào gây lỗi?", code: "const pi = 3.14;   // dòng 1\nlet r = 2;         // dòng 2\npi = 3;            // dòng 3", options: ["Dòng 1", "Dòng 2", "Dòng 3", "Không lỗi"], answer: 2, explanation: "pi khai báo bằng const nên không thể gán lại.", topic: "Biến" },
            { type: "FILL_BLANK", prompt: "Kiểu dữ liệu chỉ có hai giá trị true và false gọi là ____.", answer: ["boolean", "bool"], explanation: "boolean dùng cho các trạng thái đúng/sai.", topic: "Kiểu dữ liệu" },
            { type: "SCENARIO", prompt: "Bạn cần lưu số lượng sản phẩm trong giỏ, người dùng có thể bấm +/-. Khai báo phù hợp?", options: ["const soLuong = 1", "let soLuong = 1", "let soLuong = \"1\"", "const soLuong = true"], answer: 1, explanation: "Số lượng thay đổi → let, và nên là number chứ không phải string.", topic: "Biến" },
          ],
        },
        {
          slug: "dieu-kien-va-vong-lap",
          title: "Điều kiện và vòng lặp",
          estMinutes: 12,
          difficulty: "MEDIUM",
          prerequisites: ["bien-va-kieu-du-lieu"],
          objectives: ["Dùng if/else để ra quyết định", "Dùng vòng lặp for để lặp lại công việc", "Tránh vòng lặp vô hạn"],
          keyPoints: ["if: chạy khối code KHI điều kiện đúng", "for: lặp lại một số lần xác định", "Vòng lặp cần điều kiện dừng"],
          why: `Chương trình thật cần **ra quyết định** ("nếu chưa đăng nhập thì chuyển tới trang login") và **làm lặp lại** ("gửi email cho 1000 người"). Đây là hai "siêu năng lực" biến code từ một danh sách cố định thành **logic thông minh**.`,
          what: `**Điều kiện (if/else)**: chọn nhánh để chạy dựa trên đúng/sai.

**Vòng lặp (for)**: chạy cùng một khối code nhiều lần.

Toán tử so sánh hay dùng: \`===\` (bằng), \`!==\` (khác), \`>\`, \`<\`, \`>=\`, \`<=\`.`,
          how: `~~~js
const diem = 8;
if (diem >= 5) {
  console.log("Đậu");
} else {
  console.log("Chưa đậu");
}

for (let i = 1; i <= 3; i++) {
  console.log("Lần", i);
}
// Lần 1, Lần 2, Lần 3
~~~

Vòng \`for\` có 3 phần: **khởi tạo** (\`let i = 1\`), **điều kiện chạy tiếp** (\`i <= 3\`), **bước nhảy** (\`i++\`). Quên bước nhảy → vòng lặp **vô hạn**.`,
          visualExample: `~~~text
        diem >= 5 ?
         /      \\
       có        không
       │           │
   "Đậu"     "Chưa đậu"

  for: i=1 → in → i=2 → in → i=3 → in → i=4 ✗ dừng
~~~`,
          realExample: `**Shopee tính phí ship**:

~~~js
let phiShip = 30000;
if (tongTien >= 300000) {
  phiShip = 0; // freeship
}
~~~

**Gửi thông báo** cho từng người trong danh sách: dùng vòng lặp chạy qua từng người.`,
          summary: `- \`if/else\`: rẽ nhánh theo điều kiện đúng/sai.
- \`for\`: lặp với khởi tạo – điều kiện – bước nhảy.
- Luôn kiểm tra vòng lặp có **điểm dừng**.`,
          checklist: ["Mình viết được một câu if/else", "Mình đọc được 3 phần của vòng for", "Mình biết vòng lặp vô hạn xảy ra khi nào"],
          tags: ["điều kiện", "vòng lặp", "logic"],
          flashcards: [
            ["if/else dùng để làm gì?", "Rẽ nhánh: chạy khối code khác nhau tùy điều kiện đúng hay sai."],
            ["3 phần của vòng for?", "Khởi tạo; điều kiện chạy tiếp; bước nhảy. Ví dụ: for (let i = 0; i < 5; i++)."],
            ["Vòng lặp vô hạn xảy ra khi nào?", "Khi điều kiện dừng không bao giờ thành sai (vd quên i++)."],
            ["=== khác = thế nào?", "= là gán giá trị; === là so sánh bằng (cả giá trị và kiểu)."],
          ],
          quiz: [
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "const tuoi = 16;\nif (tuoi >= 18) {\n  console.log(\"Người lớn\");\n} else {\n  console.log(\"Trẻ em\");\n}", options: ["Người lớn", "Trẻ em", "Cả hai", "Lỗi"], answer: 1, explanation: "16 >= 18 là false → chạy nhánh else.", topic: "Điều kiện" },
            { type: "PREDICT_OUTPUT", prompt: "Vòng lặp in ra bao nhiêu dòng?", code: "for (let i = 0; i < 4; i++) {\n  console.log(i);\n}", options: ["3", "4", "5", "Vô hạn"], answer: 1, explanation: "i = 0,1,2,3 → 4 dòng. Khi i = 4 điều kiện i < 4 sai nên dừng.", topic: "Vòng lặp" },
            { type: "CODE_READING", prompt: "Vấn đề của đoạn code?", code: "for (let i = 0; i < 10; ) {\n  console.log(i);\n}", options: ["Không vấn đề", "Thiếu bước nhảy → vòng lặp vô hạn", "Sai cú pháp console.log", "i phải bắt đầu từ 1"], answer: 1, explanation: "i không bao giờ tăng nên i < 10 luôn đúng → lặp vô hạn.", topic: "Vòng lặp" },
            { type: "FILL_BLANK", prompt: "Toán tử so sánh bằng nghiêm ngặt trong JavaScript là ____.", answer: ["===",], explanation: "=== so sánh cả giá trị và kiểu dữ liệu.", topic: "Điều kiện" },
            { type: "SCENARIO", prompt: "Bạn muốn tặng freeship khi đơn từ 300.000đ. Điều kiện đúng là?", options: ["tongTien > 300000", "tongTien >= 300000", "tongTien = 300000", "tongTien <= 300000"], answer: 1, explanation: "\"Từ 300.000\" nghĩa là bao gồm 300.000 → dùng >=.", topic: "Điều kiện" },
          ],
        },
      ],
    },
  ],
};
