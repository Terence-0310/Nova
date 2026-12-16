# 05 — Chính sách xác minh và quality gate

## Xác minh ở cấp claim

Mỗi claim chỉ nêu **một** khẳng định trong **một phạm vi** (`scope`, ví dụ "PostgreSQL 18", "SQLite 3", "PostgreSQL 18 so với chuẩn SQL"). Không gộp các khẳng định có phiên bản hay điều kiện khác nhau. Ví dụ: hành vi khi gặp lỗi ràng buộc được tách thành hai claim, `CL-SQL-TXN-003-04` (PostgreSQL: transaction chuyển sang aborted) và `CL-SQL-TXN-005-06` (SQLite: chỉ hủy câu lệnh lỗi).

Mức xác minh do `kb:verify` **suy ra tất định**, không ghi tay:

| Mức | Điều kiện |
|---|---|
| PRIMARY_SOURCE_SUPPORTED | ≥ 1 evidence `SUPPORTS` có trích đoạn khớp snapshot, từ nguồn A_PRIMARY |
| MULTIPLE_SOURCES_SUPPORTED | ≥ 2 evidence `SUPPORTS` từ **các nhà xuất bản khác nhau**. Nhiều trang của cùng một bộ tài liệu, hoặc trang sao chép lại cùng một tài liệu, không phải nguồn độc lập |
| TECHNICALLY_TESTED | Mọi test case của claim đều PASS (và có ít nhất 1 test) |
| HUMAN_REVIEWED | Chỉ sinh ra từ quyết định của người trong `KnowledgeReview`. Validator **từ chối** nếu dataset tự ghi |
| DISPUTED / OUTDATED / REJECTED | Người đặt thủ công. Gate chặn xuất bản |
| UNVERIFIED | Không đạt mức nào ở trên |

AI agent đồng thuận với nhau **không** phải là bằng chứng. Máy chỉ chứng minh được rằng trích đoạn *có tồn tại* trong tài liệu gốc. Việc trích đoạn *hỗ trợ* claim là đánh giá của người đọc, ghi ở `reviewer_type` (hiện tại là `AI_AGENT`).

## Mâu thuẫn

Không chọn theo số đông. Phải kiểm phiên bản, ngữ cảnh, nền tảng và thẩm quyền; lưu mọi bằng chứng (kể cả `CONTRADICTS`) và đánh dấu DISPUTED nếu chưa giải quyết được. Gate cảnh báo khi có evidence CONTRADICTS, và DISPUTED chặn trạng thái SOURCE_CHECKED.

## Quality gate (`kb:gate`)

Kiểm tra trên toàn dataset:

- Schema và định dạng stable ID, ID trùng, URL nguồn trùng (sau chuẩn hóa).
- Toàn vẹn tham chiếu: taxonomy cha–con đúng cấp; KU → topic; claim ↔ KU; evidence ↔ claim/source; câu hỏi → LO/KU/evidence/test (không kiểm tra kiến thức nằm ngoài learning objective); bài học NOVA được liên kết phải tồn tại (khi import).
- Evidence NOT_FOUND hoặc chưa có `snapshot_hash` → lỗi.
- Câu dự đoán output: `expected_output` phải khớp kỳ vọng của một test case thật.
- Bộ đáp án được đối chiếu bằng máy (`knowledge/lib/answer-key.ts`): `expected_output` và từng lựa chọn được đưa về dạng bảng (hàng × ô; ô rỗng ≡ `NULL`; hàng nối bằng `, ` hoặc ` và `) rồi so đúng thứ tự hàng. Gate báo **lỗi** khi đáp án được đánh dấu không khớp output thật (`WRONG_KEY`) hoặc khi có hơn một lựa chọn khớp (`AMBIGUOUS`); báo cảnh báo khi không lựa chọn nào biểu diễn được output (`UNCHECKABLE`).
- Câu hỏi: đáp án nằm trong phạm vi lựa chọn, không có lựa chọn trùng, MULTIPLE_SELECT không trùng index, có bằng chứng hoặc test.
- Graph: tự tham chiếu, cạnh trùng, node không tồn tại, chu trình REQUIRES, REQUIRES thiếu rationale.
- Gần trùng (Jaccard 3-gram ≥ 0,8) giữa câu hỏi, claim, KU → cảnh báo.
- **Bản quyền:** chuỗi 10 từ trùng nguyên văn giữa nội dung NOVA (giải thích, ví dụ, câu hỏi) và nguồn được trích. Nếu giấy phép cho phép thì cảnh báo; nếu không thì lỗi.

## Vòng đời trạng thái

```
DRAFT → SOURCE_CHECKED → TECHNICALLY_VALIDATED → PENDING_REVIEW   (tự động, do kb:gate)
PENDING_REVIEW → APPROVED → PUBLISHED                              (chỉ admin, qua KnowledgeReview)
              ↘ NEEDS_REVISION / REJECTED                          (admin, bắt buộc ghi lý do)
PUBLISHED → (gỡ xuất bản / quarantine) → NEEDS_REVISION
```

- Gate không bao giờ ghi APPROVED/PUBLISHED và không ghi đè trạng thái do người đặt.
- Test pass **không** đồng nghĩa với được xuất bản.
- Nội dung bị sửa sau khi duyệt thì quyết định duyệt hết hiệu lực (so `contentHash`).
- Chưa có chuyên gia duyệt thì nội dung ở chế độ **PREVIEW** trong trang quản trị, có nhãn rõ ràng, và không đến tay người học.

## Kiểm thử kỹ thuật (§16)

- PASS / FAIL / NOT_TESTED / NOT_APPLICABLE / ENVIRONMENT_UNAVAILABLE. Không bao giờ ghi PASS khi chưa thực thi.
- SQL chạy trên database sandbox riêng (`nova_kb_sandbox`), mỗi test có một schema tạm và xóa sau khi chạy. Test isolation dùng **hai phiên psql thật**. Mỗi bước có timeout 8 giây (bị khóa chờ thì FAIL, không treo).
- Tiến trình con chỉ nhận PATH và chuỗi kết nối sandbox, không nhận biến môi trường bí mật nào khác. Chỉ chạy SQL do NOVA viết, không chạy code tải từ nguồn ngoài.
- Bộ **đối chứng âm** (`knowledge/tests/negative-controls/`) gồm 5 test cố tình sai, và phải FAIL cả 5. Bộ này chứng minh harness phát hiện được kết quả sai.
