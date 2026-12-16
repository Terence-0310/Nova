import type { ModuleContent } from "./types";

export const oop: ModuleContent = {
  slug: "oop-basics",
  title: "OOP Basics",
  description: "Lập trình hướng đối tượng: class, object, đóng gói.",
  icon: "Boxes",
  level: "Trung cấp",
  chapters: [
    {
      slug: "oop-c1",
      title: "Class và Object",
      lessons: [
        {
          slug: "class-object",
          title: "Class & Object",
          estMinutes: 11,
          difficulty: "MEDIUM",
          prerequisites: ["object-js"],
          objectives: ["Phân biệt class (khuôn) và object (sản phẩm)", "Viết class có constructor và method", "Hiểu đóng gói (encapsulation)"],
          keyPoints: ["Class = khuôn bánh, object = cái bánh", "constructor khởi tạo dữ liệu", "Method = hàm thuộc về object"],
          why: `Khi app lớn dần, bạn có hàng trăm "học viên", "khóa học", "đơn hàng"… mỗi loại có **dữ liệu** và **hành vi** riêng. **OOP** giúp gom dữ liệu + hành vi liên quan vào một chỗ, code dễ hiểu và dễ mở rộng.`,
          what: `- **Class**: bản thiết kế (khuôn)
- **Object / instance**: thứ được tạo ra từ khuôn
- **Thuộc tính**: dữ liệu (\`ten\`, \`diem\`)
- **Method**: hành vi (\`hocBai()\`)
- **Đóng gói**: giấu chi tiết bên trong, chỉ mở ra những gì cần thiết`,
          how: `~~~ts
class HocVien {
  private diem = 0;           // đóng gói: bên ngoài không sửa trực tiếp

  constructor(public ten: string) {}

  hoanThanhBai(soDiem: number) {
    if (soDiem < 0) return;   // bảo vệ dữ liệu
    this.diem += soDiem;
  }

  layDiem() {
    return this.diem;
  }
}

const lan = new HocVien("Lan");
lan.hoanThanhBai(10);
console.log(lan.layDiem()); // 10
~~~`,
          visualExample: `~~~text
        class HocVien (khuôn)
        ┌──────────────────────┐
        │ ten, diem            │
        │ hoanThanhBai()       │
        └─────────┬────────────┘
          new     │     new
        ┌─────────┴─────────┐
   [lan: "Lan", 10]   [minh: "Minh", 25]
~~~`,
          realExample: `Trong game: class \`NhanVat\` có \`mau\`, \`satThuong\`, method \`tanCong()\`. Mỗi nhân vật trên màn hình là một object riêng, có lượng máu riêng.`,
          summary: `- Class = khuôn, object = sản phẩm (\`new\`).
- \`constructor\` khởi tạo, method là hành vi.
- Đóng gói: \`private\` + method kiểm soát việc thay đổi dữ liệu.`,
          checklist: ["Mình phân biệt class và object", "Mình viết được class có constructor và 1 method", "Mình giải thích được đóng gói bằng ví dụ"],
          tags: ["oop", "class"],
          flashcards: [
            ["Class và object khác nhau?", "Class là bản thiết kế; object là thực thể cụ thể tạo từ class bằng new."],
            ["constructor dùng để làm gì?", "Hàm đặc biệt chạy khi tạo object, dùng để khởi tạo dữ liệu."],
            ["Đóng gói (encapsulation) là gì?", "Giấu dữ liệu bên trong, chỉ cho thay đổi qua method có kiểm soát."],
            ["this trong method trỏ tới đâu?", "Tới chính object đang gọi method đó."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Từ khóa tạo object từ class?", options: ["class", "new", "this", "create"], answer: 1, explanation: "new HocVien(...) tạo instance mới.", topic: "Class" },
            { type: "PREDICT_OUTPUT", prompt: "In ra gì?", code: "class Dem {\n  n = 0;\n  tang() { this.n++; }\n}\nconst d = new Dem();\nd.tang(); d.tang();\nconsole.log(d.n);", options: ["0", "1", "2", "undefined"], answer: 2, explanation: "Gọi tang() 2 lần → n = 2.", topic: "Method" },
            { type: "TRUE_FALSE", prompt: "Mỗi object tạo từ cùng một class có dữ liệu riêng của nó.", answer: 0, explanation: "Đúng, mỗi instance giữ thuộc tính riêng.", topic: "Object" },
            { type: "FILL_BLANK", prompt: "Hàm đặc biệt chạy khi khởi tạo object gọi là ____.", answer: ["constructor"], explanation: "constructor khởi tạo dữ liệu ban đầu.", topic: "Class" },
            { type: "SCENARIO", prompt: "Không muốn ai đặt số dư tài khoản thành số âm. Áp dụng nguyên lý nào?", options: ["Kế thừa", "Đóng gói: để soDu private, chỉ thay đổi qua method có kiểm tra", "Vòng lặp", "Dùng biến toàn cục"], answer: 1, explanation: "Đóng gói bảo vệ dữ liệu khỏi thay đổi không hợp lệ.", topic: "Đóng gói" },
          ],
        },
      ],
    },
  ],
};

export const problemSolving: ModuleContent = {
  slug: "problem-solving-basics",
  title: "Problem Solving Basics",
  description: "Chia nhỏ bài toán, viết pseudo-code, debug bình tĩnh.",
  icon: "Puzzle",
  level: "Kỹ năng",
  chapters: [
    {
      slug: "ps-c1",
      title: "Tư duy giải quyết vấn đề",
      lessons: [
        {
          slug: "chia-nho-bai-toan",
          title: "Chia nhỏ bài toán & viết pseudo-code",
          estMinutes: 10,
          difficulty: "MEDIUM",
          prerequisites: ["dieu-kien-va-vong-lap"],
          objectives: ["Phân tích đề: input, output, ràng buộc", "Chia bài toán thành bước nhỏ", "Viết pseudo-code trước khi code"],
          keyPoints: ["Hiểu đề trước, code sau", "Pseudo-code = kế hoạch bằng lời", "Thử với ví dụ nhỏ bằng tay"],
          why: `Cảm giác "nhìn đề không biết bắt đầu từ đâu" là bình thường. Lập trình viên giỏi không "nghĩ ra code ngay" — họ có **quy trình** để biến bài toán mơ hồ thành các bước rõ ràng.`,
          what: `Quy trình 4 bước:

1. **Hiểu đề**: Input là gì? Output là gì? Có trường hợp đặc biệt nào?
2. **Làm tay** với ví dụ nhỏ
3. **Pseudo-code**: viết các bước bằng tiếng Việt
4. **Code** từng bước & kiểm tra`,
          how: `**Đề**: Tìm số lớn nhất trong một mảng.

1. Input: \`[3, 9, 2]\` → Output: \`9\`. Mảng rỗng? → trả \`null\`.
2. Làm tay: nhìn từng số, nhớ số lớn nhất đã thấy.
3. Pseudo-code:
~~~text
nếu mảng rỗng → trả null
lonNhat = phần tử đầu tiên
với mỗi số trong mảng:
    nếu số > lonNhat → lonNhat = số
trả lonNhat
~~~
4. Code:
~~~js
function timMax(arr) {
  if (arr.length === 0) return null;
  let lonNhat = arr[0];
  for (const so of arr) {
    if (so > lonNhat) lonNhat = so;
  }
  return lonNhat;
}
~~~`,
          visualExample: `~~~text
  Bài toán lớn 😵
     ├── Bước 1: xử lý trường hợp rỗng   ✓
     ├── Bước 2: khởi tạo lonNhat         ✓
     ├── Bước 3: duyệt & so sánh          ✓
     └── Bước 4: trả kết quả              ✓   → 😌
~~~`,
          realExample: `Tính năng "streak" của Nova được thiết kế đúng như vậy: (1) input = danh sách ngày có học; (2) làm tay trên lịch; (3) pseudo-code "đếm lùi từ hôm nay khi ngày đó có học"; (4) code + viết test.`,
          summary: `- Hiểu đề → làm tay → pseudo-code → code.
- Luôn nghĩ tới trường hợp đặc biệt (rỗng, âm, trùng…).
- Bước nhỏ, kiểm tra từng bước.`,
          checklist: ["Mình xác định được input/output của một đề", "Mình viết được pseudo-code cho bài tìm max", "Mình nghĩ tới ít nhất 1 trường hợp đặc biệt"],
          tags: ["problem solving", "pseudo-code", "thuật toán"],
          flashcards: [
            ["4 bước giải bài toán?", "Hiểu đề → Làm tay với ví dụ → Pseudo-code → Code & kiểm tra."],
            ["Pseudo-code là gì?", "Mô tả các bước giải bằng ngôn ngữ tự nhiên, chưa theo cú pháp ngôn ngữ nào."],
            ["Edge case là gì?", "Trường hợp đặc biệt/biên: mảng rỗng, số âm, giá trị trùng, dữ liệu rất lớn…"],
            ["Vì sao nên làm tay trước?", "Để hiểu rõ logic trước khi bị phân tâm bởi cú pháp."],
          ],
          quiz: [
            { type: "MCQ", prompt: "Bước đầu tiên khi gặp bài toán mới?", options: ["Gõ code ngay", "Hiểu đề: xác định input, output", "Tìm thư viện", "Bỏ qua"], answer: 1, explanation: "Hiểu đề đúng giúp tránh giải sai bài.", topic: "Quy trình" },
            { type: "TRUE_FALSE", prompt: "Pseudo-code phải viết đúng cú pháp JavaScript.", answer: 1, explanation: "Sai. Pseudo-code dùng ngôn ngữ tự nhiên.", topic: "Pseudo-code" },
            { type: "PREDICT_OUTPUT", prompt: "timMax([4, -1, 12, 7]) trả về?", code: "function timMax(arr) {\n  if (arr.length === 0) return null;\n  let m = arr[0];\n  for (const x of arr) if (x > m) m = x;\n  return m;\n}", options: ["4", "7", "12", "-1"], answer: 2, explanation: "12 là số lớn nhất.", topic: "Thuật toán" },
            { type: "SCENARIO", prompt: "Viết hàm tính trung bình điểm. Edge case quan trọng nhất cần xử lý?", options: ["Mảng có 3 phần tử", "Mảng rỗng (chia cho 0)", "Điểm là số nguyên", "Tên biến dài"], answer: 1, explanation: "Mảng rỗng dẫn tới chia cho 0.", topic: "Edge case" },
            { type: "FILL_BLANK", prompt: "Mô tả thuật toán bằng ngôn ngữ tự nhiên gọi là ____-code.", answer: ["pseudo", "pseudo-code", "pseudocode"], explanation: "Pseudo-code (mã giả).", topic: "Pseudo-code" },
          ],
        },
        {
          slug: "debug-doc-loi",
          title: "Debug: đọc lỗi thay vì sợ lỗi",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["ham-function"],
          objectives: ["Đọc được thông báo lỗi: loại lỗi, nội dung, vị trí", "Dùng console.log để khoanh vùng", "Có quy trình debug bình tĩnh"],
          keyPoints: ["Lỗi là thông tin, không phải thất bại", "Đọc: loại lỗi + thông điệp + file:dòng", "Khoanh vùng → giả thuyết → kiểm tra"],
          why: `Người mới thấy màn hình đỏ là hoảng và **đóng lại**. Nhưng thông báo lỗi thực ra là **máy tính đang chỉ đường cho bạn**. Debug là kỹ năng dùng **hằng ngày** — giỏi debug là giỏi lập trình.`,
          what: `Một thông báo lỗi thường có 3 phần:

~~~text
TypeError: Cannot read properties of undefined (reading 'ten')
    at hienThi (app.js:12:20)
~~~

1. **Loại lỗi**: \`TypeError\`
2. **Thông điệp**: đọc thuộc tính \`ten\` của \`undefined\`
3. **Vị trí**: file \`app.js\`, dòng **12**, cột 20`,
          how: `Quy trình debug 5 bước:

1. **Đọc** lỗi chậm rãi, cả 3 phần
2. **Mở** đúng file:dòng
3. **Đặt giả thuyết**: "có lẽ \`user\` đang là undefined"
4. **Kiểm tra** bằng \`console.log(user)\` ngay trước dòng lỗi
5. **Sửa** và chạy lại. Chưa được? Quay lại bước 3.

Lỗi hay gặp:
| Lỗi | Thường do |
|---|---|
| ReferenceError: x is not defined | Gõ sai tên biến / chưa khai báo |
| TypeError: … of undefined | Dữ liệu chưa có (chưa load, sai key) |
| SyntaxError | Thiếu ngoặc, dấu phẩy |`,
          visualExample: `~~~text
  😱 Lỗi! ──► 📖 Đọc ──► 📍 Tới dòng ──► 🤔 Giả thuyết ──► 🔍 console.log ──► ✅ Sửa
                                              ▲                      │
                                              └──── chưa đúng ───────┘
~~~`,
          realExample: `Copy dòng thông điệp lỗi (bỏ phần tên biến riêng của bạn) và tìm kiếm → gần như chắc chắn ai đó đã gặp và có lời giải. Đây là kỹ năng mà lập trình viên kỳ cựu dùng mỗi ngày.`,
          summary: `- Lỗi = chỉ dẫn. Đọc đủ: **loại – thông điệp – vị trí**.
- Giả thuyết → \`console.log\` kiểm tra → sửa.
- Tìm kiếm thông điệp lỗi là kỹ năng chuyên nghiệp, không phải "gian lận".`,
          checklist: ["Mình chỉ ra được 3 phần của thông báo lỗi", "Mình biết dùng console.log để kiểm tra giả thuyết", "Mình không còn đóng tab khi thấy lỗi 🙂"],
          tags: ["debug", "lỗi", "problem solving"],
          flashcards: [
            ["3 phần của thông báo lỗi?", "Loại lỗi, thông điệp, vị trí (file:dòng:cột)."],
            ["ReferenceError: x is not defined thường do đâu?", "Dùng biến chưa khai báo hoặc gõ sai tên."],
            ["TypeError: Cannot read properties of undefined?", "Đang đọc thuộc tính của một giá trị undefined – dữ liệu chưa có hoặc sai key."],
            ["Quy trình debug?", "Đọc lỗi → tới đúng dòng → đặt giả thuyết → kiểm tra (console.log) → sửa."],
          ],
          quiz: [
            { type: "CODE_READING", prompt: "Lỗi nào sẽ xảy ra?", code: "const user = undefined;\nconsole.log(user.ten);", options: ["SyntaxError", "TypeError: Cannot read properties of undefined", "ReferenceError", "Không lỗi"], answer: 1, explanation: "Đọc thuộc tính của undefined → TypeError.", topic: "Loại lỗi" },
            { type: "CODE_READING", prompt: "Lỗi gì?", code: "let soLuong = 5;\nconsole.log(soluong);", options: ["ReferenceError: soluong is not defined", "TypeError", "In ra 5", "SyntaxError"], answer: 0, explanation: "JS phân biệt hoa thường: soluong ≠ soLuong.", topic: "Loại lỗi" },
            { type: "MCQ", prompt: "Trong \"at hienThi (app.js:12:20)\", số 12 là gì?", options: ["Số lỗi", "Dòng xảy ra lỗi", "Thời gian", "Mã lỗi HTTP"], answer: 1, explanation: "Định dạng file:dòng:cột.", topic: "Đọc lỗi" },
            { type: "TRUE_FALSE", prompt: "Tìm kiếm thông điệp lỗi trên mạng là thói quen tốt của lập trình viên.", answer: 0, explanation: "Đúng, đây là kỹ năng chuyên nghiệp.", topic: "Debug" },
            { type: "SCENARIO", prompt: "Hàm trả kết quả sai mà không báo lỗi. Bước hợp lý tiếp theo?", options: ["Viết lại toàn bộ", "Đặt console.log ở các bước để xem giá trị trung gian", "Khởi động lại máy", "Bỏ qua"], answer: 1, explanation: "Khoanh vùng bằng cách quan sát giá trị trung gian.", topic: "Debug" },
          ],
        },
      ],
    },
  ],
};
