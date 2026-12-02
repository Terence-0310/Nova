> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Chiến lược index

Nguyên tắc: **index theo access pattern đã biết, kiểm chứng bằng EXPLAIN ANALYZE, không index mọi cột.** Số liệu thực tế: [performance-report.md](performance-report.md).

## 1. Các nhóm index

| Nhóm | Mục đích | Ví dụ |
|---|---|---|
| PK / UNIQUE | Toàn vẹn + tra cứu theo khóa | `product_variants_sku_uk`, `orders_code_uk`, `orders_idempotency_uk` |
| Partial UNIQUE | Quy tắc "tối đa một … khi …" | `payments_one_succeeded_per_order_uk`, `addresses_one_default_per_user_uk`, `shipments_one_active_per_order_uk` |
| Index khóa ngoại | JOIN cha–con, tránh khóa/quét toàn bảng con khi kiểm tra FK | `order_items_variant_idx`, `inventory_movements_variant_time_idx` |
| Index truy vấn (V016) | Q01–Q16 | xem bảng 2 |
| GIN trigram | Tìm "chứa chuỗi" không dấu | `products_name_search_trgm_idx`, `device_models_search_idx` |
| BRIN | Bảng chỉ thêm, tăng theo thời gian | `audit_logs_created_brin` |

## 2. Index phục vụ truy vấn nghiệp vụ

| Truy vấn | Index | Thiết kế | Kết quả đo (nova_perf) |
|---|---|---|---|
| Q01 danh sách mới nhất | `products_active_published_idx (published_at DESC, id DESC) WHERE status='ACTIVE'` | Partial index + thứ tự khớp ORDER BY → không sort, dừng sau 20 dòng | < 1 ms |
| Q02 tìm theo tên | `products_name_search_trgm_idx` GIN `f_search_key(name) gin_trgm_ops` | Cùng hàm chuẩn hóa ở index và truy vấn | Từ hiếm ≈ 0,3 ms |
| Q03 lọc danh mục/hãng/giá | `products_active_category_idx (category_id, published_at DESC) WHERE ACTIVE` + `product_variants_product_idx` | Danh mục là điều kiện chọn lọc nhất nên đứng đầu | ≈ 1 ms |
| Q04 tương thích thiết bị | `variant_compatibilities_device_status_idx (device_model_id, status)` | Cột bằng nhau trước, IN sau | ≈ 1–2 ms |
| Q07 đơn của khách | `orders_user_placed_idx (user_id, placed_at DESC)` | Không sort | ≈ 0,1 ms |
| Q08 hàng đợi nhân viên | `orders_open_queue_idx (status, placed_at) WHERE status IN (3 trạng thái mở)` | Partial: chỉ vài % số đơn | ≈ 0,1 ms |
| Q09/Q11 doanh thu theo ngày giao | `orders_delivered_at_idx WHERE delivered_at IS NOT NULL` | | ≈ 0,1–0,5 s (báo cáo) |
| Đơn hôm nay / 7 ngày | `orders_placed_at_idx` | Báo cáo 12 tháng cố ý dùng seq scan | Bitmap Index Scan |
| Q15 bảo hành còn hạn | `orders_user_placed_idx` → `order_items_order_variant_uk` → `warranty_records_order_item_uk` | | ≈ 0,2 ms |
| Q16 voucher dùng được | `vouchers_active_period_idx (ends_at) WHERE status='ACTIVE'` | | ≈ 0,1 ms |

Thứ tự cột composite: **cột so sánh bằng trước, cột phạm vi/sắp xếp sau** (`(user_id, placed_at)`, `(status, placed_at)`, `(device_model_id, status)`).

## 3. Index đã cân nhắc và KHÔNG tạo

| Ứng viên | Lý do không tạo |
|---|---|
| `product_variants (price, product_id) WHERE ACTIVE` | **Đã thử và bỏ**: planner không dùng cho Q03 (lọc giá luôn đi cùng danh mục) |
| GIN trên `products.specifications` | Chưa có truy vấn lọc theo JSONB |
| Index trên mọi cột `status` riêng lẻ | Độ chọn lọc thấp. Dùng partial index đúng truy vấn thay thế |
| Full-text search `tsvector` | Tên sản phẩm ngắn; trigram + unaccent đủ cho "chứa chuỗi" tiếng Việt không dấu. Cân nhắc khi tìm trong mô tả dài |
| Index FK cho 5 cột "người tạo" (`bundles.created_by`, `purchase_receipts.created_by/posted_by`, `user_roles.granted_by`, `vouchers.created_by`) | Người dùng không bao giờ bị xóa cứng nên kiểm tra FK phía cha không chạy, và không truy vấn nào lọc theo các cột này. Là ngoại lệ có ghi nhận trong TC-SCH-006 |
| Redis, Elasticsearch, partitioning, sharding | Không cần ở quy mô hiện tại (đặc tả cấm thêm khi chưa cần) |

## 4. FK phức hợp

Với FK kép (ví dụ `inventory_reservations (order_item_id, variant_id)`), index hỗ trợ bắt đầu bằng cột chọn lọc nhất (thường là cột đã UNIQUE như `order_item_id`). TC-SCH-006 kiểm tra mọi FK có index bắt đầu bằng một trong các cột FK.

## 5. Theo dõi

- `pg_stat_user_indexes.idx_scan = 0` sau một thời gian chạy thật → ứng viên xóa.
- `pg_stat_statements` đã được nạp (`shared_preload_libraries`). Bật extension ở production để tìm truy vấn chậm.
- `log_min_duration_statement = 1000 ms` trên dev.
