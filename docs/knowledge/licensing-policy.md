# Chính sách giấy phép và sử dụng dữ liệu (Licensing Policy)

NOVA hướng tới thương mại hóa, nên quyền sử dụng được quản lý **độc lập** với độ tin cậy chuyên môn. Một nguồn có thể rất đáng tin nhưng không được phép tái sử dụng.

## Phân loại (`license.category`)

| Mã | Ý nghĩa | Được làm gì trong kho thương mại |
|---|---|---|
| COMMERCIAL_REUSE_ALLOWED | Giấy phép cho phép dùng thương mại | Trích làm bằng chứng, lưu snapshot (nếu `raw_storage_allowed`), dùng ý tưởng; vẫn ghi nguồn khi giấy phép yêu cầu |
| ATTRIBUTION_REQUIRED | Cho phép nhưng bắt buộc ghi công | Như trên, bắt buộc hiển thị nguồn |
| SHARE_ALIKE_REQUIRED | CC BY-SA và tương tự | Chỉ tích hợp khi chấp nhận nghĩa vụ share-alike cho phần phái sinh; mặc định chỉ trích làm bằng chứng |
| NON_COMMERCIAL_ONLY | CC BY-NC… | **Cách ly**: không dùng cho dữ liệu phục vụ sản phẩm thương mại |
| NO_DERIVATIVES | CC BY-ND… | Không tạo phái sinh; chỉ liên kết |
| REFERENCE_ONLY | Chỉ tham chiếu (sách thương mại, tài liệu bản quyền) | Lưu metadata, liên kết, mục lục công khai nếu được phép; không lưu toàn văn |
| UNKNOWN_LICENSE | Chưa xác minh | Chỉ metadata và liên kết; **không** coi là cho phép |
| RESTRICTED_CONTENT | Cấm tái sử dụng hoặc truy cập có điều kiện | Không nhập nội dung |

Các cờ `commercial_use_allowed`, `redistribution_allowed`, `derivative_use_allowed`, `attribution_required`, `raw_storage_allowed` nhận ba giá trị `true` / `false` / `null`, trong đó `null` = chưa xác định và bị xử lý như **không cho phép**. Mỗi phân loại phải có `license.evidence`, là câu trích nguyên văn từ legal notice đã tải.

## Quy tắc bắt buộc

1. Không đánh đồng giấy phép mã nguồn với giấy phép tài liệu. Ví dụ: SQLite ghi rõ "code **and documentation**" là public domain, nên tài liệu được tính; với các dự án khác phải kiểm riêng phần tài liệu.
2. Open Access không đồng nghĩa với được tái sử dụng thương mại.
3. Dịch sang tiếng Việt hoặc viết lại bằng AI **không** xóa được nghĩa vụ bản quyền.
4. Không tải sách lậu, không vượt paywall, không tóm tắt cả cuốn sách theo cấu trúc chương để thay thế sách gốc.
5. Trích đoạn bằng chứng ngắn (≤ 300 ký tự) và chỉ để kiểm chứng, không xuất bản như nội dung bài học.
6. Văn bản giải thích, ví dụ và câu hỏi do NOVA tự viết (`license_status = NOVA_ORIGINAL`). Quality gate chặn sao chép nguyên văn (chuỗi 10 từ).
7. Nguồn có `attribution_required = true` (ví dụ PostgreSQL License yêu cầu giữ copyright notice trong mọi bản sao) phải được hiển thị nguồn khi nội dung liên quan được xuất bản.

Báo cáo theo từng nguồn: `source-license-report.md` (sinh tự động). Tóm tắt: `07-licensing-report.md`.
