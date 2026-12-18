# 15 — Báo cáo kiểm chứng tri thức (AI agent, 2026-12-18)

> Người thực hiện: AI agent (Claude). Đây **không** phải duyệt chuyên môn của con người và không ghi trạng thái `APPROVED`/`PUBLISHED`. Admin dùng báo cáo này làm căn cứ khi duyệt ở `/admin/knowledge`.
> Dataset sau khi sửa: **0.1.12**. Các phiên bản sau đó chỉ khác ở thời điểm kiểm tra lại nguồn (`last_verified_at`). Nội dung đã kiểm chứng được khóa bằng hash của từng bản ghi trong `knowledge/reports/ai-verification.json` — 27 KU, 125 claim, 201 evidence, 125 test, 108 câu hỏi, 13 bài tập, 46 quan hệ.

## 1. Kiểm bằng máy (lặp lại được bằng `npm run kb:all`)

| Kiểm tra | Kết quả |
|---|---|
| Trích đoạn có nguyên văn trong bản tài liệu đã tải (`kb:verify`) | 201/201 khớp |
| Test kỹ thuật chạy thật (PostgreSQL 18.6, SQLite 3.53.4) | 125/125 PASS, 0 FAIL |
| Đối chứng âm (5 test cố tình sai phải FAIL) | 5/5 FAIL như mong đợi |
| Quality gate: chép nguyên văn ≥ 10 từ, đáp án câu dự đoán output, câu gần trùng | 0 lỗi, 0 cảnh báo |
| 50 câu PREDICT_OUTPUT: `expected_output` trùng đúng kỳ vọng của test đã PASS, đúng một phương án khớp | Đạt |

## 2. Rà soát bằng cách đọc (máy không kiểm được)

Đã đọc từng mục và đối chiếu ý nghĩa:
- 125 claim: trích đoạn có thật sự nói đúng điều claim nói không, và phạm vi (PostgreSQL / SQLite / chung) có đúng không.
- Phần giải thích của 27 KU.
- 58 câu không phải PREDICT_OUTPUT: đáp án có đúng không, có đúng một đáp án không, phần giải thích có chính xác không.
- 13 bài tập và lý do của 46 quan hệ trong đồ thị tri thức.

### Lỗi tìm thấy và đã sửa

| Mục | Vấn đề | Cách sửa |
|---|---|---|
| `CL-SQL-DML-003-07` | **Sai nội dung**: claim gợi ý "bọc RETURNING trong truy vấn có ORDER BY" để có thứ tự. Nhưng tài liệu SQLite nói RETURNING chỉ dùng được ở câu lệnh cấp cao nhất và không có cách nào ép thứ tự. | Viết lại claim. Thêm EV-0200 và EV-0201 làm trích đoạn chứng minh. |
| `CL-SQL-QUERY-001-01` | Phần "nhiều bảng trong FROM thì nối chéo" và "ORDER BY, LIMIT ở cuối" chưa có trích đoạn nào. | Thêm EV-0191, EV-0192, EV-0193 và gắn vào `Q-SQLQUERY-0001`. |
| `CL-SQL-CTE-001-03` | Phần "không đệ quy, không có tác dụng phụ" và "MATERIALIZED / NOT MATERIALIZED" chưa có trích đoạn. | Thêm EV-0195, EV-0196. |
| `CL-SQL-CTE-002-01` | Phần "dạng chung: không đệ quy, UNION/UNION ALL, đệ quy" chưa có trích đoạn. | Thêm EV-0197. |
| `CL-SQL-INDEX-001-03` | Phần "index ít dùng nên xóa" chưa có trích đoạn. | Thêm EV-0194. |
| `CL-SQL-SUBQ-001-01` | Phần "trả về một cột" chưa có trích đoạn. | Thêm EV-0198. |
| `CL-SQL-INDEX-001-04` | Claim nhắc EXPLAIN của PostgreSQL nhưng phạm vi chỉ ghi SQLite. | Thêm EV-0199 (tài liệu PostgreSQL). Đổi phạm vi thành chung (PostgreSQL 18 và SQLite 3). |
| `Q-SQLDML-0014` | **Có hai đáp án đúng**: `DO UPDATE SET user_id = excluded.user_id` cũng "không lỗi, không ghi trùng". | Đề bài thêm yêu cầu "không sửa gì vào hàng đã có". Phần giải thích nêu vì sao DO UPDATE thừa. |
| `Q-SQLTXN-0011` | Phần giải thích đưa ra định lý CAP mà không có nguồn. | Bỏ ý về CAP, chỉ nói hai phương án đó không thuộc ACID. |
| `Q-SQLDML-0016` | Đề bài thiếu giả thiết "sku là khóa chính", trong khi đáp án dựa vào lỗi trùng khóa. | Bổ sung giả thiết vào đề. |
| `Q-SQLSUBQ-0004` | Đề bài thiếu giả thiết "bảng có nhiều hàng". | Bổ sung giả thiết vào đề. |
| `Q-SQLSUBQ-0001/0002/0008`, `Q-SQLCTE-0001` | Dữ liệu không ghi id nên khó suy ra kết quả. | Ghi rõ `(id, name, price)`, khớp với dữ liệu của test. |
| `Q-SQLIDX-0003/0006/0007` | Đề bài hỏi riêng PostgreSQL nhưng phiên bản áp dụng ghi cả SQLite. | Sửa thành `PostgreSQL 18`. |
| `KU-SQL-CTE-002` | Nguyên lý ghi "UNION ALL" là cách duy nhất; tài liệu cho phép cả UNION. | Sửa thành "UNION hoặc UNION ALL". |
| `KU-SQL-CTE-001` | Câu "không phải view" dễ hiểu nhầm vì SQLite mô tả CTE "như một view tạm". | Sửa thành "không được lưu lại như bảng hay view". |

