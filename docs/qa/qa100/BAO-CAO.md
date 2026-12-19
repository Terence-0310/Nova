# Báo cáo bàn giao: nâng cấp Nova Academy theo yêu cầu 19/12/2026

- **Nhánh:** `feat/nova-learning-upgrade`, tách từ `main` @ `06ed685`. **Chưa commit, chưa push, chưa triển khai.** Container production (cổng 3001, nova.terence.com.vn) không bị đụng tới.
- **Phạm vi diff:** 31 tệp đã có bị sửa (+580/−186 dòng, chưa tính ảnh chụp), 11 tệp/thư mục mới. Không thêm migration, không đổi schema, không sửa `.env`.
- **Môi trường kiểm thử:** cụm PostgreSQL 18 của dự án (`data/pg`) chạy ở cổng **5434**, vì cổng 5433 đang thuộc container `terence-db` của dự án khác. `DATABASE_URL` được ghi đè bằng biến môi trường, `.env` giữ nguyên. DB QA riêng `nova_e2e` được tạo lại mỗi lần chạy. Mọi tài khoản dùng để thử là tài khoản QA mới.

## 1. Kết quả kiểm chứng

`lint`, unit test và `build` chạy trên code cuối. E2E, 100 ca và kiểm tra bàn giao chạy trên code cuối **trừ một dòng CSS** được thêm sau đó: `--info: #234a76` trong `.dark`, nhằm giữ đúng giá trị cũ của chế độ tối. Token này không được class hay component nào dùng, nên không đổi giao diện. Dòng này đã qua `build`.

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| Kiểu (lint của dự án) | `npm run lint` (`tsc --noEmit`) | Sạch |
| Unit test | `npm test` | **320/320**, 30 tệp (mốc trước khi sửa: 309/309, 28 tệp) |
| Build production | `npm run build` | Thành công |
| E2E của dự án | `E2E_PROD=1 npm run test:e2e` | **75/75** ở lần chạy cuối. Xem mục 4 về một test không ổn định. |
| 100 ca như sinh viên dùng thật | `tests/qa100` (xem mục 6) | **Trước 39/100 → Sau 100/100**, 0 bị chặn, 0 chưa chạy |
| Kiểm tra bàn giao bổ sung | `tests/qa100/handover.spec.ts` | **7/7**: đăng xuất; 2 tài khoản QA không thấy/sửa/xóa việc và ghi chú của nhau; lỗi mạng khi đổi cột Kanban và khi tạo việc; zoom 200% ở 3 cỡ |
| Taskbar giữ nguyên | dấu vân tay 42 phần tử (rail 1440 px, thanh di động 390 px) | **Không khác biệt** trước/sau |
| Bài mẫu đợt 1 (SQL, Git, Dart) | `npx tsx scripts/verify-sample-lessons.mjs` | **3 PASS**: chạy thật trên PostgreSQL 18, git, `dart run` |
| Tương phản màu (WCAG) | tính theo công thức WCAG 2.x | Chữ #192F46/nền #F5F8FC 12.8:1 · chữ trắng/nút #244D76 8.8:1 · #244D76 trên #D6EAFB 7.1:1 · chữ phụ #586C81/nền 5.1:1. Tất cả ≥ 4.5:1 (AA) |

Chi tiết từng ca (dữ liệu vào, thao tác, từng điều kiện, lỗi console): [KET-QUA-100-CA.md](KET-QUA-100-CA.md). JSON gốc của từng ca nằm ở `before/results` và `after/results`.

## 2. Lỗi nghiệp vụ đã sửa (phát hiện bằng chạy thật, có ca kiểm chứng)

