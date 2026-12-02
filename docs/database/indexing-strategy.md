# Indexing Strategy — Nova v3.0 Marketplace

Nguyên tắc: index theo **access pattern đã biết**, đo bằng `EXPLAIN ANALYZE` (kết quả: `performance-report.md`), không thêm index "phòng khi". Không partitioning/sharding/Redis/Elasticsearch khi chưa có bằng chứng cần.

## 1. Quy tắc chung

| Quy tắc | Kiểm chứng |
|---|---|
| Mọi FK có index hỗ trợ (cột đầu index trùng cột FK), trừ 5 FK audit-column được ghi nhận | TC-SCH-006 |
| FK kép cần UNIQUE `(id, store_id)` / `(id, order_id)` ở bảng cha — vừa là đích FK vừa là index | TC-SCH-013 |
| Cột chỉ có giá trị ở ít dòng (`approved_by`, `cancelled_by`, `refund_id`…) dùng **partial index** `WHERE col IS NOT NULL` | data-dictionary |
| Hàng đợi công việc dùng partial index theo trạng thái mở | `seller_orders_store_queue_idx`, `product_listings_review_queue_idx`, `sellers_status_idx` |
| Báo cáo dùng **covering index** (`INCLUDE`) khi đo được lợi ích | V032 |

## 2. Index theo access pattern marketplace

| Access pattern | Index | Truy vấn |
|---|---|---|
| Catalog công khai mới nhất | `products_active_published_idx`; offer: `listing_variants_listing_idx`, `product_listings_product_all_idx` | Q01 |
| Tìm kiếm không dấu | GIN trigram `products_name_search_trgm_idx` trên `f_search_key(name)` | Q02 |
| So sánh offer nhiều shop của một biến thể chuẩn | `listing_variants_public_offer_idx (product_variant_id, price_vnd, store_id) WHERE status='ACTIVE'`, `listing_variants_product_variant_all_idx` | Q03 |
| Nova Fit theo thiết bị | `variant_compatibilities_device_status_idx` | Q04 |
| Listing chờ duyệt | `product_listings_review_queue_idx (submitted_at) WHERE PENDING_REVIEW` | Seller moderation |
| Quản lý listing/SKU của shop | `product_listings_store_product_uk`, `listing_variants_store_sku_uk` | Q05 |
| Tồn theo SKU | `inventories_listing_variant_idx`, `inventories_warehouse_variant_uk` | Q06, checkout |
| Đơn của khách | `orders_user_placed_idx`, `seller_orders_order_store_uk` | Q07 |
| Hàng đợi đơn của shop | `seller_orders_store_queue_idx (store_id, status, placed_at) WHERE status mở` | Q08 |
| Lịch sử đơn của shop | `seller_orders_store_placed_idx (store_id, placed_at DESC)` | Seller Center |
| Doanh thu / công nợ shop | `seller_ledger_entries_store_cover_idx (store_id, available_at) INCLUDE (signed_amount, entry_type, occurred_at)` | Q09, Q12 |
| GMV theo ngày | `seller_orders_delivered_idx` | Q10, Q14 |
| Hoa hồng Nova theo thời gian | `seller_ledger_entries_occurred_idx (occurred_at) INCLUDE (entry_type, signed_amount)` | Q11 |
| Đối soát kỳ | `settlement_items_settlement_amount_idx (settlement_id) INCLUDE (amount)`, `payouts_settlement_idx` | Q13 |
| Tiền thu theo shop | `payment_allocations_store_collected_idx WHERE COLLECTED` | báo cáo |
| Idempotency | `orders` (user, key), `seller_ledger_entries_event_key_uk`, `inventory_movements` operation key, `refunds_idempotency_uk` | checkout, ledger |

## 3. Index đã bỏ / thay thế (có bằng chứng)

| Index | Quyết định |
|---|---|
| `listing_variants_product_variant_idx` | Bỏ ở V029, thay bằng `listing_variants_public_offer_idx` (bao trùm, partial) |
| `seller_ledger_entries_store_idx` | Bỏ ở V032, thay bằng covering index; Q09 7,2 ms trên 640.906 bút toán |
| `product_variants_active_price_idx` (v2) | Đã bỏ từ v2 vì không truy vấn nào dùng |

## 4. Kết quả đo chính (nova_perf, trung vị 5 lần)

| Truy vấn | Trước | Sau |
|---|---|---|
| Q01 catalog công khai | 127,306 ms | 1,996 ms |
| Q11 hoa hồng theo tháng | 365,314 ms | 41,419 ms |
| Q12 công nợ phải trả | 743,839 ms | 72,724 ms |

Số liệu trên máy phát triển, không phải cam kết production.

## 5. Theo dõi khi vận hành

`pg_stat_user_indexes.idx_scan = 0` sau một chu kỳ nghiệp vụ → xem xét bỏ; `pg_stat_statements` cho truy vấn chậm; bảng tổng hợp ngày cho báo cáo khi số bút toán tăng thêm một bậc (future-expansion.md).
