# NOVA v3.0 — MARKETPLACE DATABASE FOUNDATION COMPLETION REPORT

> Ngày: 02.12.2026. Phạm vi: database (PostgreSQL 18.7, schema `nova`). Mọi số liệu lấy từ catalog PostgreSQL, output Flyway/pg_prove/script và file trong `database/tests/results/` của lần chạy ngày này. Trạng thái dùng PASS / FAIL / NOT RUN. Backend và Flutter **chưa** được xây dựng; không có thay đổi nào được commit hoặc push.

## 1. Tình trạng database trước chuyển đổi

Nova v2.0 single vendor (Phase 01, commit `a4783ce`): Flyway V001–V018, **56 bảng**, 555 cột, 93 FK, 179 CHECK, 57 UNIQUE, 211 index, 77 trigger. `nova_dev` có 80 đơn (61.786.800 VND), 161 dòng đơn, 65 SKU. Bộ test v2: 188/188 PASS. Backup trước chuyển đổi: `database/backup/pre-v3/nova_dev_20261202_031332.dump` (đã Verify).

## 2. Tình trạng database sau chuyển đổi

Nova v3.0 curated multi-vendor marketplace: Flyway V001–V032 (V001–V018 giữ nguyên byte-by-byte so với `a4783ce`), **73 bảng**, 801 cột, 2 view, 83 hàm (30 SECURITY DEFINER), 128 trigger. `nova_dev` 20 MB, 0 vi phạm consistency, health OK. Dữ liệu v2 nằm trong shop "Nova Legacy Store" do nền tảng vận hành; dữ liệu demo marketplace gồm 5 nhà bán/shop, 99 listing variant, 111 đơn cha.

## 3. Bảng giữ nguyên (KEEP — 33)

`account_tokens, addresses, brands, bundle_items, bundles, carts, categories, collection_items, collections, compatibility_standards, customer_devices, device_model_standards, device_models, device_types, notifications, order_status_transitions, payment_events, permissions, product_images, products, refresh_tokens, role_permissions, roles, shipment_events, shipping_providers, usage_scenarios, user_roles, users, variant_compatibilities, variant_standards, warranty_claims, warranty_records, wishlist_items` (cấu trúc không đổi; `roles`/`permissions` đổi dữ liệu ở V019).

## 4. Bảng bổ sung (ADD — 17)

`sellers, seller_verifications, stores, store_members, product_listings, listing_variants, product_moderations, inventories, seller_orders, order_address_snapshots, payment_allocations, commission_rules, commission_records, seller_ledger_entries, settlements, settlement_items, payouts`.

## 5. Bảng thay đổi (MODIFY — 23)

`audit_logs, cart_items, inventory_balances, inventory_movements, inventory_reservations, order_discounts, order_items, order_status_history, orders, payments, product_reviews, product_variants, purchase_receipt_items, purchase_receipts, refunds, return_request_items, return_requests, shipments, support_ticket_messages, support_tickets, vouchers, warehouses, warranty_policies`. Chi tiết từng cột/ràng buộc: `schema-diff-v2-v3.md` (sinh từ catalog). **REMOVE: 0 bảng, 0 cột.**

## 6. Cấu trúc deprecated

`inventory_balances` (đóng băng); `product_variants.price / compare_at_price / cost_price`; `orders.recipient_* / shipping_*` (thay bằng `order_address_snapshots`, 111/111 đơn có snapshot); `orders.confirmed_at` và mốc tương tự; `vouchers` / `order_discounts` (LEGACY/P1, app không INSERT được). Contract phá hủy **chưa** thực hiện — điều kiện chặn ở `marketplace-migration-report.md` §6.

## 7. Tổng số bảng thực tế

**73** bảng nghiệp vụ (+ `flyway_schema_history`), 801 cột, 2 view (`v_public_listing_variants`, `v_bundle_pricing`).

## 8. Tổng số quan hệ

**158** khóa ngoại, trong đó **40 FK kép** bảo đảm cùng shop / cùng đơn / cùng sản phẩm (TC-SCH-013). Chỉ 2 FK có ON DELETE CASCADE (`cart_items`, `collection_items`).

## 9. Tổng số constraint

| Loại | Số lượng |
|---|---|
| PRIMARY KEY | 73 |
| FOREIGN KEY | 158 |
| UNIQUE | 93 (+ 12 partial unique index) |
| CHECK | 253 |
| EXCLUDE | 2 (`commission_rules_no_overlap_ck`, `settlements_no_overlap_ck`) |
| Constraint trigger (deferred) | 6 |
| NOT NULL | 586 |

