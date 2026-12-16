# 11 — Hướng dẫn tích hợp với NOVA Learning

## Chạy trên máy dev

```bash
npm run db:local            # (hoặc tự bật cụm PostgreSQL local)
npx prisma migrate deploy   # áp dụng migration knowledge_repository (chỉ thêm bảng)
npm run kb:all              # test kỹ thuật → verify → gate → manifest → reports → import
```

Snapshot tài liệu nguồn không nằm trong Git. Trên máy mới, nên chạy `npm run kb:fetch` trước `kb:verify` để **tái kiểm** trích đoạn với tài liệu gốc. Nếu chưa tải, `kb:verify` giữ kết quả của lần kiểm trước cho những evidence có `snapshot_hash` trùng `content_hash` hiện tại của nguồn, và in cảnh báo "chưa tái kiểm". Nó không coi đó là vừa kiểm lại, và `last_verified_at` không đổi. Nếu tài liệu gốc đã thay đổi (hash khác), evidence không còn được tính cho tới khi tải và kiểm lại.

## Production

1. Sao lưu: `npm run backup`.
2. `npx prisma migrate deploy` (migration chỉ CREATE TABLE, không động vào dữ liệu học).
3. `npm run kb:import -- --dry-run`, kiểm tra số lượng, rồi `npm run kb:import`.
4. Không chạy `kb:test` trên production: harness sẽ tạo database sandbox `nova_kb_sandbox` trên máy chủ PostgreSQL đang dùng. Chạy test ở dev/CI rồi commit `knowledge/reports/technical-results.jsonl`.

## Điểm tích hợp đã có

| Nhu cầu (§24) | Hiện trạng |
|---|---|
| Liên kết KU ↔ bài học hiện có | `KnowledgeLessonLink` (theo `Lesson.slug`) + node `LESSON:<slug>` trong graph |
| Liên kết câu hỏi ↔ learning objective | `Assessment.lo_id` (gate bắt buộc LO tồn tại) |
| Tra cứu nguồn tham chiếu | `/admin/knowledge/<KU>`: claim → trích đoạn → nguồn → giấy phép |
| Thuật ngữ Việt–Anh | `title_vi` / `term_en` / `aliases` của KU; `statement_vi` / `statement_en` của claim |
| Lộ trình từ graph, phát hiện thiếu kiến thức | `learningPath`, `skillGaps`, `knowledgeGaps()` |
| Dashboard chất lượng | `/admin/knowledge` (đếm trực tiếp từ DB) |
| Kiểm duyệt, xuất bản, quarantine | `POST /api/admin/knowledge/review` (admin), UI ở trang chi tiết KU |
| Hiển thị cho người học | `publishedUnitsForLesson(slug)`: **chỉ trả về PUBLISHED**. Chưa gắn vào trang bài học vì chưa có nội dung nào được duyệt; gắn khi có |

## Chưa làm (có chủ đích)

- Chưa chuyển câu hỏi tri thức vào bảng `QuizQuestion` đang dùng: phải chờ được duyệt. Khi có, viết bước "publish → QuizQuestion" dùng `key = question_id` để seed idempotent.
- Chưa có bảng `user_mastery` theo KU. Thiết kế đề xuất: (`userId`, `kuId`, `mastery 0–1`, `evidence: attempts`), cập nhật từ `AttemptAnswer` của các câu hỏi đã xuất bản.
- Không thay đổi giao diện người học. Không thêm chatbot, mạng xã hội hay marketplace.
