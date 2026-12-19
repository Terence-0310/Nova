# Kết quả 100 ca kiểm thử như sinh viên dùng thật

Sinh tự động bởi `tests/qa100/report.mjs` từ JSON của từng ca. Không sửa tay.

- **Trước:** 06ed685 (bản gốc, trước khi sửa)
- **Sau:** feat/nova-learning-upgrade (sau khi sửa, 19/12/2026)
- Môi trường: server production (`next build` + `next start`) cổng 3100, DB QA riêng `nova_e2e`, Chromium (Playwright), giờ máy Asia/Ho_Chi_Minh, server chạy TZ=UTC. Mỗi ca một tài khoản QA mới (đăng ký thật), không đụng dữ liệu người dùng thật.

| | Đạt | Lỗi | Bị chặn | Chưa chạy |
|---|---|---|---|---|
| Trước | 39 | 61 | 0 | 0 |
| Sau | 100 | 0 | 0 | 0 |

Một ca **Đạt** khi mọi điều kiện kiểm tra trong ca đều đúng (kể cả không tràn ngang ở kích thước đó). Chỉ một điều kiện sai là **Lỗi**. Đây là số liệu kiểm thử chức năng, không phải tỉ lệ hài lòng hay học thành công.

## Theo luồng

| Mã | Luồng | Điều kiện đạt | Trước | Sau |
|---|---|---|---|---|
| 001–010 | Bắt đầu từ số 0 | Đăng ký, chọn mục tiêu và mở đúng bài đầu. Lộ trình không có bài trùng. | 9/10 | 10/10 |
| 011–020 | Học trong 5 phút | Mở phiên ngắn, dừng, tải lại rồi tiếp tục đúng bước. Không cộng trùng XP. | 9/10 | 10/10 |
| 021–030 | Vừa học vừa làm | Thêm việc từ Tổng quan. Đúng ngày, loại và giờ khi mở lại trong lịch. | 10/10 | 10/10 |
| 031–040 | Ôn thi | Tìm Programming Fundamentals, lọc, mở bài và quay lại đúng danh sách. | 0/10 | 10/10 |
| 041–050 | Xem hành trình | Tìm “Biến và kiểu dữ liệu”, giải thích được điều kiện mở khóa trước và sau khi qua bài. | 5/10 | 10/10 |
| 051–060 | Học và thi lại | Thử sức sai rồi đúng. Nộp quiz 1/5 rồi 5/5. Kiểm tra 4 lỗi đã sửa, tiến độ, XP và bài tiếp. | 0/10 | 10/10 |
| 061–070 | Ôn thẻ | Từ tài khoản chưa có thẻ, học đến bước thẻ nhớ. Ôn 1 trong 4 thẻ, tải lại còn 3 thẻ đến hạn. | 0/10 | 10/10 |
| 071–080 | Xếp giờ học | Tạo khoảng bận, nhận gợi ý không trùng. Bấm hai lần vẫn chỉ tạo một buổi. | 0/10 | 10/10 |
| 081–090 | Quản lý giờ lẻ | Tạo 07:17–08:43, sửa qua ngày rồi xóa. Kiểm tra từng chế độ xem và dữ liệu sau tải lại. | 6/10 | 10/10 |
| 091–100 | Dùng Kanban | Thêm thẻ, chuyển Cần làm → Đang làm → Xong. Mở lại và đối chiếu danh sách, thống kê. | 0/10 | 10/10 |

## Điều kiện không đạt (số ca)

| Điều kiện | Trước | Sau |
|---|---|---|
| Quay lại vẫn giữ bộ lọc Chưa bắt đầu | 10 | 0 |
| Trạng thái trống nêu lý do (từ khóa/bộ lọc đang dùng) | 10 | 0 |
| Bài có mục Thử sức | 10 | 0 |
| Khi chữa bài có hiện lại đoạn code của câu có code | 10 | 0 |
| Lời nhắn không nhắc “HOW” | 10 | 0 |
| Tab Cần ôn không báo “trống” như chưa từng sai mà nêu 4 câu đã sửa | 10 | 0 |
| Không báo “đã ôn đủ” khi chưa có thẻ nào | 10 | 0 |
| Nêu đúng: chưa có thẻ, thẻ có khi học tới bước Thẻ nhớ | 10 | 0 |
| Không hiện lỗi trùng giờ khó hiểu cho người dùng | 10 | 0 |
| Sau tải lại thẻ vẫn ở Xong | 10 | 0 |
| Máy chủ: DONE và có thời điểm hoàn thành | 10 | 0 |
| Học tiếp mở bài “Biến và kiểu dữ liệu” | 7 | 0 |
| Bài hiện tại và bài tiếp theo nằm trong màn hình đầu | 5 | 0 |
| Chế độ Tháng: thấy việc sau khi tải lại | 4 | 0 |
| Không tràn ngang ở bài học | 2 | 0 |
| Không tràn ngang ở Ôn tập trống | 1 | 0 |
| Không tràn ngang ở Ôn tập | 1 | 0 |
| Thẻ ở Xong | 1 | 0 |

