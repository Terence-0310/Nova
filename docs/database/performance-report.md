# Báo cáo hiệu năng truy vấn — Nova v3.0 Marketplace

> Số liệu đo thật bằng `EXPLAIN (ANALYZE, BUFFERS)` (mỗi truy vấn chạy 5 lần, lấy trung vị, cache đã ấm). Sinh bởi `database/scripts/generate_perf_report.py` lúc 02.12.2026 11:23. Chạy lại: `scripts/perf-db.ps1`.

## 1. Môi trường và giới hạn

- Server: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit` trong Docker Desktop (WSL2) trên laptop phát triển (Windows), cấu hình PostgreSQL mặc định (shared_buffers 128 MB).
- **Đây không phải kết quả production.** Máy cá nhân, một người dùng, cache ấm, không có tải đồng thời và không có độ trễ mạng. Số liệu dùng để so sánh kế hoạch thực thi và phát hiện truy vấn thiếu index, không dùng để cam kết SLA.
- Dataset hiệu năng (database riêng `nova_perf`, tổng hợp, không phải dữ liệu kinh doanh): **60 shop, 5,000 sản phẩm chuẩn, 60,000 listing variant (mỗi sản phẩm do 3 shop bán), 60,000 kết luận tương thích, 50,001 người dùng, 200,000 đơn cha, 400,403 đơn con theo shop, 500,000 dòng đơn, 640,906 bút toán ledger**.
- Dataset được nạp bằng `session_replication_role = replica` (bỏ qua trigger để nạp nhanh); script tự dựng dữ liệu dẫn xuất (allocation, hoa hồng 600 bps, ledger, kỳ đối soát). Nó chỉ dùng để đo hiệu năng, không dùng để kiểm thử nghiệp vụ.
- Tham số truy vấn: `{"user_id": 62, "device_id": 1, "store_id": 34, "variant_id": 1, "search": "ban phim", "days": 90}`.

## 2. Định nghĩa số liệu báo cáo marketplace

- **GMV** = Σ `seller_orders.total_amount` (hàng + phí giao của shop) của đơn con DELIVERED/COMPLETED, theo ngày giao. **GMV không phải doanh thu của Nova.**
- **Doanh thu hoa hồng Nova** = Σ COMMISSION_DEBIT − Σ COMMISSION_REVERSAL trên `seller_ledger_entries`, theo ngày hạch toán.
- **Doanh thu thuần của shop** = Σ SALE_CREDIT − Σ REFUND_DEBIT của shop; **số phải trả** = Σ `signed_amount` của shop.
- **Công nợ còn phải trả** = Σ bút toán − Σ kỳ đối soát đã PAID; **đủ điều kiện chi trả ngay** = phần có `available_at <= now()` (sau thời gian giữ tiền).
- Đơn con bị hủy không bao giờ tạo doanh thu; hoàn tiền trừ vào kỳ hạch toán của chính khoản hoàn (kể cả sau khi kỳ trước đã chi trả).

## 3. Kết quả trên `nova_perf` (200,000 đơn cha)

| Query | Mô tả | Median (ms) | Min–Max (ms) | Planning (ms) | Rows | Index được dùng | Seq scan (bảng(số dòng đọc)) |
|---|---|---|---|---|---|---|---|
| Q01 | Catalog công khai: sản phẩm có ít nhất một offer, mới nhất trước, kèm giá thấp nhất | **1.996** | 1.473–5.829 | 4.964 | 20.0 | `listing_variants_listing_idx`, `product_listings_product_all_idx`, `product_variants_pk`, `products_active_published_idx`, `products_pk`, `stores_pk` | sellers(60) |
| Q02 | Tìm kiếm không dấu trên catalog công khai | **19.692** | 15.584–26.618 | 19.666 | 20.0 | `listing_variants_listing_idx`, `product_listings_product_idx`, `products_name_search_trgm_idx` | product_variants(20000), products(5000), sellers(60), stores(60) |
| Q03 | So sánh offer của nhiều shop cho một biến thể chuẩn (giá, tồn, thời gian chuẩn bị) | **0.344** | 0.306–0.489 | 5.074 | 3.0 | `inventories_listing_variant_idx`, `listing_variants_product_variant_all_idx`, `product_listings_id_store_product_uk`, `product_variants_id_product_uk`, `products_pk`, `sellers_pk` | stores(60) |
| Q04 | Nova Fit: offer công khai tương thích với thiết bị (kết luận dùng chung theo biến thể chuẩn) | **2.602** | 2.356–5.618 | 19.535 | 50.0 | `listing_variants_product_variant_all_idx`, `product_listings_pk`, `product_variants_pk`, `products_pk`, `sellers_pk`, `stores_pk`, `variant_compatibilities_device_status_idx` | — |
| Q05 | Quản lý sản phẩm của shop: listing, trạng thái duyệt, tồn khả dụng | **13.982** | 10.816–16.599 | 3.188 | 50.0 | `inventories_listing_variant_idx`, `product_listings_store_product_uk` | listing_variants(60000), products(5000) |
| Q06 | Tồn khả dụng của các SKU trong giỏ (kiểm tra trước checkout) | **0.24** | 0.199–0.296 | 1.603 | 2.0 | `inventories_listing_variant_idx`, `listing_variants_id_store_uk`, `order_items_order_idx`, `orders_user_placed_idx` | cart_items(0), carts(0) |
| Q07 | Lịch sử đơn của khách: đơn cha + từng đơn con theo shop | **0.183** | 0.154–0.386 | 0.834 | 5.0 | `orders_user_placed_idx`, `seller_orders_order_store_uk` | — |
| Q08 | Dashboard đơn của shop: đơn con cần xử lý, cũ nhất trước | **0.119** | 0.095–0.527 | 0.797 | 50.0 | `seller_orders_store_queue_idx` | — |
| Q09 | Doanh thu thuần của shop theo tháng (ledger) | **7.193** | 6.301–7.845 | 1.066 | 13.0 | `seller_ledger_entries_store_cover_idx` | — |
| Q10 | GMV nền tảng theo ngày (N ngày gần nhất) — không phải doanh thu Nova | **56.735** | 51.016–82.081 | 0.72 | 91.0 | `seller_orders_delivered_idx` | — |
| Q11 | Doanh thu hoa hồng của Nova theo tháng, 3 tháng gần nhất (sau đảo hoa hồng do hoàn tiền) | **41.419** | 39.272–52.941 | 0.765 | 3.0 | `seller_ledger_entries_occurred_idx` | — |
| Q12 | Công nợ phải trả nhà bán, top 20 shop | **72.724** | 68.422–82.37 | 1.18 | 20.0 | — | seller_ledger_entries(640905), settlements(660), stores(60) |
| Q13 | Đối soát kỳ: tổng kỳ = Σ bút toán = Σ chi trả thành công | **1.615** | 1.461–2.358 | 1.245 | 11.0 | `payouts_settlement_idx`, `settlement_items_settlement_amount_idx` | settlements(11) |
| Q14 | Báo cáo hoàn tiền và đổi trả theo shop (N ngày) | **58.116** | 55.594–75.367 | 1.845 | 20.0 | `seller_orders_delivered_idx` | refunds(0), return_requests(0) |
| Q15 | Nova Picks: combo còn đủ hàng, "giá từ" theo offer hiện tại | **1.868** | 1.689–2.34 | 7.754 | 0.0 | `bundles_pk` | bundle_items(0), inventories(0), listing_variants(0), product_listings(0), product_variants(0), products(0), sellers(0), stores(0) |

### Nhận xét từng truy vấn

- **Q01**: Viết lại dạng `LATERAL` theo từng sản phẩm: duyệt `products_active_published_idx` theo thứ tự, mỗi sản phẩm tra offer qua index, dừng ở 20 dòng. Bản `GROUP BY` toàn catalog ban đầu đo 127,3 ms.
- **Q02**: GIN trigram `products_name_search_trgm_idx` lọc tên không dấu; phần còn lại là tính giá thấp nhất cho các sản phẩm khớp (từ phổ biến khớp nhiều sản phẩm).
- **Q03**: `listing_variants_product_variant_all_idx` lấy mọi offer của một biến thể chuẩn; tồn tra qua `inventories_listing_variant_idx`.
- **Q04**: `variant_compatibilities_device_status_idx` lọc kết luận Nova Fit; offer công khai tra theo biến thể chuẩn (kết luận dùng chung cho mọi shop bán cùng biến thể).
- **Q05**: Danh sách quản lý của một shop (~1.000 SKU/shop trên dataset): hash join trên listing_variants. Chấp nhận cho trang Seller Center có phân trang.
- **Q06**: Tra tồn theo `inventories_listing_variant_idx` cho vài SKU.
- **Q07**: `orders_user_placed_idx` + `seller_orders_order_store_uk`: đơn cha và các đơn con không cần sort.
- **Q08**: Partial index `seller_orders_store_queue_idx` chỉ chứa đơn con đang chờ xử lý của shop.
- **Q09**: `seller_ledger_entries_store_cover_idx` (V032, covering) phục vụ báo cáo theo shop bằng index-only scan.
- **Q10**: GMV 90 ngày theo `seller_orders_delivered_idx` (báo cáo back-office).
- **Q11**: `seller_ledger_entries_occurred_idx` (V032) quét theo khoảng thời gian. Truy vấn gốc tính toàn lịch sử (365,3 ms); bản hiện tại giới hạn 3 tháng gần nhất, đúng nhu cầu màn hình quản trị.
- **Q12**: Viết lại: công nợ = Σ ledger theo shop − Σ kỳ PAID (bất biến `settlement.total_amount = Σ settlement_items` do DB đảm bảo) thay vì anti-join 640k bút toán với settlement_items (743,8 ms). Kết quả hai cách đã đối chiếu trùng khớp trên `nova_dev`.
- **Q13**: Đối soát kỳ của một shop: `settlement_items_settlement_amount_idx` (INCLUDE amount) và `payouts_settlement_idx`.
- **Q14**: Báo cáo hoàn tiền/đổi trả theo shop trong 90 ngày, đi từ `seller_orders_delivered_idx`.
- **Q15**: Dataset hiệu năng không tạo combo (0 dòng), nên số đo chỉ xác nhận kế hoạch thực thi; trên `nova_dev` view được đo với combo thật.

## 4. Tối ưu rút ra từ đo đạc (trước → sau, cùng dataset)

| Truy vấn | Trước | Sau | Thay đổi |
|---|---|---|---|
| Q01 catalog công khai | 127,306 ms (GROUP BY toàn catalog, seq scan 60.000 listing variant) | **1.996 ms** | Viết lại dạng LATERAL + LIMIT trên index sắp xếp. |
| Q11 hoa hồng Nova theo tháng | 365,314 ms (seq scan 320.453 bút toán, toàn lịch sử) | **41.419 ms** | Index `seller_ledger_entries_occurred_idx` (V032) + giới hạn 3 tháng. |
| Q12 công nợ phải trả | 743,839 ms (anti-join ledger × settlement_items) | **72.724 ms** | Viết lại theo bất biến tổng kỳ; kết quả đối chiếu trùng khớp. |
| Q09 doanh thu shop theo tháng | dùng `seller_ledger_entries_store_idx` | **7.193 ms** | Thay bằng covering index `seller_ledger_entries_store_cover_idx` (V032). |

**Tóm tắt:** các truy vấn trên luồng khách hàng và Seller Center (Q01, Q03, Q04, Q06–Q08, Q13, Q15) chạy dưới ~3 ms. Q02, Q05 dưới 20 ms. Các báo cáo back-office (Q10–Q12, Q14) mất 40–75 ms trên 640.000 bút toán / 400.000 đơn con. Mức này chấp nhận được ở quy mô MVP; khi dữ liệu tăng thêm một bậc mới cần bảng tổng hợp theo ngày (xem future-expansion.md).

## 5. Cùng truy vấn trên dữ liệu demo `nova_dev` (111 đơn cha, 128 đơn con)

Dùng để xác nhận truy vấn đúng cú pháp/kết quả trên dữ liệu thật của demo. Với bảng nhỏ, PostgreSQL chọn seq scan vì rẻ hơn index; đây là hành vi đúng.

| Query | Mô tả | Median (ms) | Min–Max (ms) | Planning (ms) | Rows | Index được dùng | Seq scan (bảng(số dòng đọc)) |
|---|---|---|---|---|---|---|---|
| Q01 | Catalog công khai: sản phẩm có ít nhất một offer, mới nhất trước, kèm giá thấp nhất | **0.963** | 0.816–2.158 | 3.603 | 20.0 | `product_listings_id_store_product_uk`, `product_variants_id_product_uk`, `products_active_category_idx`, `products_active_published_idx`, `stores_pk` | listing_variants(98), sellers(5) |
| Q02 | Tìm kiếm không dấu trên catalog công khai | **1.6** | 1.474–2.014 | 12.231 | 3.0 | `product_listings_id_store_product_uk`, `product_variants_id_product_uk`, `products_active_published_idx`, `stores_pk` | listing_variants(490), sellers(5) |
| Q03 | So sánh offer của nhiều shop cho một biến thể chuẩn (giá, tồn, thời gian chuẩn bị) | **0.652** | 0.519–2.938 | 3.957 | 3.0 | `listing_variants_listing_variant_uk`, `products_active_published_idx`, `stores_seller_idx` | inventories(3), product_listings(236), product_variants(3), sellers(5) |
| Q04 | Nova Fit: offer công khai tương thích với thiết bị (kết luận dùng chung theo biến thể chuẩn) | **0.83** | 0.744–0.96 | 10.434 | 13.0 | `product_listings_id_store_product_uk`, `product_variants_id_product_uk`, `products_active_published_idx`, `stores_pk`, `variant_compatibilities_pair_uk` | listing_variants(490), sellers(5) |
| Q05 | Quản lý sản phẩm của shop: listing, trạng thái duyệt, tồn khả dụng | **0.387** | 0.299–0.414 | 2.244 | 50.0 | — | inventories(98), listing_variants(99), product_listings(37), products(38) |
| Q06 | Tồn khả dụng của các SKU trong giỏ (kiểm tra trước checkout) | **0.298** | 0.249–0.722 | 2.466 | 5.0 | `carts_user_uk`, `inventories_listing_variant_idx`, `order_items_order_idx`, `orders_pk` | cart_items(22), listing_variants(99) |
| Q07 | Lịch sử đơn của khách: đơn cha + từng đơn con theo shop | **0.263** | 0.217–7.138 | 1.215 | 6.0 | `orders_user_placed_idx`, `seller_orders_order_store_uk` | — |
| Q08 | Dashboard đơn của shop: đơn con cần xử lý, cũ nhất trước | **0.142** | 0.106–2.349 | 0.85 | 31.0 | — | seller_orders(31) |
| Q09 | Doanh thu thuần của shop theo tháng (ledger) | **0.099** | 0.093–0.197 | 0.751 | 0.0 | — | seller_ledger_entries(0) |
| Q10 | GMV nền tảng theo ngày (N ngày gần nhất) — không phải doanh thu Nova | **0.404** | 0.261–1.286 | 0.802 | 50.0 | — | seller_orders(77) |
| Q11 | Doanh thu hoa hồng của Nova theo tháng, 3 tháng gần nhất (sau đảo hoa hồng do hoàn tiền) | **0.304** | 0.236–0.329 | 0.919 | 1.0 | — | seller_ledger_entries(21) |
| Q12 | Công nợ phải trả nhà bán, top 20 shop | **0.264** | 0.213–0.364 | 1.734 | 3.0 | — | seller_ledger_entries(42), settlements(3), stores(6) |
| Q13 | Đối soát kỳ: tổng kỳ = Σ bút toán = Σ chi trả thành công | **0.111** | 0.084–0.116 | 1.091 | 0.0 | `payouts_settlement_idx`, `settlement_items_settlement_amount_idx` | settlements(0) |
| Q14 | Báo cáo hoàn tiền và đổi trả theo shop (N ngày) | **0.29** | 0.285–2.945 | 1.378 | 4.0 | — | refunds(7), return_requests(5), seller_orders(77) |
| Q15 | Nova Picks: combo còn đủ hàng, "giá từ" theo offer hiện tại | **1.369** | 1.196–2.01 | 5.774 | 4.0 | `bundle_items_pk`, `bundles_scenario_budget_idx`, `product_listings_id_store_product_uk`, `product_variants_id_product_uk`, `products_active_published_idx`, `stores_pk` | inventories(98), listing_variants(98), sellers(5) |