## 10. Tổng số index

**342** index (gồm index của PK/UNIQUE). Mọi FK có index hỗ trợ trừ 5 FK cột audit được ghi nhận (TC-SCH-006).

## 11. Migration Summary

| Kiểm tra | Kết quả |
|---|---|
| V001–V018 không bị sửa (so với commit `a4783ce`) | PASS (`git diff` rỗng) |
| 14 migration mới V019–V032 theo Expand → Backfill/Validate (V027) → Contract an toàn (V028) | PASS |
| Fresh installation 32 migration (5–6 s) | PASS (TC-MIG-003) |
| validate, no-op, checksum tamper, failed migration rollback, NOT NULL sau backfill | PASS (TC-MIG-001, 002, 004…008) |
| Upgrade bản sao dữ liệu v2 (V018 → V032) | PASS (TC-UPG-001…007) |
| Áp dụng lên `nova_dev` sau khi rehearsal PASS | PASS (V032, 0 failed) |
| Lỗi phát sinh trong V026 | Sửa bằng migration mới V031, không sửa V026 |

## 12. Data Integrity Summary

| Kiểm tra | Kết quả |
|---|---|
| Consistency audit `nova_test` sau toàn bộ test (kể cả concurrency) | 0 vi phạm (TC-DAT-001) |
| `nova_dev` | 0 vi phạm (TC-DAT-002, health-check) |
| Bản khôi phục | 0 vi phạm (TC-BAK-004) |
| Bản nâng cấp | 0 vi phạm (TC-UPG-006) |
| Lịch sử v2 bảo toàn (18 chỉ số gồm hash MD5 snapshot dòng đơn) | Giống hệt (TC-UPG-002); 80/80/80 đơn → đơn con (TC-UPG-003) |
| Không tạo hoa hồng/ledger/kỳ đối soát cho giao dịch cũ; không tạo tài khoản/hồ sơ giả | 0 dòng; `1/true/0/0` (TC-UPG-004, 005) |
| Seed tái lập (`seed-db -Reset` vào `nova_upgrade_check`) | Số dòng giống hệt `nova_dev` ở cả 73 bảng; tổng tiền, tồn, ledger trùng khớp; nội dung dòng đơn trùng khớp nhưng **mã đơn lệch 1 số thứ tự** (bộ đếm chứng từ là sequence, không rollback; một lần seed lỗi trước đó trên `nova_dev` đã tiêu thụ 1 giá trị) |

## 13. Marketplace Isolation Summary

Tầng database: FK kép (40) chặn liên kết chéo shop; trigger `assert_store_access` chặn ghi chéo shop (`42501 store_access_denied`); `assert_platform_actor` cho thao tác nền tảng. Kiểm chứng: TC-ISO-001…011, TC-ONB-001…005, TC-FUL-006…008, TC-CARE-004…006, TC-FIN-027 — **PASS**. RLS: đánh giá, không bật (ADR-006). **API authorization: NOT RUN** (backend chưa tồn tại).

## 14. Financial Reconciliation Result

| | Shop A | Shop B | Tổng |
|---|---|---|---|
| Allocation | 320.000 | 520.000 | 840.000 |
| Hoa hồng 6% (trên hàng) | 18.000 | 30.000 | 48.000 |
| Phải trả nhà bán | 302.000 | 490.000 | 792.000 |

**840.000 = 48.000 + 792.000** — PASS (TC-FIN-001…005) và khớp trên dữ liệu demo (`ORD-261202-000082`: Lumio 520.000/30.000/490.000, Deskly 320.000/18.000/302.000). Hoàn một phần (−100.000, +6.000), hoàn toàn phần, đảo hoa hồng, hoàn sau đối soát (−300.000 + 18.000 = −282.000), payout trùng, ledger trùng, số dư âm không được duyệt chi — PASS (TC-FIN-010…021, TC-CON-013…020). Đây là mô phỏng, không phải chính sách thương mại; GMV không được tính là doanh thu Nova.

## 15. Test Summary

**219 test case: 219 PASS, 0 FAIL, 0 NOT RUN**; 42/42 quy tắc có ít nhất một test PASS. pg_prove: `Files=7, Tests=198, Result: PASS` (gồm 30 assertion concurrency/deadlock bằng 2 kết nối dblink thật). Theo nhóm: SCH 13, MIG 8, UPG 7, ISO 11, ONB 5, CAT 9, MOD 6, CHK 10, IDM 3, INV 6, FUL 10, SNP 6, PAY 10, FIN 27, CARE 7, FIT 6, PCK 3, IAM 8, REV 3, AUD 2, SEC 20, CON 30, DAT 3, BAK 6. Chi tiết: `test-report.md`. Bộ test v2 (`database/tests/legacy-v2/`) không còn chạy trên schema v3 và được thay bằng bộ v3.