## 3. Kết luận theo KU

**Đạt** nghĩa là: sau khi sửa, AI agent không thấy điểm sai; mọi claim đều có trích đoạn khớp tài liệu chính thức; mọi claim kiểm được bằng lệnh đều có test PASS.
**Đạt — có phần chỉ dựa trên tài liệu** nghĩa là: có claim đúng theo tài liệu nhưng không thể chạy lệnh để chứng minh (cần mô phỏng crash, nhiều kết nối đồng thời, đo hiệu năng, hoặc kết quả vốn không tất định).

| KU | Bài học | Kết luận | Claim chỉ dựa trên tài liệu |
|---|---|---|---|
| KU-SQL-TXN-001 Transaction | bang-va-select | Đạt — có phần chỉ dựa trên tài liệu | 001-05 (thư viện client tự gửi BEGIN) |
| KU-SQL-TXN-002 ACID | bang-va-select | Đạt — có phần chỉ dựa trên tài liệu | 002-01, 002-05 (Durability: cần mô phỏng crash) |
| KU-SQL-TXN-003 Savepoint | transaction-nang-cao | Đạt | — |
| KU-SQL-TXN-004 Isolation level | transaction-nang-cao | Đạt | — |
| KU-SQL-TXN-005 Transaction SQLite | transaction-nang-cao | Đạt — có phần chỉ dựa trên tài liệu | 005-03/04/05 (cần nhiều kết nối đồng thời) |
| KU-SQL-QUERY-001 Thứ tự xử lý SELECT | bang-va-select | Đạt — có phần chỉ dựa trên tài liệu | 001-03/04 (thứ tự hàng khi không có ORDER BY) |
| KU-SQL-QUERY-002 WHERE và NULL | where-orderby-join | Đạt | — |
| KU-SQL-QUERY-003 ORDER BY và NULL | where-orderby-join | Đạt | — |
| KU-SQL-JOIN-001/002/003 | where-orderby-join | Đạt | — |
| KU-SQL-CONSTRAINT-001/002/003 | bang-va-select, where-orderby-join | Đạt | — |
| KU-SQL-DML-001 INSERT | them-sua-xoa-du-lieu | Đạt | — |
| KU-SQL-DML-002 UPDATE/DELETE | them-sua-xoa-du-lieu | Đạt — có phần chỉ dựa trên tài liệu | 002-06 (nguyên tắc thiết kế) |
| KU-SQL-DML-003 RETURNING | them-sua-xoa-du-lieu | Đạt (sau khi sửa 003-07) — có phần chỉ dựa trên tài liệu | 003-06 (không thuộc chuẩn SQL), 003-07 (thứ tự tùy ý) |
| KU-SQL-DML-004 UPSERT | them-sua-xoa-du-lieu | Đạt — có phần chỉ dựa trên tài liệu | 004-06 (tính nguyên tử khi chạy đồng thời) |
| KU-SQL-AGG-001/002/003 | gom-nhom-group-by | Đạt | — |
| KU-SQL-SUBQ-001/002 | truy-van-con-cte | Đạt | — |
| KU-SQL-CTE-001 | truy-van-con-cte | Đạt — có phần chỉ dựa trên tài liệu | 001-03 (gộp CTE / MATERIALIZED) |
| KU-SQL-CTE-002 | truy-van-con-cte | Đạt | — |
| KU-SQL-INDEX-001 | chi-muc-index | Đạt — có phần chỉ dựa trên tài liệu | 001-03 (chi phí ghi), 001-05 (index nhiều cột) |
| KU-SQL-INDEX-002 | chi-muc-index | Đạt | — |