| Lỗi | Hệ quả với người học | Sửa ở |
|---|---|---|
| Kanban đổi trạng thái 2 lần liên tiếp gửi `version` cũ → 409; giao diện hiện "Xong" nhưng máy chủ vẫn "Đang làm" | Tải lại thì việc đã xong lại hiện chưa xong | `planner/use-planner.ts`: ghi version ngay khi máy chủ trả về; bị từ chối thì trả giao diện về trạng thái máy chủ |
| Bấm đúp "Thêm" ở gợi ý giờ học → toast "Trùng giờ" | Tưởng lỗi, mất niềm tin vào gợi ý | `planner.tsx`: khóa gợi ý đang lưu, nút hiện "Đang thêm…" |
| Sửa xong tải lại ngay khi chưa lưu xong → mất thay đổi | Mất dữ liệu âm thầm | Hiện "Đang lưu…" và cảnh báo khi rời trang lúc còn thay đổi chưa lưu |
| Ca qua nửa đêm được tự hiểu là "hôm sau" | Lưu sai ngày mà người dùng không biết | `editor.tsx`: phải tick "Kết thúc vào hôm sau"; có thông báo cho giờ kết thúc ≤ giờ bắt đầu và cho thời lượng 0 |
| Câu bỏ trống trong quiz hiển thị như đã chọn đáp án A (`Number("") = 0`) | Chữa bài sai sự thật | `quiz-runner.tsx`, `mistakes/page.tsx` |
| Lời nhắn sau quiz nhắc "HOW" (tên nội bộ) | Người học không hiểu | `grading.ts`: dùng đúng tên bước ("Cách làm"…) |
| Phần chữa bài không hiện lại đoạn code của câu | Không đối chiếu được | `quiz-runner.tsx` |
| Ôn tập báo "đã ôn đủ" khi chưa có thẻ nào; Sổ lỗi sai báo trống dù đã khắc phục 4 câu | Thông điệp sai, mất động lực | `review-session.tsx`, `mistakes/page.tsx`: trạng thái rỗng dựa trên dữ liệu thật |
| `/resume` đôi khi kẹt (7/10 ca trong lần chạy thử) | Bấm "Tiếp tục" không vào được bài | Nút trên Tổng quan dẫn thẳng tới bài |
| Bài học rộng 345–349 px ở màn 320 px; tab Ôn tập tràn ngang | Phải cuộn ngang | `lesson-player.tsx`, `review/page.tsx` |
| Lịch tháng trên điện thoại không thấy tên việc | Phải đoán | `views.tsx`: thêm danh sách việc của ngày đang chọn |
| Số phút và số bài viết cứng ("7–13 phút") | Sai khi nội dung đổi | Lấy từ dữ liệu: `welcome`, `onboarding`, thông báo chào mừng |
| Bộ lọc danh mục mất khi quay lại; tìm kiếm không có lý do khi không ra kết quả | Phải lọc lại từ đầu | `course-catalog.tsx`: giữ ở URL và sessionStorage, tìm không dấu theo tên bài/thẻ, nêu rõ lý do khi trống |

## 3. Giao diện và nội dung

