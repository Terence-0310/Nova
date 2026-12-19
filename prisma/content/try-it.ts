/**
 * "Thử sức": một câu luyện tập ngay sau bước giải thích cơ chế, trước khi sang ví dụ và bài kiểm tra.
 * - Mỗi lựa chọn có phản hồi riêng (sai ở đâu, xem lại phần nào).
 * - Thử lại bao nhiêu lần cũng được; KHÔNG gọi API, không cộng XP, không ghi điểm quiz hay Sổ lỗi sai.
 * - Đáp án chỉ dựa trên nội dung bài; câu dự đoán output được chạy thật trong tests/unit/try-it.test.ts.
 *
 * Duy trì 6 bài: 3 bài lập trình đầu tiên + 3 bài thực hành lịch học.
 */
export interface TryItOption {
  text: string;
  correct: boolean;
  /** Phản hồi riêng cho lựa chọn này. */
  feedback: string;
}
export interface TryIt {
  prompt: string;
  code?: string;
  /** Khi code có console.log: kết quả chạy thật mong đợi (test so khớp). */
  expectedOutput?: string;
  options: TryItOption[];
}

export const TRY_IT: Record<string, TryIt> = {
  "chuong-trinh-la-gi": {
    prompt: "Đoạn code dưới đây in ra gì?",
    code: "let gia = 20000;\nlet soLuong = 2;\nlet tong = gia * soLuong;\nconsole.log(tong);",
    expectedOutput: "40000",
    options: [
      { text: "40000", correct: true, feedback: "Đúng. Input là giá và số lượng, bước xử lý nhân lại, Output là 40000." },
      { text: "gia * soLuong", correct: false, feedback: "Chưa đúng. console.log in GIÁ TRỊ của biến tong, không in lại công thức. Xem lại dòng 3: tong đã được tính trước khi in." },
      { text: "200002", correct: false, feedback: "Chưa đúng. Đó là ghép chữ \"20000\" với \"2\". Ở đây gia và soLuong là số nên dấu * là phép nhân." },
      { text: "Lỗi, vì chưa có Input", correct: false, feedback: "Chưa đúng. Input chính là hai dòng gán gia và soLuong. Chương trình chạy từ trên xuống nên khi tới console.log mọi biến đã có giá trị." },
    ],
  },
  "bien-va-kieu-du-lieu": {
    prompt: "Dòng nào gây lỗi khi chạy?",
    code: "const ten = \"Lan\";\nlet tuoi = 20;\ntuoi = 21;\nten = \"Hoa\";",
    options: [
      { text: "Dòng 4: ten = \"Hoa\"", correct: true, feedback: "Đúng. ten khai báo bằng const nên không gán lại được. Dùng let nếu giá trị cần đổi." },
      { text: "Dòng 3: tuoi = 21", correct: false, feedback: "Chưa đúng. tuoi khai báo bằng let nên được gán lại. Xem lại bảng const/let ở bước “Cách làm”." },
      { text: "Dòng 1: thiếu kiểu dữ liệu", correct: false, feedback: "Chưa đúng. JavaScript tự biết \"Lan\" là string, không cần ghi kiểu." },
      { text: "Không dòng nào lỗi", correct: false, feedback: "Chưa đúng. Có một biến const bị gán lại. Tìm biến khai báo bằng const rồi xem nó có bị gán lại không." },
    ],
  },
  "dieu-kien-va-vong-lap": {
    prompt: "Vòng lặp này in ra bao nhiêu dòng?",
    code: "for (let i = 1; i <= 3; i++) {\n  console.log(i);\n}",
    expectedOutput: "1\n2\n3",
    options: [
      { text: "3 dòng: 1, 2, 3", correct: true, feedback: "Đúng. i bắt đầu từ 1, chạy khi i <= 3, mỗi vòng tăng 1." },
      { text: "2 dòng: 1, 2", correct: false, feedback: "Chưa đúng. Điều kiện là i <= 3 (có dấu bằng) nên vòng i = 3 vẫn chạy." },
      { text: "4 dòng: 0, 1, 2, 3", correct: false, feedback: "Chưa đúng. i bắt đầu từ 1 (let i = 1), không phải 0." },
      { text: "Lặp mãi không dừng", correct: false, feedback: "Chưa đúng. i++ tăng i mỗi vòng nên tới 4 thì điều kiện sai và vòng lặp dừng." },
    ],
  },
  "nova-phut": {
    prompt: "Buổi học 07:17–08:43 dài bao nhiêu phút?",
    code: "const toMinutes = (t) => { const [h, m] = t.split(\":\").map(Number); return h * 60 + m; };\nconsole.log(toMinutes(\"08:43\") - toMinutes(\"07:17\"));",
    expectedOutput: "86",
    options: [
      { text: "86", correct: true, feedback: "Đúng. 523 − 437 = 86 phút." },
      { text: "126", correct: false, feedback: "Chưa đúng. Đó là trừ “843 − 717” như số thường. Giờ có 60 phút, không phải 100: đổi ra phút trước rồi mới trừ." },
      { text: "1.26", correct: false, feedback: "Chưa đúng. 8.43 − 7.17 coi phút là phần thập phân. Đổi mỗi mốc giờ ra phút: 7 × 60 + 17." },
      { text: "90", correct: false, feedback: "Chưa đúng. Đây là kết quả sau khi làm tròn về 07:15–08:45. Giờ người dùng nhập phải giữ nguyên từng phút." },
    ],
  },
  "nova-trung": {
    prompt: "Bạn có buổi 09:00–09:30. Việc mới nào KHÔNG bị chặn vì trùng giờ?",
    options: [
      { text: "09:30–10:00", correct: true, feedback: "Đúng. Khoảng [09:00, 09:30) không chứa phút 09:30, nên hai việc chỉ nối nhau." },
      { text: "09:29–10:00", correct: false, feedback: "Chưa đúng. Phút 09:29 thuộc cả hai việc: trùng 1 phút. Điều kiện: 09:29 < 09:30 và 09:00 < 10:00." },
      { text: "08:45–09:05", correct: false, feedback: "Chưa đúng. Việc mới kết thúc 09:05, sau khi buổi học đã bắt đầu: trùng 5 phút." },
      { text: "09:10–09:20", correct: false, feedback: "Chưa đúng. Việc này nằm trọn trong buổi học. Kiểm tra cả hai phép so sánh, đừng chỉ xem giờ bắt đầu." },
    ],
  },
  "nova-ranh": {
    prompt: "Rảnh 08:00–09:00, bận 08:10–08:40 và 08:15–08:20. Khoảng rảnh liền mạch dài nhất?",
    options: [
      { text: "20 phút", correct: true, feedback: "Đúng. Việc 08:15–08:20 nằm trọn trong 08:10–08:40 nên gộp lại; còn 10 phút đầu và 20 phút cuối." },
      { text: "30 phút", correct: false, feedback: "Chưa đúng. 30 là tổng thời gian trống (10 + 20), nhưng hai mảnh không liền nhau." },
      { text: "25 phút", correct: false, feedback: "Chưa đúng. Có vẻ con trỏ bị kéo lùi về 08:20 bởi việc lồng bên trong. Dời con trỏ bằng max(con trỏ, giờ kết thúc)." },
      { text: "10 phút", correct: false, feedback: "Chưa đúng. Đó là mảnh trống đầu tiên. Đừng quên phần trống sau việc bận cuối cùng (08:40–09:00)." },
    ],
  },
};
