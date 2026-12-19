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

Ảnh chụp nằm trong `before/shots` và `after/shots` (tên tệp bắt đầu bằng mã ca). JSON đầy đủ (thao tác, dữ liệu vào, từng điều kiện, lỗi console): `before/results/NNN.json`, `after/results/NNN.json`.

| Mã | Luồng | Màn hình | Trước | Sau | Thực tế (sau) | Ảnh sau |
|---|---|---|---|---|---|---|
| 001 | Bắt đầu từ số 0 | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/001-lesson.png) |
| 002 | Bắt đầu từ số 0 | 360×800 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/002-lesson.png) |
| 003 | Bắt đầu từ số 0 | 390×844 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/003-lesson.png) |
| 004 | Bắt đầu từ số 0 | 430×932 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/004-lesson.png) |
| 005 | Bắt đầu từ số 0 | 768×1024 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/005-lesson.png) |
| 006 | Bắt đầu từ số 0 | 1024×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/006-lesson.png) |
| 007 | Bắt đầu từ số 0 | 1280×720 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/007-lesson.png) |
| 008 | Bắt đầu từ số 0 | 1366×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/008-lesson.png) |
| 009 | Bắt đầu từ số 0 | 1440×900 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/009-lesson.png) |
| 010 | Bắt đầu từ số 0 | 1920×1080 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/010-lesson.png) |
| 011 | Học trong 5 phút | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/011-resume.png) |
| 012 | Học trong 5 phút | 360×800 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/012-resume.png) |
| 013 | Học trong 5 phút | 390×844 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/013-resume.png) |
| 014 | Học trong 5 phút | 430×932 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/014-resume.png) |
| 015 | Học trong 5 phút | 768×1024 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/015-resume.png) |
| 016 | Học trong 5 phút | 1024×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/016-resume.png) |
| 017 | Học trong 5 phút | 1280×720 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/017-resume.png) |
| 018 | Học trong 5 phút | 1366×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/018-resume.png) |
| 019 | Học trong 5 phút | 1440×900 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/019-resume.png) |
| 020 | Học trong 5 phút | 1920×1080 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/020-resume.png) |
| 021 | Vừa học vừa làm | 320×568 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/021-planner-day.png) |
| 022 | Vừa học vừa làm | 360×800 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/022-planner-day.png) |
| 023 | Vừa học vừa làm | 390×844 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/023-planner-day.png) |
| 024 | Vừa học vừa làm | 430×932 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/024-planner-day.png) |
| 025 | Vừa học vừa làm | 768×1024 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/025-planner-day.png) |
| 026 | Vừa học vừa làm | 1024×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/026-planner-day.png) |
| 027 | Vừa học vừa làm | 1280×720 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/027-planner-day.png) |
| 028 | Vừa học vừa làm | 1366×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/028-planner-day.png) |
| 029 | Vừa học vừa làm | 1440×900 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/029-planner-day.png) |
| 030 | Vừa học vừa làm | 1920×1080 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/030-planner-day.png) |
| 031 | Ôn thi | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/031-catalog-back.png) |
| 032 | Ôn thi | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/032-catalog-back.png) |
| 033 | Ôn thi | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/033-catalog-back.png) |
| 034 | Ôn thi | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/034-catalog-back.png) |
| 035 | Ôn thi | 768×1024 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/035-catalog-back.png) |
| 036 | Ôn thi | 1024×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/036-catalog-back.png) |
| 037 | Ôn thi | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/037-catalog-back.png) |
| 038 | Ôn thi | 1366×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/038-catalog-back.png) |
| 039 | Ôn thi | 1440×900 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/039-catalog-back.png) |
| 040 | Ôn thi | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/040-catalog-back.png) |
| 041 | Xem hành trình | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/041-journey-after.png) |
| 042 | Xem hành trình | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/042-journey-after.png) |
| 043 | Xem hành trình | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/043-journey-after.png) |
| 044 | Xem hành trình | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/044-journey-after.png) |
| 045 | Xem hành trình | 768×1024 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/045-journey-after.png) |
| 046 | Xem hành trình | 1024×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/046-journey-after.png) |
| 047 | Xem hành trình | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/047-journey-after.png) |
| 048 | Xem hành trình | 1366×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/048-journey-after.png) |
| 049 | Xem hành trình | 1440×900 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/049-journey-after.png) |
| 050 | Xem hành trình | 1920×1080 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/050-journey-after.png) |
| 051 | Học và thi lại | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/051-mistakes.png) |
| 052 | Học và thi lại | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/052-mistakes.png) |
| 053 | Học và thi lại | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/053-mistakes.png) |
| 054 | Học và thi lại | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/054-mistakes.png) |
| 055 | Học và thi lại | 768×1024 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/055-mistakes.png) |
| 056 | Học và thi lại | 1024×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/056-mistakes.png) |
| 057 | Học và thi lại | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/057-mistakes.png) |
| 058 | Học và thi lại | 1366×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/058-mistakes.png) |
| 059 | Học và thi lại | 1440×900 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/059-mistakes.png) |
| 060 | Học và thi lại | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/060-mistakes.png) |
| 061 | Ôn thẻ | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/061-review-after.png) |
| 062 | Ôn thẻ | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/062-review-after.png) |
| 063 | Ôn thẻ | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/063-review-after.png) |
| 064 | Ôn thẻ | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/064-review-after.png) |
| 065 | Ôn thẻ | 768×1024 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/065-review-after.png) |
| 066 | Ôn thẻ | 1024×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/066-review-after.png) |
| 067 | Ôn thẻ | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/067-review-after.png) |
| 068 | Ôn thẻ | 1366×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/068-review-after.png) |
| 069 | Ôn thẻ | 1440×900 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/069-review-after.png) |
| 070 | Ôn thẻ | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/070-review-after.png) |
| 071 | Xếp giờ học | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/071-after-add.png) |
| 072 | Xếp giờ học | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/072-after-add.png) |
| 073 | Xếp giờ học | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/073-after-add.png) |
| 074 | Xếp giờ học | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/074-after-add.png) |
| 075 | Xếp giờ học | 768×1024 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/075-after-add.png) |
| 076 | Xếp giờ học | 1024×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/076-after-add.png) |
| 077 | Xếp giờ học | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/077-after-add.png) |
| 078 | Xếp giờ học | 1366×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/078-after-add.png) |
| 079 | Xếp giờ học | 1440×900 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/079-after-add.png) |
| 080 | Xếp giờ học | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/080-after-add.png) |
| 081 | Quản lý giờ lẻ | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/081-after-delete.png) |
| 082 | Quản lý giờ lẻ | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/082-after-delete.png) |
| 083 | Quản lý giờ lẻ | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/083-after-delete.png) |
| 084 | Quản lý giờ lẻ | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/084-after-delete.png) |
| 085 | Quản lý giờ lẻ | 768×1024 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/085-after-delete.png) |
| 086 | Quản lý giờ lẻ | 1024×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/086-after-delete.png) |
| 087 | Quản lý giờ lẻ | 1280×720 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/087-after-delete.png) |
| 088 | Quản lý giờ lẻ | 1366×768 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/088-after-delete.png) |
| 089 | Quản lý giờ lẻ | 1440×900 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/089-after-delete.png) |
| 090 | Quản lý giờ lẻ | 1920×1080 | PASS | PASS | Đạt mọi điều kiện | [ảnh](after/shots/090-after-delete.png) |
| 091 | Dùng Kanban | 320×568 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/091-stats.png) |
| 092 | Dùng Kanban | 360×800 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/092-stats.png) |
| 093 | Dùng Kanban | 390×844 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/093-stats.png) |
| 094 | Dùng Kanban | 430×932 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/094-stats.png) |
| 095 | Dùng Kanban | 768×1024 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/095-stats.png) |
| 096 | Dùng Kanban | 1024×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/096-stats.png) |
| 097 | Dùng Kanban | 1280×720 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/097-stats.png) |
| 098 | Dùng Kanban | 1366×768 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/098-stats.png) |
| 099 | Dùng Kanban | 1440×900 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/099-stats.png) |
| 100 | Dùng Kanban | 1920×1080 | FAIL | PASS | Đạt mọi điều kiện | [ảnh](after/shots/100-stats.png) |