**Câu hỏi:** 108/108 đạt sau khi sửa.
- 2 câu `MULTIPLE_SELECT` (`Q-SQLTXN-0011`, `Q-SQLCONSTR-0001`) có nội dung đúng nhưng chưa vào quiz được; hỗ trợ dạng câu này để ở giai đoạn 2.
- Một số câu dựa trên claim chỉ có bằng chứng tài liệu: `Q-SQLTXN-0005`, `-0006`, `-0026`, `-0027`; `Q-SQLQUERY-0004`; `Q-SQLDML-0016`; `Q-SQLIDX-0002`.

**Bài tập:** 13/13 đạt. Mỗi bài có test với kết quả PASS.

**Quan hệ trong đồ thị tri thức:** 46/46 có lý do hợp lý.

## 4. Cách duyệt

- Biên bản máy đọc được: `knowledge/reports/ai-verification.json`. File này liệt kê 148 bản ghi (27 KU, 108 câu hỏi, 13 bài tập), mỗi bản ghi kèm hash nội dung lúc kiểm chứng. Tạo lại file bằng `npx tsx knowledge/scripts/record-ai-verification.ts --report <báo cáo>`, và chỉ tạo lại sau khi đã rà soát lại.
- Ở `/admin/knowledge`, thẻ **Duyệt hàng loạt theo báo cáo kiểm chứng** cần quyền `knowledge.review`:
  1. Tick ô xác nhận đã đọc báo cáo.
  2. Bấm **Phê duyệt** để chuyển các mục `PENDING_REVIEW` → `APPROVED`.
  3. Bấm **Xuất bản** để chuyển các mục `APPROVED` → `PUBLISHED`. Câu hỏi sẽ vào quiz dưới dạng câu kiểm chứng.
- Mỗi mục được ghi một `KnowledgeReview` mang tên người bấm, với ghi chú "Duyệt hàng loạt theo biên bản kiểm chứng AI …".
- Mục có nội dung khác hash trong biên bản (bị sửa sau khi kiểm chứng) hoặc chưa có trong biên bản thì không được duyệt hàng loạt; phải duyệt từng mục ở trang chi tiết.

## 5. Giới hạn của lần kiểm chứng này

- AI agent đọc đối chiếu với tài liệu chính thức. Lần kiểm này không thay thế chuyên gia, và không đánh giá chất lượng sư phạm (độ khó, thứ tự dạy).
- Một số nhận định trong phần `limitations` và `use_cases` của KU là diễn giải sư phạm của NOVA, chưa có trích dẫn. Ví dụ: "tạo quá nhiều savepoint tốn tài nguyên", "transaction dài giữ khóa lâu". Các nhận định này không được dùng làm đáp án câu hỏi.
- Kết quả test chỉ chứng minh hành vi trên PostgreSQL 18.6 và SQLite 3.53.4.
