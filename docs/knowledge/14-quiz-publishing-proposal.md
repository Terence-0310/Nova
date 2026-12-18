# 14 — Phương án đưa câu hỏi tri thức đã xuất bản vào quiz

> Trạng thái: **đã triển khai phương án B (2026-12-18).** Câu kiểm chứng không tính vào điểm bài và trạng thái “Đã vững”. Chi tiết triển khai ở mục cuối.

## Bối cảnh

- Dataset có 108 câu hỏi (`KnowledgeAssessment`), tất cả đang `PENDING_REVIEW`. Chỉ câu được admin chuyển sang `PUBLISHED` mới được tới tay người học (`docs/knowledge/05-verification-policy.md`).
- Quiz của bài học nằm ở `QuizQuestion`, do `prisma/seed.ts` sinh từ `prisma/content/*.ts` với khóa `<slug>#q<n>`.

## Ràng buộc phát hiện khi đọc code

1. **Seed xóa câu lạ.** Mỗi lần `npm run db:seed`, `deleteMany({ quizId, key: { notIn: keys } })` xóa mọi câu không có trong file nội dung. Nếu thêm câu tri thức vào cùng quiz, lần seed kế tiếp sẽ xóa chúng.
2. **Xóa câu là xóa dữ liệu người học.** `AttemptAnswer` và `MistakeRecord` trỏ tới `QuizQuestion` với `onDelete: Cascade`. Gỡ một câu đã xuất bản bằng cách xóa sẽ mất câu trả lời và sổ lỗi sai — trái quy tắc "không đụng tiến độ học".
3. **Điểm bài học tính trên mọi câu của quiz.** `/api/quiz/submit` chấm toàn bộ `quizQuestion` của `quizId`; "Đã vững" cần ≥ 90%. Thêm câu vào quiz sẽ đổi mẫu số, và `bestScore` cũ không còn so được với điểm mới.
4. **Trùng nội dung.** Các bài SQL (`bang-va-select` … `chi-muc-index`) có câu quiz viết tay bám đúng các test của dataset, nên nhiều câu tri thức gần trùng với câu đã có trong bài.
5. **Khác kiểu câu hỏi.** Bộ chấm (`src/lib/grading.ts`) hỗ trợ MCQ, TRUE_FALSE, FILL_BLANK, PREDICT_OUTPUT, CODE_READING, SCENARIO. Dataset có thêm `MULTIPLE_CHOICE` (18), `DEBUGGING` (8) — đổi tên là dùng được — và `MULTIPLE_SELECT` (2) — chưa chấm được.
6. **Duyệt gắn với nội dung.** `kb:import` hạ một câu `PUBLISHED` về `PENDING_REVIEW` khi `contentHash` đổi. Bản trong quiz phải theo kịp: hết `PUBLISHED` thì người học không thấy nữa.

## Các phương án

| | A. Ghép thẳng vào quiz bài học | **B. Bộ "Câu hỏi kiểm chứng" tách khỏi điểm bài (khuyến nghị)** | C. Câu tri thức thay thế câu viết tay tương ứng |
|---|---|---|---|
| Cách làm | Thêm câu PUBLISHED vào `Quiz` của bài | Lưu cùng bảng `QuizQuestion` nhưng đánh dấu `source = KNOWLEDGE`; quiz bài học chỉ chấm `source = LESSON` | Câu trong `prisma/content` khai báo `kb: "Q-…"`; khi câu đó PUBLISHED thì seed dùng bản tri thức |
| Điểm/"Đã vững" hiện có | **Đổi** (mẫu số tăng) | Giữ nguyên | Giữ số câu, đổi nội dung câu |
| Trùng câu | Có | Có thể có, nhưng ở phần riêng | Không |
| Sổ lỗi sai, ôn tập | Có | Có (cùng `MistakeRecord`) | Có |
| Công sức | Thấp | Vừa | Cao (phải ghép cặp từng câu bằng tay) |
| Rủi ro dữ liệu | Cao | Thấp | Vừa: đổi nội dung câu mà vẫn giữ `AttemptAnswer` cũ |

**Khuyến nghị: B.** Không đổi ý nghĩa điểm và trạng thái "Đã vững" hiện có, không xóa dữ liệu người học. Phương án này cũng cho người học thấy rõ đâu là câu đã được chuyên gia duyệt kèm nguồn. Có thể làm C sau, cho từng cặp câu, khi đã có nhiều câu PUBLISHED.

## Thiết kế chi tiết cho phương án B

### 1. Migration (chỉ thêm — sao lưu trước bằng `npm run backup`)

```prisma
model QuizQuestion {
  // … giữ nguyên các trường hiện có
  source       String    @default("LESSON") // LESSON | KNOWLEDGE
  kbQuestionId String?   @unique             // question_id trong dataset
  retiredAt    DateTime?                     // ẩn khỏi người học, KHÔNG xóa (giữ AttemptAnswer/MistakeRecord)
}
```

### 2. Sửa seed (bắt buộc, kể cả nếu chọn A)

