# 12 — Hạn chế đã biết

1. **Chưa có chuyên gia duyệt.** Mọi KU, câu hỏi, bài thực hành và cạnh graph đang ở `PENDING_REVIEW`. Đánh giá "trích đoạn hỗ trợ claim" là của AI agent (`reviewer_type = AI_AGENT`). Toàn bộ là **PREVIEW**: không được trình bày là đã được chuyên gia phê duyệt.
2. **Quy mô nhỏ.** Batch 0 chỉ phủ 1 topic (SQL Transactions) với 5 KU. Các chỉ tiêu dài hạn (500+ topic, 5.000+ KU, 10.000+ câu hỏi) chưa đạt và không được "lấp" bằng dữ liệu sinh tự động.
3. **Độc lập nguồn.** Bằng chứng đến từ hai nhà xuất bản (PostgreSQL, SQLite), mỗi claim do một bộ tài liệu hỗ trợ, nên `MULTIPLE_SOURCES_SUPPORTED` = 0. Chưa có giáo trình đại học hay chuẩn ISO SQL làm nguồn thứ hai; chuẩn ISO/IEC 9075 là tài liệu trả phí và chưa được truy cập.
4. **Claim chưa test kỹ thuật** (xem 08-data-quality-report.md): Durability (cần mô phỏng crash), các claim SQLite về nhiều kết nối đồng thời (một writer, DEFERRED, SERIALIZABLE giữa kết nối), và khuyến nghị về thư viện client.
5. **Phạm vi phiên bản.** Nội dung ghim PostgreSQL 18 trong khi PostgreSQL 19 đã phát hành (19/11/2026). Chưa đối chiếu thay đổi của bản 19.
6. **Mức mặc định READ COMMITTED** (TC-0014) được kiểm trên cụm có cấu hình mặc định; cụm đã đổi `default_transaction_isolation` sẽ cho kết quả khác (claim đã ghi rõ điều này).
7. **Pipeline:** chỉ tách HTML và text; chưa có PDF, API hay Git; chưa xử lý sitemap. Chưa kiểm tra lại robots.txt định kỳ trong cùng một lần chạy dài.
8. **Taxonomy:** ánh xạ CS2023 do AI đề xuất; chưa đối chiếu chương trình đào tạo của các trường Việt Nam; giấy phép tài liệu CS2023 chưa xác minh.
9. **Giao diện quản trị:** trang `/admin/knowledge` đã build thành công và lớp service đã chạy thử trên DB thật, nhưng chưa được xem trực quan bằng tài khoản admin trong trình duyệt ở phiên làm việc này.
10. Câu điền khuyết chấp nhận các dạng đồng nghĩa (`START TRANSACTION`, `BEGIN WORK`…) dựa trên tài liệu, nhưng bộ chấm điểm hiện tại của NOVA (`src/lib/grading.ts`) chưa được kiểm với các dạng này.