## Chi tiết từng ca

JSON đầy đủ (thao tác, dữ liệu vào, từng điều kiện, lỗi console): `before/results/NNN.json`, `after/results/NNN.json`.

| Mã | Luồng | Màn hình | Trước | Sau | Thực tế (sau) |
|---|---|---|---|---|---|
| 001 | Bắt đầu từ số 0 | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 002 | Bắt đầu từ số 0 | 360×800 | PASS | PASS | Đạt mọi điều kiện |
| 003 | Bắt đầu từ số 0 | 390×844 | PASS | PASS | Đạt mọi điều kiện |
| 004 | Bắt đầu từ số 0 | 430×932 | PASS | PASS | Đạt mọi điều kiện |
| 005 | Bắt đầu từ số 0 | 768×1024 | PASS | PASS | Đạt mọi điều kiện |
| 006 | Bắt đầu từ số 0 | 1024×768 | PASS | PASS | Đạt mọi điều kiện |
| 007 | Bắt đầu từ số 0 | 1280×720 | PASS | PASS | Đạt mọi điều kiện |
| 008 | Bắt đầu từ số 0 | 1366×768 | PASS | PASS | Đạt mọi điều kiện |
| 009 | Bắt đầu từ số 0 | 1440×900 | PASS | PASS | Đạt mọi điều kiện |
| 010 | Bắt đầu từ số 0 | 1920×1080 | PASS | PASS | Đạt mọi điều kiện |
| 011 | Học trong 5 phút | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 012 | Học trong 5 phút | 360×800 | PASS | PASS | Đạt mọi điều kiện |
| 013 | Học trong 5 phút | 390×844 | PASS | PASS | Đạt mọi điều kiện |
| 014 | Học trong 5 phút | 430×932 | PASS | PASS | Đạt mọi điều kiện |
| 015 | Học trong 5 phút | 768×1024 | PASS | PASS | Đạt mọi điều kiện |
| 016 | Học trong 5 phút | 1024×768 | PASS | PASS | Đạt mọi điều kiện |
| 017 | Học trong 5 phút | 1280×720 | PASS | PASS | Đạt mọi điều kiện |
| 018 | Học trong 5 phút | 1366×768 | PASS | PASS | Đạt mọi điều kiện |
| 019 | Học trong 5 phút | 1440×900 | PASS | PASS | Đạt mọi điều kiện |
| 020 | Học trong 5 phút | 1920×1080 | PASS | PASS | Đạt mọi điều kiện |
| 021 | Vừa học vừa làm | 320×568 | PASS | PASS | Đạt mọi điều kiện |
| 022 | Vừa học vừa làm | 360×800 | PASS | PASS | Đạt mọi điều kiện |
| 023 | Vừa học vừa làm | 390×844 | PASS | PASS | Đạt mọi điều kiện |
| 024 | Vừa học vừa làm | 430×932 | PASS | PASS | Đạt mọi điều kiện |
| 025 | Vừa học vừa làm | 768×1024 | PASS | PASS | Đạt mọi điều kiện |
| 026 | Vừa học vừa làm | 1024×768 | PASS | PASS | Đạt mọi điều kiện |
| 027 | Vừa học vừa làm | 1280×720 | PASS | PASS | Đạt mọi điều kiện |
| 028 | Vừa học vừa làm | 1366×768 | PASS | PASS | Đạt mọi điều kiện |
| 029 | Vừa học vừa làm | 1440×900 | PASS | PASS | Đạt mọi điều kiện |
| 030 | Vừa học vừa làm | 1920×1080 | PASS | PASS | Đạt mọi điều kiện |
| 031 | Ôn thi | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 032 | Ôn thi | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 033 | Ôn thi | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 034 | Ôn thi | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 035 | Ôn thi | 768×1024 | FAIL | PASS | Đạt mọi điều kiện |
| 036 | Ôn thi | 1024×768 | FAIL | PASS | Đạt mọi điều kiện |
| 037 | Ôn thi | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 038 | Ôn thi | 1366×768 | FAIL | PASS | Đạt mọi điều kiện |
| 039 | Ôn thi | 1440×900 | FAIL | PASS | Đạt mọi điều kiện |
| 040 | Ôn thi | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện |
| 041 | Xem hành trình | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 042 | Xem hành trình | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 043 | Xem hành trình | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 044 | Xem hành trình | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 045 | Xem hành trình | 768×1024 | PASS | PASS | Đạt mọi điều kiện |
| 046 | Xem hành trình | 1024×768 | PASS | PASS | Đạt mọi điều kiện |
| 047 | Xem hành trình | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 048 | Xem hành trình | 1366×768 | PASS | PASS | Đạt mọi điều kiện |
| 049 | Xem hành trình | 1440×900 | PASS | PASS | Đạt mọi điều kiện |
| 050 | Xem hành trình | 1920×1080 | PASS | PASS | Đạt mọi điều kiện |
| 051 | Học và thi lại | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 052 | Học và thi lại | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 053 | Học và thi lại | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 054 | Học và thi lại | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 055 | Học và thi lại | 768×1024 | FAIL | PASS | Đạt mọi điều kiện |
| 056 | Học và thi lại | 1024×768 | FAIL | PASS | Đạt mọi điều kiện |
| 057 | Học và thi lại | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 058 | Học và thi lại | 1366×768 | FAIL | PASS | Đạt mọi điều kiện |
| 059 | Học và thi lại | 1440×900 | FAIL | PASS | Đạt mọi điều kiện |
| 060 | Học và thi lại | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện |
| 061 | Ôn thẻ | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 062 | Ôn thẻ | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 063 | Ôn thẻ | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 064 | Ôn thẻ | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 065 | Ôn thẻ | 768×1024 | FAIL | PASS | Đạt mọi điều kiện |
| 066 | Ôn thẻ | 1024×768 | FAIL | PASS | Đạt mọi điều kiện |
| 067 | Ôn thẻ | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 068 | Ôn thẻ | 1366×768 | FAIL | PASS | Đạt mọi điều kiện |
| 069 | Ôn thẻ | 1440×900 | FAIL | PASS | Đạt mọi điều kiện |
| 070 | Ôn thẻ | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện |
| 071 | Xếp giờ học | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 072 | Xếp giờ học | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 073 | Xếp giờ học | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 074 | Xếp giờ học | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 075 | Xếp giờ học | 768×1024 | FAIL | PASS | Đạt mọi điều kiện |
| 076 | Xếp giờ học | 1024×768 | FAIL | PASS | Đạt mọi điều kiện |
| 077 | Xếp giờ học | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 078 | Xếp giờ học | 1366×768 | FAIL | PASS | Đạt mọi điều kiện |
| 079 | Xếp giờ học | 1440×900 | FAIL | PASS | Đạt mọi điều kiện |
| 080 | Xếp giờ học | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện |
| 081 | Quản lý giờ lẻ | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 082 | Quản lý giờ lẻ | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 083 | Quản lý giờ lẻ | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 084 | Quản lý giờ lẻ | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 085 | Quản lý giờ lẻ | 768×1024 | PASS | PASS | Đạt mọi điều kiện |
| 086 | Quản lý giờ lẻ | 1024×768 | PASS | PASS | Đạt mọi điều kiện |
| 087 | Quản lý giờ lẻ | 1280×720 | PASS | PASS | Đạt mọi điều kiện |
| 088 | Quản lý giờ lẻ | 1366×768 | PASS | PASS | Đạt mọi điều kiện |
| 089 | Quản lý giờ lẻ | 1440×900 | PASS | PASS | Đạt mọi điều kiện |
| 090 | Quản lý giờ lẻ | 1920×1080 | PASS | PASS | Đạt mọi điều kiện |
| 091 | Dùng Kanban | 320×568 | FAIL | PASS | Đạt mọi điều kiện |
| 092 | Dùng Kanban | 360×800 | FAIL | PASS | Đạt mọi điều kiện |
| 093 | Dùng Kanban | 390×844 | FAIL | PASS | Đạt mọi điều kiện |
| 094 | Dùng Kanban | 430×932 | FAIL | PASS | Đạt mọi điều kiện |
| 095 | Dùng Kanban | 768×1024 | FAIL | PASS | Đạt mọi điều kiện |
| 096 | Dùng Kanban | 1024×768 | FAIL | PASS | Đạt mọi điều kiện |
| 097 | Dùng Kanban | 1280×720 | FAIL | PASS | Đạt mọi điều kiện |
| 098 | Dùng Kanban | 1366×768 | FAIL | PASS | Đạt mọi điều kiện |
| 099 | Dùng Kanban | 1440×900 | FAIL | PASS | Đạt mọi điều kiện |
| 100 | Dùng Kanban | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện |

