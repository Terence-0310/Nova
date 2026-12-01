# Báo cáo hiệu năng truy vấn — Phase 01

> Số liệu đo thật bằng `EXPLAIN (ANALYZE, BUFFERS)` (mỗi truy vấn chạy 5 lần, lấy trung vị, cache đã ấm). Sinh bởi `database/scripts/generate_perf_report.py` lúc 02.12.2026 03:03. Chạy lại: `scripts/perf-db.ps1`.

## 1. Môi trường và giới hạn

- Server: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit` trong Docker Desktop (WSL2) trên laptop phát triển (Windows), cấu hình PostgreSQL mặc định (shared_buffers 128 MB).
- **Đây không phải kết quả production.** Máy cá nhân, một người dùng, cache ấm, không có tải đồng thời và không có độ trễ mạng. Số liệu dùng để so sánh kế hoạch thực thi và phát hiện truy vấn thiếu index, không dùng để cam kết SLA.
- Dataset hiệu năng (database riêng `nova_perf`, tổng hợp, không phải dữ liệu kinh doanh): **5,000 sản phẩm, 20,000 SKU, 60,000 kết luận tương thích, 50,001 người dùng, 200,000 đơn, 500,000 dòng đơn** (trải đều 12 tháng).
- Tham số truy vấn: `{"user_id": 2, "device_id": 1, "category_id": 2, "brand_id": 32, "min_price": 100000, "max_price": 600000, "search": "ban phim", "budget": 1000000, "days": 30}`.

## 2. Định nghĩa số liệu báo cáo

- **Doanh thu hàng hóa thuần**: Σ `order_items.line_total` (đã trừ voucher) của đơn **đã giao** (`delivered_at` khác NULL), ghi nhận theo **ngày giao** (giờ Việt Nam), trừ các khoản hoàn tiền thành công gắn với đổi trả (theo ngày hoàn). Phí giao khách trả **không** tính vào doanh thu hàng hóa. Đơn hủy trước khi giao không bao giờ được tính.
- **Giá vốn (COGS)**: Σ `unit_cost × quantity`, với giá vốn snapshot lúc checkout.  **Lãi gộp** = doanh thu − giá vốn.
- **Đơn hoàn thành**: status `COMPLETED` (đã giao và đã thu tiền).  **Tỷ lệ hủy**: đơn CANCELLED / đơn đặt, theo tháng đặt.
- **Tỷ lệ trả hàng**: số đơn vị trong yêu cầu trả `COMPLETED` / số đơn vị đã giao, theo tháng giao (kèm tỷ lệ riêng lý do NOT_COMPATIBLE, KPI Nova Fit).
- **Tiền đã thu (cash)**: Σ `payments.amount` với status SUCCEEDED (mỗi đơn tối đa một dòng, nên không thể cộng trùng).

## 3. Kết quả trên `nova_perf` (200,000 đơn)

| Query | Mô tả | Median (ms) | Min–Max (ms) | Planning (ms) | Rows | Index được dùng | Seq scan (bảng(số dòng đọc)) |
|---|---|---|---|---|---|---|---|
| Q01 | Danh sách sản phẩm đang bán, mới nhất trước, phân trang (giá từ, ảnh đại diện) | **0.47** | 0.404–0.686 | 0.928 | 20.0 | `product_images_one_primary_uk`, `product_variants_product_idx`, `products_active_published_idx` | — |
| Q02 | Tìm kiếm theo tên, không phân biệt dấu ("ban phim" tìm được "Bàn phím") | **0.498** | 0.442–0.573 | 2.081 | 20.0 | `products_active_published_idx` | — |
| Q03 | Lọc theo danh mục + thương hiệu + khoảng giá, sắp xếp theo giá | **1.04** | 0.893–1.118 | 1.148 | 20.0 | `product_variants_product_idx`, `products_active_category_idx`, `products_brand_idx` | — |
| Q04 | Nova Fit: SKU tương thích với thiết bị của khách (đã xác minh hoặc có điều kiện) | **1.158** | 0.876–1.25 | 1.452 | 50.0 | `product_variants_pk`, `products_pk`, `variant_compatibilities_device_status_idx` | — |
| Q05 | Nova Picks: combo đang bán, đủ hàng, trong ngân sách | **13.381** | 11.613–14.118 | 1.931 | 20.0 | — | bundle_items(600), bundles(200), inventory_balances(20000), product_variants(20000), products(5000) |
| Q06 | Tồn kho khả dụng của các SKU trong giỏ (kiểm tra trước checkout) | **0.183** | 0.169–0.621 | 1.63 | 1.0 | `inventory_balances_variant_idx`, `order_items_order_variant_uk`, `orders_user_placed_idx`, `product_variants_id_product_uk` | — |
| Q07 | Lịch sử đơn hàng của khách (mới nhất trước) | **0.109** | 0.092–0.13 | 0.528 | 4.0 | `orders_user_placed_idx` | — |
| Q08 | Hàng đợi xử lý cho nhân viên (cũ nhất trước) | **0.17** | 0.158–0.368 | 0.525 | 50.0 | `orders_open_queue_idx` | — |
| Q09 | Doanh thu hàng hóa thuần theo ngày (N ngày gần nhất, giờ Việt Nam) | **104.655** | 101.963–111.604 | 1.56 | 32.0 | `orders_delivered_at_idx` | order_items(500000), refunds(0) |
| Q10 | Doanh thu, giá vốn, lãi gộp theo tháng | **619.469** | 598.214–642.14 | 1.22 | 13.0 | — | order_items(500000), orders(160000) |
| Q11 | Top 10 sản phẩm bán chạy N ngày gần nhất (đã giao, trừ đơn vị trả) | **499.364** | 461.837–541.637 | 1.583 | 10.0 | `orders_delivered_at_idx`, `return_request_items_order_item_idx`, `return_requests_id_order_uk` | order_items(500000) |
| Q12 | Lãi gộp theo sản phẩm (toàn thời gian, top 20) | **139.992** | 136.698–146.873 | 1.139 | 20.0 | — | order_items(500000), orders(159999) |
| Q13 | Tỷ lệ hủy đơn theo tháng đặt hàng | **164.519** | 161.12–175.927 | 0.634 | 12.0 | — | orders(200000) |
| Q14 | Tỷ lệ trả hàng theo tháng giao (và riêng lý do sai tương thích) | **435.23** | 415.972–456.122 | 1.639 | 13.0 | — | order_items(500000), orders(160000), orders(200000), return_request_items(4635), return_requests(4635) |
| Q15 | Bảo hành còn hiệu lực của một khách hàng | **0.229** | 0.171–0.251 | 1.902 | 4.0 | `order_items_order_variant_uk`, `orders_user_placed_idx`, `warranty_records_order_item_uk` | — |
| Q16 | Voucher khách còn dùng được lúc này | **0.143** | 0.124–0.273 | 1.379 | 30.0 | `orders_id_payment_method_uk`, `vouchers_active_period_idx` | order_discounts(0) |

### Nhận xét từng truy vấn

- **Q01**: Partial index `products_active_published_idx` trả 20 dòng đầu theo thứ tự, không sort. Giá/ảnh lấy bằng subquery có index.
- **Q02**: Từ phổ biến ('ban phim'): planner duyệt index danh sách mới nhất rồi lọc vì đủ 20 dòng sớm. Từ hiếm: dùng GIN trigram `products_name_search_trgm_idx` (đo riêng ≈0,3 ms, xem mục 4).
- **Q03**: Partial index theo danh mục + index FK `product_variants_product_idx`. Index giá riêng đã thử và **bỏ** vì planner không dùng.
- **Q04**: `variant_compatibilities_device_status_idx (device_model_id, status)` lọc đúng thiết bị và trạng thái.
- **Q05**: View tính giá combo trên toàn bộ tồn kho (seq scan 20k dòng). Chấp nhận ở quy mô hiện tại (vài trăm combo). Hướng mở rộng: lọc combo trước rồi mới tính tồn.
- **Q06**: Tra tồn theo `inventory_balances_variant_idx`.
- **Q07**: `orders_user_placed_idx (user_id, placed_at DESC)`: không cần sort.
- **Q08**: Partial index `orders_open_queue_idx` chỉ chứa đơn đang chờ xử lý (rất nhỏ so với toàn bảng).
- **Q09**: Lọc đơn theo `orders_delivered_at_idx`; hash join với order_items. Báo cáo back-office, không nằm trên luồng khách hàng.
- **Q10**: Báo cáo cả năm: đọc toàn bộ dòng đơn là cách rẻ nhất. Nếu cần < 100 ms: bảng tổng hợp ngày (FUTURE, xem future-expansion.md).
- **Q11**: Như Q09 + lateral join đơn trả.
- **Q12**: Tổng hợp toàn thời gian theo sản phẩm, seq scan hợp lý.
- **Q13**: 12 tháng = gần toàn bảng nên seq scan là tối ưu. `orders_placed_at_idx` phục vụ khung thời gian ngắn (hôm nay/7 ngày).
- **Q14**: Ba lần tổng hợp (giao, trả) trên toàn bảng, chấp nhận cho báo cáo tháng.
- **Q15**: Đi từ đơn của khách (index) → dòng đơn → bảo hành (unique index).
- **Q16**: Partial index voucher ACTIVE + đếm lượt dùng của khách.

**Tóm tắt:** mọi truy vấn phục vụ khách hàng và nhân viên (Q01–Q08, Q15, Q16) chạy dưới ~2 ms nhờ index đúng access pattern. Các báo cáo cả năm (Q10–Q14) mất 0,1–0,7 s vì phải đọc toàn bộ dòng đơn. Mức này chấp nhận được cho trang quản trị ở quy mô MVP. Khi dữ liệu tăng 10 lần mới cần bảng tổng hợp (không thêm Redis/partitioning ở Phase 01).

## 4. Kiểm chứng riêng: tìm kiếm từ hiếm dùng GIN trigram

```
EXPLAIN ANALYZE SELECT id, name FROM nova.products p
 WHERE p.status = 'ACTIVE' AND nova.f_search_key(p.name) LIKE '%' || nova.f_search_key('Tai nghe gấp gọn 4998') || '%'
 ORDER BY published_at DESC LIMIT 20;
