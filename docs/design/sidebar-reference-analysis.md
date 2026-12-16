# Sidebar V8: phân tích tham khảo

Nguồn: 4 ảnh chủ dự án gửi ngày 2026-12-16 (Dashboard V8, Journey V8 mở rộng, Journey V8 thu gọn, bảng tham khảo chung). **Không có** file `NOVA_Academy_Reference_Sidebar_V8.html` và các video (Sidebar V11, Tessel, Kurato). Vì vậy phần chuyển động dựa trên mô tả trong prompt, không đối chiếu được với video.

## Quan sát từ ảnh

| Yếu tố | Ảnh V8 | Triển khai |
|---|---|---|
| Khung | Khung nổi bo tròn, nền xanh trời nhạt dần xuống dưới | Gradient `--sidebar-from` → `--sidebar-to`, bo 28px, cách mép 12px |
| Đầu | Logo tròn trắng (đũa phép), "NOVA Academy", "Không gian học tập", nút "‹" tròn | Giống; icon `WandSparkles` |
| Tìm kiếm | Ô "Tìm kiếm…" dạng viên | Giống; gửi tới `/search` |
| Mục | Viên trong mờ có viền trắng, icon + chữ navy đậm | Giống; icon lucide nét (xem khác biệt) |
| Mục đang chọn | Viên trắng nối liền vào thanh dọc, góc lõm trên/dưới | Capsule dùng chung + `.nav-notch` |
| Menu con | "Hành trình" mở, 3 mục con nhỏ; mục con đang chọn là viên trắng riêng | Giống; mục con lấy từ route thật |
| Thanh dọc | Cột trắng bo tròn, nút trên cùng nền navy, các nút sau nền nhạt | Giống; nút navy = trang hiện tại |
| Hồ sơ | Avatar "T", tên, "Nhà khám phá" | Avatar, tên, `Cấp N · X XP` (dữ liệu thật) |
| Thu gọn | Viên dọc hẹp: logo, "›", tìm kiếm, icon tròn, mục đang chọn tròn trắng, avatar đáy | Giống; tiện ích thêm dưới vạch ngăn |
| Header | Ô tìm kiếm, "7 ngày", "650 XP", chuông, avatar | Giống, thêm nút sáng/tối (prompt mục 19 yêu cầu) |

## Khác biệt có chủ đích

1. **Chữ dọc ở chân thanh dọc** ("TỔNG QUAN", "HÀNH TRÌNH"): không làm. Tiêu chí nghiệm thu của prompt ghi "Không có dòng chữ dọc trang trí". Chữ này chỉ lặp lại tên trang đã có trong capsule.
2. **Nút "chia sẻ" và "+" trên thanh dọc**: không làm, vì NOVA chưa có chức năng tương ứng. Prompt cấm nút giả. Thanh dọc chứa các chức năng thật không có chỗ trong 8 mục chính.
3. **Mục con của Hành trình**: ảnh minh họa "Java Foundation / SQL & Database / Web Development". NOVA hiện có hai lộ trình thật nên mục con là hai lộ trình đó.
4. **Icon**: ảnh dùng icon đặc. Dự án dùng lucide (một bộ duy nhất, icon nét). Thêm bộ icon thứ hai chỉ để có icon đặc sẽ trái quy tắc "một icon library thống nhất".
5. **Phụ đề hồ sơ**: "Nhà khám phá" là danh hiệu chưa có trong hệ thống. Thay bằng cấp và XP thật.
6. **Trạng thái thu gọn có tiện ích**: ảnh thu gọn không có. Thêm dưới vạch ngăn để mọi chức năng vẫn dùng được khi thu gọn (prompt mục 14).
7. **Chiều rộng 296px**: prompt gợi ý 260–286px. Ở 284px tên thương hiệu bị cắt (có test phát hiện), trong khi ảnh V8 cho thấy sidebar chiếm khoảng 22% khung.
