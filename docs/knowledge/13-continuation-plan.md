# 13 — Kế hoạch tiếp tục

## Cách tiếp tục ở phiên làm việc sau (không phụ thuộc trí nhớ hội thoại)

1. `npm run kb:check`: xem `docs/knowledge/08-data-quality-report.md` để biết trạng thái hiện tại.
2. Đọc `knowledge/README.md` (quy ước) và `docs/knowledge/12-known-limitations.md`.
3. Thêm nguồn vào `knowledge/catalog/sources.jsonl` (giấy phép `UNKNOWN_LICENSE` cho tới khi đọc legal notice), chạy `npm run kb:fetch -- --only <SRC>`, rồi **đọc** văn bản ở `knowledge/raw-authorized/…/*.text.txt`.
4. Viết claim, evidence (trích đoạn nguyên văn), test case, KU, câu hỏi; chạy `npm run kb:all`; sửa đến khi gate không còn lỗi.
5. Checkpoint của pipeline tải nằm ở `knowledge/checkpoints/` (local); tiến độ dữ liệu nằm trong Git.

## Mục tiêu A — Massive Knowledge Foundation (dài hạn)

| Batch | Nội dung | Nguồn ưu tiên (cần kiểm giấy phép trước) |
|---|---|---|
| 1 | Hoàn tất SQL Foundation (SELECT, DML, constraint, JOIN, index); Programming Fundamentals; Java; OOP; DSA; Web; Git | PostgreSQL/SQLite docs, Pro Git (git-scm.com/book), dev.java, docs.oracle.com, MDN, OpenDSA |
| 2 | C#/ASP.NET Core, JS/TS, Frontend, Backend, REST, SE | learn.microsoft.com, tc39.es, typescriptlang.org, react.dev, RFC 9110 |
| 3 | OS, mạng, mobile, Flutter/Dart, Linux | RFC editor, docs.flutter.dev, dart.dev, developer.android.com |
| 4 | Docker, DevOps, cloud, system design, security | docs.docker.com, kubernetes.io, OWASP, NIST CSRC |
| 5 | Data science, AI, ML, professional skills | OpenStax, arXiv/OpenAlex (siêu dữ liệu), giáo trình mở |

Mỗi batch: tìm nguồn → kiểm giấy phép → taxonomy → claim/evidence → test → gate → staging → báo cáo. Chỉ chuyển batch khi pipeline ổn định. Metadata của batch sau thu thập song song được, nhưng không tự xuất bản.

## Mục tiêu B — Bộ dữ liệu cho vòng sơ loại (≈ 6 ngày)

1. **Người có chuyên môn duyệt** 21 KU của SQL Foundation (SELECT, JOIN, Aggregate, DML, Constraint, Transactions) trên `/admin/knowledge`. Đây là việc quan trọng nhất để chuyển từ PREVIEW sang APPROVED.
2. ~~Mở rộng sang SELECT/WHERE, constraint, JOIN~~ — đã xong (9 KU). DML (4 KU) và Aggregate (3 KU) cũng đã xong — SQL Foundation đủ 6 topic. Đã thêm bài học `them-sua-xoa-du-lieu` và `gom-nhom-group-by` cho phần DML/Aggregate. Bài `transaction-nang-cao` (SAVEPOINT, mức cô lập, SQLite) đã xong và trang bài học đã hiển thị "Nguồn tham chiếu" ở bước Tóm tắt (chỉ KU đã PUBLISHED). Subquery/CTE (`KU-SQL-SUBQ-001/002`, `KU-SQL-CTE-001/002`, bài `truy-van-con-cte`) và index (`KU-SQL-INDEX-001/002`, bài `chi-muc-index`) đã xong. Tiếp theo: nâng cấp giao diện trang quản trị; các chủ đề SQL còn thiếu (hàm cửa sổ, VIEW, MERGE).
3. Thêm nguồn độc lập thứ hai (một giáo trình mở có giấy phép rõ) để có `MULTIPLE_SOURCES_SUPPORTED`.
4. Bước publish: câu hỏi APPROVED → `QuizQuestion` (seed idempotent theo `question_id`); ~~hiển thị "Nguồn tham chiếu" trên trang bài học qua `publishedUnitsForLesson`~~ — đã xong. ~~Đưa câu hỏi PUBLISHED vào `QuizQuestion`~~ — đã xong theo phương án B (`14-quiz-publishing-proposal.md`). Còn lại: hỗ trợ `MULTIPLE_SELECT`; chủ dự án duyệt nội dung theo `15-ai-verification-report.md` (nút duyệt hàng loạt ở `/admin/knowledge`).
5. Demo kịch bản: dashboard → KU → claim → trích đoạn → mở tài liệu gốc → test PASS trên PostgreSQL/SQLite → lộ trình tô-pô → câu hỏi gắn LO.

## Việc cần người có chuyên môn xác minh

- Mức độ hỗ trợ của 152 trích đoạn đối với 101 claim.
- Rationale của 36 quan hệ graph (đặc biệt các cạnh REQUIRES).
- 87 câu hỏi (độ khó, tính mơ hồ, lựa chọn nhiễu) và 10 bài thực hành.
- Ánh xạ CS2023 của 15 domain.
- Chính sách giấy phép (`licensing-policy.md`): nên có người am hiểu pháp lý xem trước khi thương mại hóa.