Giới hạn lệnh xóa vào câu do seed quản lý: `deleteMany({ where: { quizId, source: "LESSON", key: { notIn: keys } } })`.

### 3. Đồng bộ `npm run kb:publish` (chạy cuối `kb:import`, idempotent)

Với mỗi `KnowledgeAssessment`:

- **Đang `PUBLISHED`:** chọn bài học bằng `lesson_slugs[0]` của KU đầu tiên trong `ku_ids` (KU không gắn bài thì bỏ qua và ghi log). Sau đó upsert `QuizQuestion` với `key = "kb:<question_id>"`, `source = "KNOWLEDGE"` và `retiredAt = null`.
- **Không còn `PUBLISHED`** (bị gỡ, hoặc nội dung đổi nên hết hiệu lực duyệt): đặt `retiredAt = now()`. Không xóa.
- **Ánh xạ kiểu:** `MULTIPLE_CHOICE → MCQ`, `DEBUGGING → CODE_READING`; các kiểu còn lại giữ nguyên. `MULTIPLE_SELECT` tạm bỏ qua (giai đoạn 2: bộ chấm nhận mảng chỉ số, giao diện chọn nhiều).
- `answer`/`options` mã hóa giống `encodeQuestion` của seed. `explanation` lấy `explanation_vi`; `topic` lấy tên KU.

### 4. Đọc và chấm

- Trang bài học và `/api/quiz/submit` ở chế độ `LESSON` lọc `source = "LESSON"`, nên điểm cũ không đổi.
- Thêm khối "Câu hỏi kiểm chứng" ở bước Tóm tắt, ngay dưới "Nguồn tham chiếu". Chấm bằng chế độ mới `KNOWLEDGE_PRACTICE` (`QuizAttempt.kind` đã là chuỗi nên không cần migration). Câu sai vào Sổ lỗi sai như bình thường. Lượt làm này không cập nhật `bestScore` hay trạng thái bài.
- Mọi truy vấn cho người học thêm `retiredAt: null`. Chế độ ôn lỗi sai bỏ qua câu đã `retiredAt`, nhưng vẫn giữ bản ghi.
- Mỗi câu hiện nhãn "Đã duyệt" kèm liên kết nguồn (`evidence_ids` → `anchor_url`) và môi trường test (`TECHNICALLY_TESTED` trên PostgreSQL 18.6 / SQLite 3.53.4).

### 5. Kiểm thử cần có

- Unit: hàm ánh xạ assessment → `QuizQuestion` (đổi kiểu, mã hóa đáp án, bỏ qua `MULTIPLE_SELECT`).
- Unit: chọn bài học từ `ku_ids` → `lesson_slugs`.
- E2E: admin xuất bản một câu → câu hiện ở bài học. Học viên làm sai → câu vào Sổ lỗi sai. Admin gỡ xuất bản → câu biến mất nhưng `MistakeRecord` vẫn còn. Chạy `db:seed` lại → câu tri thức không bị xóa.

## Cần chủ dự án quyết định

1. Chọn B (khuyến nghị), A hay C.
2. Câu kiểm chứng có được tính vào điểm "Đã vững" không. Đề xuất: không.
3. Có hỗ trợ `MULTIPLE_SELECT` ngay hay để giai đoạn 2.

Trước khi có ít nhất một câu `PUBLISHED`, phần giao diện mới không hiển thị gì. Bước đầu tiên có giá trị thật vẫn là duyệt nội dung trên `/admin/knowledge`.


## Đã triển khai (phương án B)

- Migration `20261218100000_quiz_knowledge_source`: thêm `QuizQuestion.source` (`LESSON`/`KNOWLEDGE`, mặc định `LESSON`), `kbQuestionId` (unique), `retiredAt`.
- `knowledge/lib/quiz-sync.ts`: câu `PUBLISHED` → `QuizQuestion` khóa `kb:<question_id>`; câu thôi xuất bản được ẩn bằng `retiredAt` (không xóa, giữ lịch sử làm bài và Sổ lỗi sai). Chạy sau `kb:import` và sau mỗi quyết định duyệt câu hỏi ở `/admin/knowledge`.
- Seed chỉ xóa câu `source = LESSON`, nên không đụng câu kiểm chứng.
- Chế độ nộp bài `KNOWLEDGE_PRACTICE`: ghi lượt làm và lỗi sai, **không** cập nhật tiến độ bài; lỗi sai của câu kiểm chứng không tính vào ngưỡng “Cần ôn lại”. Điểm bài, “Đạt” và “Đã vững” chỉ dựa trên câu `LESSON`.
- `MULTIPLE_SELECT` chưa hỗ trợ (bị bỏ qua khi đồng bộ) — giai đoạn 2.
- Kiểm thử: `tests/unit/quiz-sync.test.ts`, `tests/e2e/knowledge-quiz.spec.ts` (duyệt → xuất bản → luyện tập → không ảnh hưởng trạng thái → thôi xuất bản → seed lại).