- **Bảng màu 12/2026** (#F5F8FC, #FFFFFF, #D6EAFB, #244D76, #192F46) áp dụng cho vùng nội dung. **Taskbar khóa màu cũ** bằng `.taskbar-tokens` (xem `docs/design/sky-blue-design-system.md`, mục "Khóa màu taskbar"). Chế độ tối không đổi giá trị nào.
- **Tổng quan:** nút chính mở thẳng bài đang học. Nhiệm vụ, XP, sao và huy hiệu gộp vào một thẻ. Liên kết nhập tiến độ cũ thu nhỏ thành một dòng.
- **Hành trình:** khối "Đang ở đâu" lên đầu, gồm bài hiện tại, bài tiếp theo và điều kiện mở khóa bằng lời. Ba thẻ số liệu trùng nhau gộp thành một dòng.
- **Bài học:** cỡ chữ đọc 16–18 px, giãn dòng 1.65. Chỉ khung code cuộn ngang. Ghi chú thu gọn mặc định và giữ bản nháp khi bật/tắt chế độ tập trung. Hàng nút không tràn ở 320 px.
- **Nội dung mới:**
  - Module "JavaScript thực hành – Tự làm lịch học" có 3 bài: 9, 10 và 13 phút, mỗi bài 5 câu quiz và 3 thẻ. Ví dụ được chạy thật trong unit test.
  - Bước **"Thử sức"** ở 6 bài: phản hồi riêng cho từng lựa chọn, làm lại thoải mái, không tính XP hay điểm.
  - **3 bài mẫu đợt 1** về SQL múi giờ theo tuần, Git restore/revert và Dart khi mất mạng. Kế hoạch 240 bài và kiểm kê khoảng trống: [docs/content-expansion-plan.md](../../content-expansion-plan.md).
  - Sau thay đổi: **21 module, 78 bài**.

## 4. Lỗi còn lại, giới hạn và những gì chưa làm

- **Test E2E không ổn định:** `ui-shell.spec.ts` "desktop: rail icon cố định… (chuột + bàn phím)" lỗi **1/3 lần chạy**. Phím → được bấm trước khi menu con kịp hiện, nên Enter mở "Ôn tập" thay vì "Sổ lỗi sai". Thay đổi duy nhất ở taskbar là thêm class màu, không đụng logic bàn phím, nên tôi **không sửa** để giữ nguyên taskbar. Nên làm test chờ menu hiện rồi mới bấm phím.
- **So sánh trước/sau không hoàn toàn công bằng ở 3 luồng.** Test được sửa sau lần chạy "trước":
  - Luồng **031–040**: test cũ gõ vào ô tìm kiếm chung trên header thay vì ô tìm khóa học, nên điều kiện "trạng thái trống nêu lý do" ở lần "trước" không đáng tin. Điều kiện "giữ bộ lọc khi quay lại" vẫn là lỗi thật của bản cũ.
  - Luồng **051–060**: số lần bấm để tới bước Thử sức đổi theo cấu trúc mới. Bản cũ không có Thử sức, nên lỗi "trước" là thật.
  - Luồng **091–100**: thêm bước chờ "Đang lưu…" xong mới tải lại. Bản cũ không có chỉ báo này.
- **Chưa làm:**
  - đối chiếu nghiệp vụ với WebQuanLyCongViec và giao diện đang chạy ở nova.terence.com.vn;
  - kiểm tra từng bài trong toàn bộ 78 bài;
  - thử tải đồng thời;
  - kiểm thử trên Safari/Firefox và trên máy thật. 100 ca chạy bằng Chromium giả lập kích thước.
- **Chế độ tối** chỉ được kiểm bằng test axe sẵn có (sáng và tối) và bằng phân tích token. Chưa có dấu vân tay taskbar riêng cho chế độ tối.
- **3 bài mẫu đợt 1** đã chạy đúng trên công cụ thật nhưng **chưa có người dạy thật duyệt**. Chúng nằm ở `prisma/content`, không đi qua quy trình kho tri thức `knowledge/`.
- `DELETE /api/notes/:id` với ghi chú của người khác trả 200 nhưng không xóa gì: an toàn, đã kiểm. Tuy vậy, cách trả về này không đồng nhất với `PATCH`, vốn trả 404.
- Chạy `test:e2e` sẽ chụp lại ảnh trong `docs/design/screenshots/` (tệp đã được theo dõi trong git). Diff vì thế có các ảnh này với giao diện mới.

## 5. Nhận xét thẳng thắn về trải nghiệm

- **Điểm mạnh:** luồng học cốt lõi (bài → quiz → sổ lỗi sai → thẻ nhớ) chạy đúng dữ liệu. XP không cộng trùng. Lịch giữ đúng từng phút. Phân quyền dữ liệu chặt.
- **Vấn đề lớn nhất trước khi sửa** là app "nói sai": báo "đã ôn đủ" khi chưa có thẻ, báo trống khi đã sửa xong lỗi, hiện đáp án A cho câu bỏ trống, cho thấy "Xong" nhưng không lưu. Với người mất gốc, một thông điệp sai làm mất niềm tin nhanh hơn một tính năng thiếu.
- **Vẫn còn nhiều chữ.** Các trang tổng quan và hành trình vẫn dày thông tin so với người khó tập trung. Bước tiếp theo nên là một màn "hôm nay" duy nhất: một bài, một việc, một nút.
- **Nội dung mỏng ở phần nền tảng:** JS, HTML/CSS, React, Java mỗi phần chỉ 1–3 bài, trong khi phần đồ án rất sâu. Người mất gốc sẽ hụt ở giữa.
- **Gamification** (XP, sao, khiên, huy hiệu) khá nhiều lớp. Gộp hiển thị đã đỡ rối, nhưng nên cân nhắc ẩn bớt với người mới.

## 6. Cách chạy lại và khôi phục

```bash
# Khởi động PostgreSQL của dự án ở cổng trống (5433 đang bận) — không sửa .env
"C:/Program Files/PostgreSQL/18/bin/pg_ctl.exe" -D data/pg -l data/pg.log -o "-p 5434 -c listen_addresses=localhost" -w start
export DATABASE_URL="<DATABASE_URL trong .env, đổi cổng thành 5434>"

npm run lint && npm test && npm run build
E2E_PROD=1 npm run test:e2e                  # tự dựng server QA cổng 3100, DB nova_e2e

# 100 ca + ảnh + kiểm tra bàn giao: bật server QA trước, rồi chạy
E2E_PROD=1 node scripts/e2e-server.mjs &      # chờ "Ready" ở cổng 3100
QA_RUN=1 QA_OUT=docs/qa/qa100/after QA_VERSION="<mô tả>" npx playwright test -c playwright.qa100.config.ts
node tests/qa100/report.mjs docs/qa/qa100/before docs/qa/qa100/after

npx tsx scripts/verify-sample-lessons.mjs     # kiểm chứng 3 bài mẫu (cần psql, git, dart)
```

- **Cập nhật nội dung vào DB thật** (khi chủ dự án quyết định): `npm run backup` rồi `npm run db:seed`. Seed idempotent, giữ tài khoản và tiến độ. Không có migration mới.
- **Khôi phục:** `git stash -u` hoặc `git checkout main` để quay về `06ed685`. Lưu ý: nếu đã chạy seed với nội dung mới, các module/bài mới vẫn còn trong DB vì seed không xóa. Gỡ chúng khỏi `prisma/content/index.ts` chỉ làm chúng không được seed lại.
- **Commit:** theo quy định repo public, không commit `.env`, `data/`, chứng chỉ và không kèm dòng co-author của công cụ AI. Ảnh chụp của các lần chạy QA (`docs/qa/qa100/*/shots`, `screens`, `handover`) không được commit: repo chỉ giữ báo cáo và JSON. Muốn có ảnh thì chạy lại 100 ca theo hướng dẫn ở trên.