## 16. Performance Summary

`nova_perf` (60 shop, 5.000 sản phẩm, 60.000 listing variant, 200.000 đơn cha, 400.403 đơn con, 500.000 dòng, 640.906 bút toán), trung vị 5 lần, máy phát triển (Docker Desktop/WSL2, cấu hình mặc định — **không phải số production**):

| Truy vấn | ms | Truy vấn | ms |
|---|---|---|---|
| Q01 catalog công khai | 1,996 | Q09 doanh thu shop | 7,193 |
| Q02 tìm kiếm | 19,692 | Q10 GMV 90 ngày | 56,735 |
| Q03 so sánh offer | 0,344 | Q11 hoa hồng Nova | 41,419 |
| Q04 Nova Fit | 2,602 | Q12 công nợ phải trả | 72,724 |
| Q05 quản lý SP shop | 13,982 | Q13 đối soát kỳ | 1,615 |
| Q06 tồn khả dụng | 0,240 | Q14 hoàn/đổi trả | 58,116 |
| Q07 lịch sử đơn | 0,183 | Q15 Nova Picks | 1,868 (dataset không có combo) |
| Q08 hàng đợi đơn shop | 0,119 | | |

Tối ưu có đo trước/sau: Q01 127,306 → 1,996 ms (viết lại LATERAL); Q11 365,314 → 41,419 ms (V032 + giới hạn 3 tháng); Q12 743,839 → 72,724 ms (viết lại theo bất biến kỳ, kết quả đối chiếu trùng khớp). Không dùng partitioning/Redis/Elasticsearch.

## 17. Backup & Recovery Result

`nova_dev_20261202_110506.dump` (830.336 byte, 1.736 mục TOC, 1,9 s) → `nova_restore_check` (≈1 s): TC-BAK-001…006 **PASS** (checksum, restore single-transaction, số dòng giống hệt ở 74 bảng, consistency 0, Flyway validate, quyền). Đã chạy 2 lần (trước và sau khi sửa helper PowerShell), cả hai PASS.

## 18. Documentation Synchronization Result

| Hạng mục | Kết quả |
|---|---|
| README.md và 15 tài liệu bắt buộc trong `docs/database/` | Cập nhật cho v3 |
| 6 tài liệu mới (marketplace-migration-report, store-isolation, commission-and-settlement, schema-diff-v2-v3, requirements-traceability, marketplace-blueprint-v3) | Đã tạo; schema-diff và traceability **sinh tự động** từ catalog + kết quả test |
| Tài liệu v2 | Chuyển vào `docs/database/archive/v2/`, gắn nhãn SUPERSEDED |
| Data dictionary, logical model (relational schema), business rules, ERD | Sinh từ catalog `nova_dev` V032 → khớp database |
| ERD | 12 sơ đồ Mermaid (Marketplace Overview + 9 ERD bắt buộc còn lại + 2 bổ sung), render thử thành công bằng Mermaid CLI 11.4.2; Draw.io `nova-erd.drawio` 11 trang, 114 bảng, 158 cạnh crow's-foot, 0 tham chiếu hỏng (kiểm tra cấu trúc XML). **Mở thử trong ứng dụng draw.io: NOT RUN** |
| Word | `Nova_Marketplace_Blueprint_v3.0_AsBuilt.docx` sinh từ bản as-built; `Nova_Marketplace_Blueprint_v3.0.docx` gốc không bị mở/ghi |
| ADR | ADR-005 cập nhật; ADR-006…010 mới |
| Quét secret | Không có mật khẩu thật nào của `.env` trong file của repository; `.env`, backup, kết quả test bị git-ignore; `.env.example` chỉ có placeholder. PostgreSQL chỉ bind `127.0.0.1:55432` |

## 19. Remaining Risks