## Taskbar (rail desktop 1440px và thanh điều hướng di động 390px)

**Không khác biệt:** vị trí, kích thước, màu nền, gradient, màu chữ, viền, bo góc, cỡ chữ, bóng đổ và thời lượng chuyển động của mọi phần tử trong taskbar giống hệt trước khi sửa (42 phần tử được đo).

Ảnh: [trước 1440](before/screens/taskbar-1440.png) · [sau 1440](after/screens/taskbar-1440.png) · [trước 390](before/screens/taskbar-390.png) · [sau 390](after/screens/taskbar-390.png)

## Ảnh trước/sau các màn hình chính (tài khoản demo)

| Màn hình | Trước | Sau |
|---|---|---|
| dashboard-1440 | [trước](before/screens/dashboard-1440.png) | [sau](after/screens/dashboard-1440.png) |
| dashboard-390 | [trước](before/screens/dashboard-390.png) | [sau](after/screens/dashboard-390.png) |
| lesson-1440 | [trước](before/screens/lesson-1440.png) | [sau](after/screens/lesson-1440.png) |
| lesson-390 | [trước](before/screens/lesson-390.png) | [sau](after/screens/lesson-390.png) |
| mistakes-1440 | [trước](before/screens/mistakes-1440.png) | [sau](after/screens/mistakes-1440.png) |
| mistakes-390 | [trước](before/screens/mistakes-390.png) | [sau](after/screens/mistakes-390.png) |
| modules-1440 | [trước](before/screens/modules-1440.png) | [sau](after/screens/modules-1440.png) |
| modules-390 | [trước](before/screens/modules-390.png) | [sau](after/screens/modules-390.png) |
| planner-board-1440 | [trước](before/screens/planner-board-1440.png) | [sau](after/screens/planner-board-1440.png) |
| planner-board-390 | [trước](before/screens/planner-board-390.png) | [sau](after/screens/planner-board-390.png) |
| planner-day-1440 | [trước](before/screens/planner-day-1440.png) | [sau](after/screens/planner-day-1440.png) |
| planner-day-390 | [trước](before/screens/planner-day-390.png) | [sau](after/screens/planner-day-390.png) |
| review-1440 | [trước](before/screens/review-1440.png) | [sau](after/screens/review-1440.png) |
| review-390 | [trước](before/screens/review-390.png) | [sau](after/screens/review-390.png) |
| roadmap-1440 | [trước](before/screens/roadmap-1440.png) | [sau](after/screens/roadmap-1440.png) |
| roadmap-390 | [trước](before/screens/roadmap-390.png) | [sau](after/screens/roadmap-390.png) |
| welcome-1440 | [trước](before/screens/welcome-1440.png) | [sau](after/screens/welcome-1440.png) |
| welcome-390 | [trước](before/screens/welcome-390.png) | [sau](after/screens/welcome-390.png) |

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

Ảnh: `after/handover/*.png`.
