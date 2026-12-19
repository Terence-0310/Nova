import type { ModuleContent } from "./types";

/**
 * JavaScript thực hành – Tự làm lịch học: ba bài ngắn dùng chính bài toán của trang Lịch & công việc.
 * Mỗi khối ~~~js trong phần "how" là ví dụ chạy được: dòng có `// →` là kết quả mong đợi,
 * tests/unit/js-practice-content.test.ts chạy thật từng khối và so khớp (không ghi PASS khi chưa chạy).
 */
export const jsPractice: ModuleContent = {
  slug: "js-thuc-hanh-lich-hoc",
  title: "JavaScript thực hành – Tự làm lịch học",
  description: "Ba bài ngắn: đổi giờ thành phút, kiểm tra hai khoảng giờ có trùng không, tìm khoảng rảnh dài nhất — đúng những gì trang Lịch của Nova làm.",
  icon: "CalendarClock",
  level: "Cơ bản",
  chapters: [
    {
      slug: "jsp-c1",
      title: "Tính toán với giờ và phút",
      lessons: [
        {
          slug: "nova-phut",
          title: "Đổi giờ thành phút",
          estMinutes: 9,
          difficulty: "EASY",
          prerequisites: ["bien-va-kieu-du-lieu", "ham-function"],
          objectives: [
            "Viết được hàm toMinutes(\"07:17\") trả về 437",
            "Tính đúng thời lượng 07:17–08:43 là 86 phút",
            "Tính đúng ca qua nửa đêm 23:45 → 00:20 hôm sau là 35 phút, và từ chối khoảng giờ bằng 0",
          ],
          keyPoints: [
            "Đổi \"HH:mm\" thành số phút kể từ 00:00: giờ × 60 + phút",
            "Thời lượng = phút kết thúc − phút bắt đầu",
            "Kết thúc sớm hơn bắt đầu chỉ hợp lệ khi người dùng nói rõ là ngày hôm sau",
          ],
          why: `Lịch học của bạn có những khoảng rất lẻ: **07:17–08:43**, **23:45–00:20**. Muốn biết còn bao nhiêu phút để học, máy phải **tính** được trên giờ.

Nhưng \`"07:17"\` là **chuỗi chữ**, không phải số. Bạn không cộng trừ chữ được, và so sánh chữ còn cho kết quả sai: \`"9:05" < "10:00"\` là \`false\` vì máy so từng ký tự, \`"9"\` đứng sau \`"1"\`.

**Đoán trước:** 07:17 đến 08:43 là bao nhiêu phút? Ghi con số ra giấy rồi đọc tiếp.`,
          what: `Cách đơn giản nhất: đổi mọi mốc giờ thành **số phút kể từ 00:00**.

| Giờ | Cách tính | Phút |
|---|---|---|
| 00:00 | 0 × 60 + 0 | 0 |
| 07:17 | 7 × 60 + 17 | 437 |
| 08:43 | 8 × 60 + 43 | 523 |
| 23:45 | 23 × 60 + 45 | 1425 |

Khi đã là số, **thời lượng = kết thúc − bắt đầu**: 523 − 437 = **86 phút**.

Ca qua nửa đêm (23:45 → 00:20) cho số âm: 20 − 1425 = −1405. Kết thúc ở **ngày hôm sau** nghĩa là cộng thêm một ngày (1440 phút): −1405 + 1440 = **35 phút**. Nhưng máy không được tự đoán "chắc là hôm sau": người dùng phải nói rõ ngày kết thúc. Còn khoảng có thời lượng bằng 0 là nhập sai.`,
          how: `Hai hàm nhỏ là đủ:

~~~js
function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number); // "07:17" → [7, 17]
  return h * 60 + m;
}

function duration(start, end, endsNextDay = false) {
  const minutes = toMinutes(end) - toMinutes(start) + (endsNextDay ? 24 * 60 : 0);
  if (minutes <= 0) throw new Error("Giờ kết thúc phải sau giờ bắt đầu");
  return minutes;
}

console.log(toMinutes("07:17")); // → 437
console.log(duration("07:17", "08:43")); // → 86
console.log(duration("23:45", "00:20", true)); // → 35
~~~

**Lỗi thường gặp**

- Quên \`.map(Number)\`: \`"07" * 60\` vẫn ra 420 vì JavaScript tự đổi kiểu, nhưng \`"7" + 30\` lại ra chuỗi \`"730"\`. Đổi sang số ngay từ đầu cho chắc.
- So sánh chuỗi giờ thay vì so sánh số phút.
- Tự làm tròn: 07:17 không được thành 07:15. Giờ người dùng nhập là dữ liệu, giữ nguyên từng phút.
- Tự cộng 1440 khi thấy số âm mà không hỏi ngày kết thúc.`,
          visualExample: `~~~text
00:00                07:17        08:43                         23:45  24:00/00:00  00:20
  |--------------------|============|-----------------------------|=========|========|
  0                   437          523                          1425      1440    +20
                        └── 86 phút ─┘                             └──── 35 phút ────┘
~~~`,
          realExample: `Mở **Lịch & công việc → Thêm việc**, gõ 07:17 và 08:43: ô bên dưới hiện ngay **86 phút**. Nova tính đúng như hàm \`duration\` ở trên. Khi bạn cần 23:45 → 00:20, bật **Nhiều ngày** và chọn ngày kết thúc là hôm sau, lịch hiện **35 phút** ở cả hai ngày.

**Bài tự làm** (ghi đáp án ra giấy trước khi chạy):
1. \`duration("13:50", "15:05")\` bằng bao nhiêu?
2. Một buổi ôn từ 22:30 tới 01:00 hôm sau dài bao nhiêu phút?
3. \`duration("09:00", "09:00")\` sẽ làm gì?

**Tiêu chí chấm:** (1) 75 · (2) 150 · (3) báo lỗi, không trả về 0 hay 1440.`,
          summary: `- Đổi "HH:mm" thành **phút kể từ 00:00**: giờ × 60 + phút.
- Thời lượng = kết thúc − bắt đầu. 07:17–08:43 = **86 phút**.
- Qua nửa đêm chỉ cộng 1440 khi ngày kết thúc **được nói rõ** là hôm sau: 23:45 → 00:20 = **35 phút**.
- Thời lượng ≤ 0 là nhập sai, phải báo lỗi.

**Nguồn kiểm chứng:** [String.prototype.split – MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/split) · [Number() – MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/Number)`,
          checklist: ["Mình tự tính được 07:17 là 437 phút", "Mình giải thích được vì sao 23:45 → 00:20 là 35 phút", "Mình biết vì sao không được tự làm tròn giờ"],
          tags: ["javascript", "thời gian", "lịch học", "phút", "thực hành"],
          flashcards: [
            ["Đổi \"07:17\" thành số phút kể từ 00:00 thế nào?", "7 × 60 + 17 = 437."],
            ["Thời lượng 07:17–08:43?", "523 − 437 = 86 phút."],
            ["Khi nào được cộng 1440 phút vào thời lượng?", "Chỉ khi người dùng nói rõ giờ kết thúc thuộc ngày hôm sau (vd. 23:45 → 00:20 = 35 phút)."],
          ],
          quiz: [
            { type: "MCQ", prompt: "toMinutes(\"07:17\") trả về bao nhiêu?", options: ["717", "437", "77", "4.37"], answer: 1, explanation: "7 × 60 + 17 = 437. 717 là ghép chữ, không phải số phút.", topic: "Đổi giờ" },
            { type: "PREDICT_OUTPUT", prompt: "Đoạn code in ra gì?", code: "const a = 7 * 60 + 17;\nconst b = 8 * 60 + 43;\nconsole.log(b - a);", options: ["86", "126", "1.26", "46"], answer: 0, explanation: "523 − 437 = 86 phút. 1.26 là trừ kiểu thập phân 8.43 − 7.17, sai đơn vị.", topic: "Thời lượng" },
            { type: "TRUE_FALSE", prompt: "So sánh chuỗi \"9:05\" < \"10:00\" cho kết quả true.", answer: 1, explanation: "Sai. Chuỗi được so từng ký tự: \"9\" đứng sau \"1\" nên kết quả là false. Hãy so sánh số phút.", topic: "Đổi giờ" },
            { type: "FILL_BLANK", prompt: "23:45 tới 00:20 ngày hôm sau dài ____ phút.", answer: ["35", "35 phút"], explanation: "20 − 1425 + 1440 = 35.", topic: "Qua nửa đêm" },
            { type: "SCENARIO", prompt: "Người dùng nhập 09:00–09:00 cùng một ngày. App nên làm gì?", options: ["Lưu thành 0 phút", "Tự hiểu là 24 giờ", "Báo lỗi: giờ kết thúc phải sau giờ bắt đầu", "Tự đổi thành 09:00–10:00"], answer: 2, explanation: "Thời lượng ≤ 0 là nhập sai. Không đoán thay người dùng, không tự sửa giờ.", topic: "Ca biên" },
          ],
        },
        {
          slug: "nova-trung",
          title: "Hai khoảng giờ có trùng nhau không?",
          estMinutes: 10,
          difficulty: "EASY",
          prerequisites: ["nova-phut", "dieu-kien-va-vong-lap"],
          objectives: [
            "Viết được hàm overlaps(a, b) dùng khoảng nửa mở [đầu, cuối)",
            "Giải thích vì sao 09:00–09:30 và 09:30–10:00 không trùng",
            "Tính được số phút trùng: 09:29 chen vào buổi 09:00–09:30 trùng đúng 1 phút",
          ],
          keyPoints: [
            "Khoảng [đầu, cuối): gồm phút đầu, không gồm phút cuối",
            "Trùng khi a.đầu < b.cuối và b.đầu < a.cuối",
            "Số phút trùng = min(cuối) − max(đầu), nhỏ hơn 0 thì là 0",
          ],
          why: `Bạn có buổi học 09:00–09:30, rồi thêm một việc lúc 09:30. Hai việc **nối nhau** chứ không đè lên nhau. Nhưng nếu việc mới bắt đầu 09:29 thì có **một phút** bạn phải ở hai nơi.

Lịch nào cũng phải trả lời câu hỏi này trước khi lưu: **hai khoảng giờ có trùng không?** Trả lời sai thì hoặc chặn nhầm việc hợp lệ, hoặc để lọt lịch trùng.

**Đoán trước:** 09:00–09:30 và 09:30–10:00 có trùng không?`,
          what: `Quy ước dùng trong Nova (và hầu hết lịch): mỗi khoảng là **nửa mở [đầu, cuối)**. Phút đầu thuộc khoảng, phút cuối thì không.

- [09:00, 09:30) gồm các phút 09:00 … 09:29.
- [09:30, 10:00) bắt đầu đúng lúc khoảng trước kết thúc → **không trùng**.
- [09:29, 10:00) có phút 09:29 chung → **trùng 1 phút**.

Hai khoảng a, b **trùng** khi và chỉ khi:

**a.đầu < b.cuối** và **b.đầu < a.cuối** (dấu nhỏ hơn hẳn, không có dấu bằng).`,
          how: `Đổi giờ ra phút (bài trước) rồi so sánh số:

~~~js
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

function overlaps(a, b) {
  return toMin(a[0]) < toMin(b[1]) && toMin(b[0]) < toMin(a[1]);
}

function overlapMinutes(a, b) {
  const start = Math.max(toMin(a[0]), toMin(b[0]));
  const end = Math.min(toMin(a[1]), toMin(b[1]));
  return Math.max(0, end - start);
}

console.log(overlaps(["09:00", "09:30"], ["09:30", "10:00"])); // → false
console.log(overlaps(["09:00", "09:30"], ["09:29", "10:00"])); // → true
console.log(overlapMinutes(["09:00", "09:30"], ["09:29", "10:00"])); // → 1
console.log(overlaps(["08:00", "12:00"], ["09:00", "09:15"])); // → true
~~~

**Lỗi thường gặp**

- Dùng \`<=\`: khi đó hai việc nối nhau 09:30 bị báo trùng, người dùng không xếp được lịch liền mạch.
- Chỉ kiểm tra "đầu của b nằm trong a": bỏ sót trường hợp b bao trọn a (08:00–12:00 chứa 09:00–09:15).
- So sánh chuỗi giờ thay vì số phút.`,
          visualExample: `~~~text
        09:00            09:30            10:00
a       [================)
b1                       [================)     nối nhau → không trùng
b2                     [==================)     09:29 → trùng 1 phút
                       ↑ phút chung
~~~`,
          realExample: `Trong **Lịch & công việc**, thử tạo hai việc 09:00–09:30 và 09:30–10:00: cả hai lưu được. Đổi việc thứ hai thành 09:29: Nova báo **Trùng giờ** và không lưu, vì máy chủ dùng đúng điều kiện \`a.đầu < b.cuối && b.đầu < a.cuối\`.

**Bài tự làm:**
1. 13:00–14:00 và 14:00–14:30 có trùng không?
2. 07:00–08:00 và 07:45–07:50 trùng bao nhiêu phút?
3. Viết lại \`overlaps\` để nhận số phút thay vì chuỗi.

**Tiêu chí chấm:** (1) không · (2) 5 phút · (3) hàm vẫn trả false cho hai khoảng nối nhau.`,
          summary: `- Mỗi khoảng là **[đầu, cuối)**: phút cuối không thuộc khoảng.
- Trùng ⇔ **a.đầu < b.cuối** và **b.đầu < a.cuối**.
- Hai việc nối nhau đúng 09:30 **không trùng**; 09:29 chen vào buổi 09:00–09:30 **trùng 1 phút**.
- Số phút trùng = max(0, min(cuối) − max(đầu)).

**Nguồn kiểm chứng:** [Math.max – MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/max) · [Math.min – MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/min)`,
          checklist: ["Mình giải thích được vì sao 09:30 nối nhau không trùng", "Mình viết được điều kiện trùng bằng hai phép so sánh", "Mình tính được số phút trùng"],
          tags: ["javascript", "thời gian", "lịch học", "trùng giờ", "khoảng thời gian", "thực hành"],
          flashcards: [
            ["Khoảng [09:00, 09:30) có chứa phút 09:30 không?", "Không. Khoảng nửa mở gồm phút đầu, không gồm phút cuối."],
            ["Điều kiện hai khoảng a, b trùng nhau?", "a.đầu < b.cuối và b.đầu < a.cuối."],
            ["09:00–09:30 và 09:29–10:00 trùng bao nhiêu phút?", "min(09:30, 10:00) − max(09:00, 09:29) = 1 phút."],
          ],
          quiz: [
            { type: "TRUE_FALSE", prompt: "Hai việc 09:00–09:30 và 09:30–10:00 bị coi là trùng giờ.", answer: 1, explanation: "Sai. Với khoảng [đầu, cuối), 09:30 không thuộc việc đầu nên hai việc chỉ nối nhau.", topic: "Khoảng nửa mở" },
            { type: "MCQ", prompt: "Điều kiện nào đúng để a và b trùng nhau?", options: ["a.đầu <= b.cuối && b.đầu <= a.cuối", "a.đầu < b.cuối && b.đầu < a.cuối", "a.đầu === b.đầu", "b.đầu nằm giữa a.đầu và a.cuối"], answer: 1, explanation: "Dùng dấu nhỏ hơn hẳn để việc nối nhau không bị báo trùng. Chỉ kiểm tra b.đầu thì bỏ sót trường hợp b bao trọn a.", topic: "Điều kiện trùng" },
            { type: "PREDICT_OUTPUT", prompt: "Đoạn code in ra gì?", code: "const start = Math.max(540, 569); // 09:00, 09:29\nconst end = Math.min(570, 600);   // 09:30, 10:00\nconsole.log(Math.max(0, end - start));", options: ["0", "1", "30", "31"], answer: 1, explanation: "570 − 569 = 1 phút trùng.", topic: "Số phút trùng" },
            { type: "CODE_READING", prompt: "Hàm này sai ở trường hợp nào?", code: "function overlaps(a, b) {\n  return b.start >= a.start && b.start < a.end;\n}", options: ["Hai việc nối nhau", "b bắt đầu trước a nhưng kết thúc sau khi a bắt đầu", "Hai việc giống hệt nhau", "Không sai trường hợp nào"], answer: 1, explanation: "Ví dụ a = 09:00–10:00, b = 08:30–09:15: b.start < a.start nên hàm trả false dù hai việc trùng 15 phút.", topic: "Điều kiện trùng" },
            { type: "FILL_BLANK", prompt: "07:00–08:00 và 07:45–07:50 trùng ____ phút.", answer: ["5", "5 phút"], explanation: "min(08:00, 07:50) − max(07:00, 07:45) = 5.", topic: "Số phút trùng" },
          ],
        },
        {
          slug: "nova-ranh",
          title: "Tìm khoảng rảnh dài nhất",
          estMinutes: 13,
          difficulty: "MEDIUM",
          prerequisites: ["nova-trung", "mang-array"],
          objectives: [
            "Sắp xếp và gộp các khoảng bận chồng nhau",
            "Tìm được khoảng rảnh liên tục dài nhất trong một khung giờ",
            "Xử lý đúng ca biên: việc nằm trọn trong việc khác, việc tràn ra ngoài khung rảnh",
          ],
          keyPoints: [
            "Sắp xếp việc bận theo giờ bắt đầu",
            "Đi từ trái sang phải với một con trỏ: khoảng trống là chỗ việc kế tiếp bắt đầu sau con trỏ",
            "Con trỏ = max(con trỏ, giờ kết thúc) nên việc nằm trọn trong việc khác tự được gộp",
          ],
          why: `Bạn rảnh 08:00–09:00 nhưng có cuộc gọi 08:10–08:40. Còn bao nhiêu phút **liền mạch** để học? Không phải 30 phút: 30 phút đó bị cắt làm hai mảnh 10 và 20.

Học cần khoảng **liên tục**. Gợi ý giờ học của Nova chỉ chọn khoảng trống liền mạch đủ dài cho bài, nên bước đầu tiên là tìm các khoảng trống đó.

**Đoán trước:** khoảng rảnh dài nhất trong ví dụ trên là bao nhiêu phút?`,
          what: `Ý tưởng **quét từ trái sang phải**:

1. Đổi mọi mốc giờ ra phút.
2. **Sắp xếp** việc bận theo giờ bắt đầu.
3. Đặt con trỏ ở đầu khung rảnh. Với mỗi việc bận:
   - nếu việc bắt đầu **sau** con trỏ → khoảng [con trỏ, đầu việc) đang trống;
   - dời con trỏ tới **max(con trỏ, cuối việc)**.
4. Phần từ con trỏ tới cuối khung rảnh cũng là khoảng trống.

Bước "max" làm việc gộp tự động: việc 08:15–08:20 nằm trọn trong 08:10–08:40 không kéo con trỏ lùi lại.`,
          how: `~~~js
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

function longestFree(from, to, busy) {
  const start = toMin(from);
  const end = toMin(to);
  const sorted = busy.map(([s, e]) => [toMin(s), toMin(e)]).sort((a, b) => a[0] - b[0]);
  let cursor = start;
  let best = 0;
  for (const [s, e] of sorted) {
    if (s > cursor) best = Math.max(best, Math.min(s, end) - cursor);
    cursor = Math.max(cursor, e);
    if (cursor >= end) break;
  }
  return Math.max(best, end - cursor, 0);
}

console.log(longestFree("08:00", "09:00", [["08:10", "08:40"]])); // → 20
console.log(longestFree("08:00", "09:00", [["08:10", "08:40"], ["08:15", "08:20"]])); // → 20
console.log(longestFree("08:00", "09:00", [["07:30", "08:10"], ["08:50", "09:30"]])); // → 40
console.log(longestFree("08:00", "09:00", [])); // → 60
~~~

**Lỗi thường gặp**

- Quên sắp xếp: nếu việc 08:40 đứng trước 08:10 trong mảng, con trỏ nhảy lung tung.
- Gán \`cursor = e\` thay vì \`Math.max(cursor, e)\`: việc nằm trọn trong việc khác kéo con trỏ lùi, sinh ra khoảng trống giả.
- Quên phần trống cuối cùng (sau việc bận cuối).
- Không cắt theo khung rảnh: việc bận 08:50–09:30 không được làm khoảng trống âm.`,
          visualExample: `~~~text
khung rảnh   08:00                                         09:00
             [=============================================)
bận                 [08:10 ============ 08:40)
bận (lồng)               [08:15=08:20)
trống        [-10-)                         [------20------)
                                             ↑ dài nhất: 20 phút
~~~`,
          realExample: `Ở **Lịch & công việc → Ngày**, ô **Rảnh** là khung rảnh, các việc trên lịch là khoảng bận. **Gợi ý giờ học** chỉ đặt buổi học vào khoảng trống liền mạch đủ dài, nêu lý do chọn và không tự lưu: bạn bấm **Thêm** thì mới vào lịch, và máy chủ kiểm tra trùng thêm một lần trước khi lưu.

**Bài tự làm:**
1. Rảnh 19:00–22:00, bận 19:30–20:00 và 20:45–21:15. Khoảng dài nhất?
2. Thêm một việc 19:40–19:50 (nằm trọn trong việc 19:30–20:00). Kết quả có đổi không?
3. Sửa hàm để trả về **giờ bắt đầu** của khoảng dài nhất thay vì độ dài.

**Tiêu chí chấm:** (1) 45 phút (20:00–20:45 hoặc 21:15–22:00) · (2) không đổi · (3) hàm trả "20:00" và giải thích vì sao chọn khoảng đầu khi bằng nhau.`,
          summary: `- Đổi ra phút → **sắp xếp** → quét với con trỏ.
- Khoảng trống xuất hiện khi việc kế tiếp **bắt đầu sau** con trỏ.
- Con trỏ = **max(con trỏ, cuối việc)**: việc lồng nhau được gộp tự động.
- Rảnh 08:00–09:00, bận 08:10–08:40 → khoảng liền mạch dài nhất **20 phút**.

**Nguồn kiểm chứng:** [Array.prototype.sort – MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort) · Kleinberg & Tardos, *Algorithm Design* (2005), chương 4: thuật toán tham lam cho bài toán khoảng thời gian.`,
          checklist: ["Mình giải thích được vì sao phải sắp xếp trước", "Mình chỉ ra được vì sao cần Math.max khi dời con trỏ", "Mình tự giải được ví dụ 08:00–09:00 ra 20 phút"],
          tags: ["javascript", "thuật toán", "lịch học", "khoảng rảnh", "mảng", "thực hành"],
          flashcards: [
            ["Bước đầu tiên khi tìm khoảng rảnh từ danh sách việc bận?", "Đổi ra phút rồi sắp xếp việc bận theo giờ bắt đầu."],
            ["Vì sao dời con trỏ bằng Math.max(con trỏ, cuối việc)?", "Để việc nằm trọn trong việc khác không kéo con trỏ lùi lại (tự gộp khoảng chồng nhau)."],
            ["Rảnh 08:00–09:00, bận 08:10–08:40: khoảng liền mạch dài nhất?", "20 phút (08:40–09:00)."],
          ],
          quiz: [
            { type: "FILL_BLANK", prompt: "Rảnh 08:00–09:00, bận 08:10–08:40. Khoảng rảnh liền mạch dài nhất là ____ phút.", answer: ["20", "20 phút"], explanation: "Hai mảnh trống: 08:00–08:10 (10) và 08:40–09:00 (20).", topic: "Khoảng rảnh" },
            { type: "MCQ", prompt: "Vì sao phải sắp xếp việc bận theo giờ bắt đầu?", options: ["Để code chạy nhanh hơn", "Để con trỏ chỉ đi một chiều từ sáng tới tối", "Vì JavaScript bắt buộc", "Để loại việc trùng"], answer: 1, explanation: "Thuật toán quét giả định việc đến theo thứ tự thời gian; không sắp xếp thì khoảng trống tính sai.", topic: "Sắp xếp" },
            { type: "CODE_READING", prompt: "Dòng nào gây sai khi có việc nằm trọn trong việc khác?", code: "for (const [s, e] of sorted) {\n  if (s > cursor) best = Math.max(best, s - cursor);\n  cursor = e;\n}", options: ["if (s > cursor)", "best = Math.max(best, s - cursor)", "cursor = e", "for (const [s, e] of sorted)"], answer: 2, explanation: "Việc 08:15–08:20 nằm trong 08:10–08:40 kéo con trỏ lùi về 08:20, tạo khoảng trống giả 08:20–08:40. Phải là cursor = Math.max(cursor, e).", topic: "Gộp khoảng" },
            { type: "PREDICT_OUTPUT", prompt: "Với hàm longestFree trong bài, dòng này in ra gì?", code: "console.log(longestFree(\"08:00\", \"09:00\", [[\"08:10\", \"08:40\"], [\"08:15\", \"08:20\"]]));", options: ["10", "20", "25", "30"], answer: 1, explanation: "Việc 08:15–08:20 nằm trọn trong 08:10–08:40 nên không đổi kết quả: vẫn là 20.", topic: "Gộp khoảng" },
            { type: "SCENARIO", prompt: "Không còn khoảng trống nào đủ 13 phút cho bài tiếp theo hôm nay. Gợi ý học nên làm gì?", options: ["Tự dời một việc đã xác nhận để lấy chỗ", "Đề xuất bài ngắn hơn hoặc ngày khác", "Vẫn xếp 13 phút đè lên việc khác", "Không làm gì và không giải thích"], answer: 1, explanation: "Không tự dời lịch người dùng đã xác nhận. Đề xuất phương án vừa với khoảng trống hoặc ngày khác, kèm lý do.", topic: "Gợi ý lịch" },
          ],
        },
      ],
    },
  ],
};
