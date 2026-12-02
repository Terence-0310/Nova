# Nova Marketplace Blueprint v3.0 — As-built (Database)

> Bản **as-built** mô tả database **đã triển khai và kiểm chứng** ngày 02.12.2026 (Flyway V001–V032). Tài liệu yêu cầu gốc `Nova_Marketplace_Blueprint_v3.0.docx` được giữ nguyên, không bị ghi đè. Bản Word của tài liệu này: `Nova_Marketplace_Blueprint_v3.0_AsBuilt.docx` (sinh bằng `database/scripts/export_asbuilt_docx.py`).
> Mọi số liệu bên dưới lấy từ catalog và kết quả chạy thật.

## 1. Tóm tắt

Nova là sàn thương mại điện tử có tuyển chọn cho phụ kiện công nghệ: nhiều nhà bán đã được duyệt bán trên một catalog chuẩn; Nova kiểm duyệt, thu hộ, thu hoa hồng, đối soát và chi trả (mô phỏng). Database PostgreSQL 18.7 gồm **73 bảng**, 158 khóa ngoại (40 FK kép chống liên kết chéo shop), 253 CHECK, 93 UNIQUE, 2 EXCLUDE, 342 index, 128 trigger. Bộ kiểm thử: **219 test case, 219 PASS**.

## 2. Đối chiếu yêu cầu blueprint → triển khai

| Mục blueprint | Triển khai | Tài liệu |
|---|---|---|
| Nhà bán, xác minh, shop, thành viên | `sellers`, `seller_verifications`, `stores`, `store_members` (V019) | store-isolation.md |
| Master catalog vs listing | `products`/`product_variants` (chuẩn) + `product_listings`/`listing_variants` (offer của shop) (V020) | logical-model.md |
| Kiểm duyệt | `product_moderations`, trạng thái kiểm duyệt trên listing, view công khai | business-rules.md BR-02.4 |
| Tồn kho theo shop, operation key | `inventories`, `inventory_movements.operation_key` (V021) | ADR-008 |
| Giỏ nhiều shop, đơn cha + đơn con | `cart_items.listing_variant_id`, `orders`, `seller_orders`, `order_address_snapshots` (V022) | ADR-009 |
| Idempotency checkout có request hash | `orders (user, key)` + `checkout_request_hash` + `nova.find_checkout` | transaction-design.md |
| Thanh toán, phân bổ, hoàn tiền | `payments`, `payment_allocations`, `refunds` theo allocation (V023) | commission-and-settlement.md |
| Vận chuyển theo đơn con | `shipments.seller_order_id` | data-dictionary.md |
| Hoa hồng (bps), ledger, đối soát, chi trả | `commission_rules/records`, `seller_ledger_entries`, `settlements`, `settlement_items`, `payouts` (V024) | commission-and-settlement.md |
| Nova Fit, Nova Picks | Giữ từ v2; Fit gắn biến thể chuẩn; Picks tính từ offer rẻ nhất (V029) | ADR-007 |
| Nova Care theo shop | ticket/đổi trả gắn đơn con + shop (V025) | business-rules.md BR-10 |
| Chuyển đổi dữ liệu cũ | Shop "Nova Legacy Store" do nền tảng vận hành (V027), contract an toàn (V028) | marketplace-migration-report.md |
| Phân quyền | `nova_app` least privilege (V030), hàm phân quyền shop | security-model.md |
| Hiệu năng | Index marketplace (V029, V032), 15 truy vấn đo trên 200.000 đơn | performance-report.md |

## 3. Sai lệch so với blueprint (có chủ đích)

| Blueprint | As-built | Lý do |
|---|---|---|
| `compatibility_rules`, `saved_devices`, `warranty_snapshots`, `ticket_events` | `variant_compatibilities`, `customer_devices`, `warranty_records` (+ snapshot trên dòng đơn), `support_ticket_messages` | Giữ bảng v2 có dữ liệu/test (ADR-007) |
| `delta_reserved` trên movement | `inventory_reservations` với vòng đời riêng | Cần giải phóng theo từng đơn con (ADR-008) |
| Voucher trong checkout | Voucher v2 đóng với checkout marketplace (P1) | Chưa có chính sách voucher shop/nền tảng |
| RLS | Chưa bật; FK kép + trigger + backend lọc | ADR-006 |
| Contract (xóa cấu trúc cũ) | Chưa thực hiện, có điều kiện chặn | marketplace-migration-report.md §6 |

## 4. Kịch bản tài chính bắt buộc

Đơn 840.000 VND (Shop A 300.000 + 20.000 ship; Shop B 500.000 + 20.000 ship), hoa hồng 6%: allocation A 320.000 / B 520.000; hoa hồng 18.000 / 30.000 = 48.000; phải trả 302.000 / 490.000 = 792.000; **840.000 = 48.000 + 792.000** — kiểm chứng bằng test (TC-FIN-001…005) và trên dữ liệu demo (`ORD-261202-000082`). Hoàn sau đối soát: −300.000 + 18.000 = −282.000 mang sang kỳ sau (TC-FIN-020). Đây là mô phỏng, không phải chính sách thương mại đã phê duyệt.

## 5. Kết quả kiểm chứng

| Hạng mục | Kết quả |
|---|---|
| Cài đặt sạch 32 migration | PASS (TC-MIG-003) |
| Nâng cấp bản sao dữ liệu v2 → v3 bảo toàn lịch sử | 7/7 PASS (TC-UPG) |
| pgTAP (7 file, 198 assertion, gồm 30 assertion đa phiên thật) | PASS |
| Backup → restore → verify | 6/6 PASS (TC-BAK) |
| Consistency (test, demo, restore, upgrade) | 0 vi phạm |
| Tổng | 219 PASS / 0 FAIL / 0 NOT RUN |

## 6. Giới hạn

API authorization chưa kiểm thử (backend chưa có); hiệu năng đo trên máy cá nhân; chi trả mô phỏng; thuế/hóa đơn/voucher marketplace chưa thiết kế; đọc chéo shop chỉ được backend ngăn (chưa có RLS).