1. **Actor GUC là ranh giới tin cậy**: transaction không đặt `nova.actor_user_id` được coi là tác vụ hệ thống và bỏ qua kiểm tra quyền shop. Backend phải đặt actor cho mọi request người dùng.
2. **Đọc chéo shop** chỉ được backend ngăn (chưa có RLS).
3. API authorization chưa tồn tại và chưa kiểm thử.
4. Cấu trúc deprecated vẫn còn; contract cần quyết định sau Phase 02.
5. Voucher marketplace, thuế TMĐT, hóa đơn, phí cổng thanh toán, thu hồi số dư âm chưa thiết kế; chi trả chỉ mô phỏng.
6. Hiệu năng đo trên máy cá nhân; dataset hiệu năng nạp bằng `session_replication_role = replica` (bỏ qua trigger) nên chỉ dùng để đo, không chứng minh nghiệp vụ.
7. Mã chứng từ dùng sequence nên có thể có khoảng trống sau giao dịch lỗi (không ảnh hưởng tính đúng, nhưng mã đơn demo có thể khác sau `-Reset`).
8. `scripts/nova-db.sh`: lệnh `health` đã chạy thử (PASS); `seed --reset` và `test` phiên bản bash **NOT RUN** (logic tương đương bản PowerShell đã chạy).
9. Bộ test v2 không còn chạy được trên schema v3 (giữ để tra cứu).

## 20. Backend Readiness

Sẵn sàng để bắt đầu Phase 02: schema ổn định (V032), Hibernate `ddl-auto=validate` khả thi, role `nova_app` đủ quyền cho checkout nhiều shop (TC-SEC-014), tài liệu bàn giao `backend-handoff.md` (module, JPA mapping, aggregate, repository scoping, membership, FK kép, transaction, locking, idempotency, allocation, hoa hồng, ledger, settlement, refund, REST, constraint-to-error mapping, pagination, audit). Điều kiện bắt buộc của backend: đặt actor mỗi transaction, sắp xếp khóa theo `listing_variant_id`, retry `40P01`, ánh xạ lỗi constraint.

## Definition of Done

| Tiêu chí | Trạng thái | Bằng chứng |
|---|---|---|
| PostgreSQL hoạt động | PASS | health-check OK |
| Migration hợp lệ | PASS | TC-MIG-001…008 |
| Fresh installation thành công | PASS | TC-MIG-003 |
| Upgrade từ schema cũ thành công | PASS | TC-UPG-001…007; `nova_dev` V032 |
| Dữ liệu lịch sử được bảo toàn | PASS | TC-UPG-002, 003 |
| Không orphan record | PASS | FK + consistency 0 vi phạm (TC-DAT, TC-BAK-004, TC-UPG-006) |
| Store Isolation được kiểm chứng ở phạm vi database | PASS | TC-ISO, TC-ONB, TC-SEC (API: NOT RUN — ngoài phạm vi) |
| Master Catalog và Seller Listing phân biệt đúng | PASS | TC-CAT-001…009, TC-FIT-006 |
| SKU thuộc đúng Store | PASS | TC-CAT-002, 003, 006 |
| Inventory không âm | PASS | TC-INV-006, TC-CON-001…003 |
| Multi-Vendor Checkout hoạt động trong test | PASS | TC-CHK-001…010, TC-SEC-014 |
| Seller Orders độc lập | PASS | TC-FUL-001…010 |
| Payment Allocation nhất quán | PASS | TC-PAY-001…010 |
| Commission tính chính xác | PASS | TC-FIN-001…005, 023…025 |
| Seller Ledger không ghi nhận trùng | PASS | TC-FIN-006, 007, TC-CON-013…015 |
| Settlement không đối soát trùng | PASS | TC-FIN-016, TC-CON-016, 017 |
| Refund không vượt giới hạn | PASS | TC-PAY-009, 010, TC-CON-010…012 |
| Backup và Restore được kiểm chứng | PASS | TC-BAK-001…006 |
| ERD khớp database | PASS | Sinh từ catalog, render Mermaid thành công (mở trong draw.io app: NOT RUN) |
| RD khớp database | PASS | `logical-model.md` sinh từ catalog |
| Data Dictionary khớp database | PASS | Sinh từ catalog |
| Tài liệu nghiệp vụ khớp database | PASS | Tài liệu viết tay đã đối chiếu tên bảng/constraint/hàm với catalog |
| Có Requirements Traceability Matrix | PASS | `requirements-traceability.md` |
| Có báo cáo bàn giao Backend | PASS | `backend-handoff.md` |
| Không có secret trong source code | PASS | Quét §18 |
| Có kết quả kiểm thử thực tế | PASS | `test-report.md` (219/219) |

Không tuyên bố "hoàn thành 100%": các hạng mục NOT RUN và rủi ro ở §19 vẫn còn. Phase này dừng tại database; không tự chuyển sang Backend hoặc Flutter.