## Taskbar (rail desktop 1440px và thanh điều hướng di động 390px)

**Không khác biệt:** vị trí, kích thước, màu nền, gradient, màu chữ, viền, bo góc, cỡ chữ, bóng đổ và thời lượng chuyển động của mọi phần tử trong taskbar giống hệt trước khi sửa (42 phần tử được đo).

## Kiểm tra bàn giao bổ sung (đăng xuất, hai tài khoản, lỗi mạng, zoom 200%)

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| đăng xuất: về trang đăng nhập, API trả 401, quay lại không vào được dashboard | PASS |  |
| hai tài khoản QA: B không thấy, không sửa, không xóa được việc và ghi chú của A | PASS |  |
| lỗi mạng khi đổi cột Kanban: báo lỗi, thẻ trở về cột cũ; có mạng lại thì đổi được | PASS |  |
| lỗi mạng khi tạo việc: form không đóng, giữ nguyên tên đã nhập, báo lỗi rõ; thử lại thì lưu được đúng một việc | PASS |  |
| zoom 200% (CSS 640×360): các trang chính không tràn ngang, taskbar vẫn dùng được | PASS |  |
| zoom 200% (CSS 683×384): các trang chính không tràn ngang, taskbar vẫn dùng được | PASS |  |
| zoom 200% (CSS 960×540): các trang chính không tràn ngang, taskbar vẫn dùng được | PASS |  |

