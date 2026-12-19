# Kế hoạch mở rộng khóa học (mục 6 của yêu cầu 19/12/2026)

Đây là **kế hoạch**, không phải 240 bài đã viết. Số bài hiện có đếm từ `prisma/content` (seed), ngày 19/12/2026.

## 1. Kiểm kê hiện trạng: 20 module, 75 bài (trước đợt 1)

| Nhóm kiến thức | Bài đang có (module · số bài) | Đề xuất | Còn thiếu | Sản phẩm sinh viên tự làm |
|---|---|---|---|---|
| Tư duy và thuật toán | Problem Solving Basics · 2; JavaScript thực hành – Tự làm lịch học · 3 (đổi phút, trùng giờ, khoảng rảnh) | 20 | ~15 | Tìm giờ học phù hợp, giải thích ca biên |
| JavaScript chuyên sâu | JavaScript Fundamentals · 3; TypeScript Basics · 2 | 25 | ~20 | Lọc và cập nhật danh sách công việc |
| HTML, CSS, responsive | HTML/CSS Basics · 2; Web Fundamentals · 2 | 20 | ~16 | Dựng lịch co giãn từ 320 px |
| React và Next.js | React/Next.js Basics · 2 | 25 | ~23 | Màn hình tiến độ có trạng thái tải và lỗi |
| Java Core và OOP | OOP Basics · 1; Nova 05 (2 bài Java/OOP đầu) | 30 | ~27 | Mô hình hóa lớp học, bài học, đăng ký |
| Cơ sở dữ liệu và SQL | SQL & Database Basics · 7; Nova 02 · 5; Nova 04 · 7; Nova DB L00–L14 · 15 (một phần trùng chủ đề) | 30 | Đủ số lượng, **thiếu** chủ đề truy vấn theo thời gian (tiến độ theo tuần, múi giờ) | Thiết kế dữ liệu, truy vấn tiến độ theo tuần |
| Spring Boot và REST API | Nova 05 · 4 bài Spring | 25 | ~21 | API lưu lịch theo tài khoản và kiểm thử |
| Dart và Flutter | Nova 06 · 4 | 35 | ~31; **thiếu** xử lý mất mạng | Ứng dụng lịch học có xử lý mất mạng |
| Git, Docker, triển khai | Git & Tooling Basics · 2; Nova 03 · 4; Nova 07 · 2; Nova DB (Git, Docker) | 15 | ~7; **thiếu** hoàn tác/khôi phục an toàn | Đóng gói bản thử và thực hiện khôi phục |
| Phỏng vấn thực tập | Nova 07 (1 bài vấn đáp) | 15 | ~14 | Trình bày dự án, giải thích quyết định kỹ thuật |
| **Tổng** | **75** | **240** | **~165** | |

Ghi chú: các module Nova (đồ án) đi sâu một hệ thống marketplace cụ thể, nên phần nền tảng cho người mất gốc (JS, HTML/CSS, React, Java) còn mỏng nhất.

## 2. Đợt đầu: một bài mẫu cho SQL, Git, Flutter

Chọn đúng chỗ còn thiếu sau khi đối chiếu (bảng trên):

| Nhóm | Bài mẫu đề xuất | Vì sao chọn | Cách kiểm chứng đáp án |
|---|---|---|---|
| SQL | Đếm phút học theo tuần (`date_trunc('week', …)`, `GROUP BY`, múi giờ `Asia/Ho_Chi_Minh`) | Chưa bài nào dạy gộp theo thời gian; chính là trang Thống kê của Nova | Chạy trên PostgreSQL 18 local (sandbox), so khớp từng kết quả |
| Git | Lỡ commit sai: `git restore`, `git revert` (không viết lại lịch sử đã đẩy) | 2 bài Git hiện có dạy commit/branch, chưa dạy khôi phục | Chạy kịch bản trong repo tạm, so `git log`/nội dung tệp |
| Flutter (Dart) | Mất mạng vẫn xem được lịch: `try/catch` quanh `Future`, trả bản lưu sẵn, báo "đang offline" | Nova 06 dạy gọi API nhưng không dạy khi API lỗi | Chạy `dart run` với hàm gọi mạng giả lập lỗi, so output |

Mỗi bài theo đúng khung bài hiện có (Vì sao → Là gì → Cách làm → Ví dụ → Thử sức → Quiz 5 câu → 3 flashcard). Chỉ nhân rộng khi: ví dụ chạy đúng trên công cụ thật, bài không trùng nội dung đang có, và câu hỏi đo được khả năng **vận dụng** (cho tình huống mới, hỏi kết quả hoặc lỗi), không chỉ nhớ định nghĩa.

**Trạng thái (19/12/2026): đã làm 3 bài mẫu** trong module mới "Lịch học thực chiến: SQL, Git, mất mạng" (`prisma/content/07-lich-hoc-mau.ts`), sau đợt 1 tổng là 21 module, 78 bài. Kiểm chứng: `npx tsx scripts/verify-sample-lessons.mjs` chạy thật SQL trên PostgreSQL 18, kịch bản git trong thư mục tạm và `dart run` → 3 PASS. Chưa nhân rộng: cần người dạy thật duyệt nội dung và đo xem câu hỏi có phân loại được người hiểu và chưa hiểu không.

## 3. Đợt tiếp: phần cần hạ tầng mới trước khi mở cho người học

| Hạng mục | Cần gì mới | Rủi ro nếu mở sớm |
|---|---|---|
| Phòng thực hành chạy code | Sandbox cách ly (container/microVM riêng mỗi lần chạy), giới hạn CPU/RAM/thời gian, không mạng, hàng đợi | Chạy code người dùng trên server ứng dụng = lỗ hổng thực thi mã từ xa |
| Kiểm tra đầu vào bài tự làm | Bộ test ẩn cho từng bài, chấm trong sandbox trên | Chấm bằng so chuỗi dễ sai, sinh viên mất động lực |
| Gợi ý học theo lỗi thường gặp | Gắn nhãn lỗi cho từng lựa chọn sai (đã có dữ liệu "Thử sức" và sổ lỗi sai) → đề xuất bài ôn | Gợi ý sai bài làm người học rối thêm |
| Ôn lại sau một ngày | Đã có SRS thẻ nhớ; cần thêm thông báo đúng giờ (Asia/Ho_Chi_Minh) và tôn trọng giờ yên lặng | Thông báo dồn dập gây khó chịu |
| Đồ án xuyên suốt | Repo mẫu + tiêu chí chấm theo mốc; dùng lại bài toán "lịch học" | Đồ án quá lớn làm người mất gốc bỏ cuộc: cần chia mốc ≤ 30 phút |