-> Bitmap Index Scan on products_name_search_trgm_idx ... Execution Time: 0.303 ms   (nova_perf, 5.000 sản phẩm)
```

## 5. Quyết định index rút ra từ đo đạc

| Index | Kết luận |
|---|---|
| `product_variants_active_price_idx (price, product_id)` | **Đã bỏ** khỏi V016: không truy vấn nghiệp vụ nào dùng (lọc giá luôn đi kèm danh mục). |
| `orders_placed_at_idx` | Giữ: dùng cho khung ngắn (`placed_at >= now() - 7 days` → Bitmap Index Scan). Báo cáo 12 tháng dùng seq scan có chủ đích. |
| `products_name_search_trgm_idx` (GIN) | Giữ: tìm kiếm không dấu cho từ hiếm. |
| `orders_open_queue_idx` (partial) | Giữ: hàng đợi nhân viên chỉ chứa vài % số đơn. |

## 6. Cùng truy vấn trên dữ liệu demo `nova_dev` (80 đơn)

Dùng để xác nhận truy vấn đúng cú pháp/kết quả trên dữ liệu thật của demo. Với bảng nhỏ, PostgreSQL chọn seq scan vì rẻ hơn index; đây là hành vi đúng.

| Query | Mô tả | Median (ms) | Min–Max (ms) | Planning (ms) | Rows | Index được dùng | Seq scan (bảng(số dòng đọc)) |
|---|---|---|---|---|---|---|---|
| Q01 | Danh sách sản phẩm đang bán, mới nhất trước, phân trang (giá từ, ảnh đại diện) | **0.338** | 0.33–0.885 | 1.252 | 20.0 | `products_active_published_idx` | product_images(20), product_variants(36) |
| Q02 | Tìm kiếm theo tên, không phân biệt dấu ("ban phim" tìm được "Bàn phím") | **0.172** | 0.154–0.224 | 2.306 | 3.0 | `products_active_published_idx` | — |
| Q03 | Lọc theo danh mục + thương hiệu + khoảng giá, sắp xếp theo giá | **0.162** | 0.144–0.192 | 1.142 | 5.0 | `products_active_category_idx` | product_variants(54) |
| Q04 | Nova Fit: SKU tương thích với thiết bị của khách (đã xác minh hoặc có điều kiện) | **0.222** | 0.2–0.396 | 1.597 | 9.0 | `products_active_category_idx`, `variant_compatibilities_pair_uk` | product_variants(64) |
| Q05 | Nova Picks: combo đang bán, đủ hàng, trong ngân sách | **0.421** | 0.324–0.588 | 1.777 | 4.0 | `bundle_items_pk`, `bundles_scenario_budget_idx`, `product_variants_id_product_uk`, `products_pk` | inventory_balances(64) |
| Q06 | Tồn kho khả dụng của các SKU trong giỏ (kiểm tra trước checkout) | **0.183** | 0.146–0.231 | 1.126 | 3.0 | `inventory_balances_variant_idx`, `order_items_order_variant_uk`, `orders_pk` | product_variants(65) |
| Q07 | Lịch sử đơn hàng của khách (mới nhất trước) | **0.11** | 0.08–0.425 | 0.551 | 4.0 | `orders_user_placed_idx` | — |
| Q08 | Hàng đợi xử lý cho nhân viên (cũ nhất trước) | **0.109** | 0.093–0.598 | 0.768 | 20.0 | — | orders(20) |
| Q09 | Doanh thu hàng hóa thuần theo ngày (N ngày gần nhất, giờ Việt Nam) | **0.468** | 0.327–0.644 | 1.962 | 17.0 | `orders_delivered_at_idx` | order_items(161), refunds(2) |
| Q10 | Doanh thu, giá vốn, lãi gộp theo tháng | **0.379** | 0.36–0.494 | 0.923 | 3.0 | — | order_items(161), orders(42) |
| Q11 | Top 10 sản phẩm bán chạy N ngày gần nhất (đã giao, trừ đơn vị trả) | **0.452** | 0.362–0.834 | 1.484 | 10.0 | `orders_delivered_at_idx`, `return_request_items_order_item_idx` | order_items(161), return_requests(70) |
| Q12 | Lãi gộp theo sản phẩm (toàn thời gian, top 20) | **0.233** | 0.224–0.298 | 1.099 | 20.0 | — | order_items(161), orders(42) |
| Q13 | Tỷ lệ hủy đơn theo tháng đặt hàng | **0.335** | 0.268–0.337 | 0.546 | 4.0 | — | orders(80) |
| Q14 | Tỷ lệ trả hàng theo tháng giao (và riêng lý do sai tương thích) | **0.451** | 0.395–0.621 | 1.512 | 3.0 | `orders_id_payment_method_uk`, `return_request_items_request_line_uk` | order_items(161), orders(42), return_requests(2) |
| Q15 | Bảo hành còn hiệu lực của một khách hàng | **0.162** | 0.156–0.175 | 1.386 | 2.0 | `orders_user_placed_idx`, `warranty_records_order_item_uk` | order_items(161) |
| Q16 | Voucher khách còn dùng được lúc này | **0.131** | 0.113–0.172 | 1.584 | 3.0 | `order_discounts_voucher_idx`, `orders_id_payment_method_uk`, `vouchers_active_period_idx` | — |
