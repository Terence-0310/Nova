# Hoa hồng, sổ công nợ nhà bán, đối soát và chi trả (BR-08, BR-09)

> **Mô phỏng.** Đây là mô hình dữ liệu và kịch bản tài chính để kiểm thử, **không phải chính sách thanh toán thương mại đã được phê duyệt**. Không có kết nối ngân hàng/cổng chi trả thật; không lưu số tài khoản, thẻ, CVV, OTP. Chi trả (`payouts`) chỉ ghi trạng thái mô phỏng với `external_ref` dạng `SIM-…`.
> **GMV không phải doanh thu của Nova.** Doanh thu của Nova trong mô hình này là hoa hồng thuần (sau đảo hoa hồng do hoàn tiền).

## 1. Dòng tiền

```text
Khách trả 1 payment ──► payment_allocations (1 dòng / đơn con, = tổng đơn con)
                              │ COLLECTED khi: online thành công, hoặc COD giao thành công đơn con đó
                              ▼
Đơn con DELIVERED/COMPLETED + allocation COLLECTED
   ├─► SALE_CREDIT       +allocation (hàng + phí giao của shop)      event_key SO:<id>:SALE
   └─► COMMISSION_DEBIT  −fee                                         event_key SO:<id>:COMMISSION
Hoàn tiền thành công
   ├─► REFUND_DEBIT      −số tiền hoàn                                event_key RF:<id>:DEBIT
   └─► COMMISSION_REVERSAL +floor(phần hàng hoàn × bps / 10000)        event_key RF:<id>:COMMISSION
Ledger (available_at = occurred_at + payout_hold_days) ──► settlement_items ──► settlements (kỳ) ──► payouts (mô phỏng)
```

Quy ước dấu: `signed_amount > 0` = Nova nợ shop thêm; `< 0` = giảm số Nova nợ. CHECK theo loại bút toán bảo đảm dấu đúng (TC-FIN-009).

## 2. Hoa hồng

| Quy tắc | Cơ chế |
|---|---|
| Tỷ lệ tính bằng **basis point** (600 bps = 6%), số nguyên 0–10000 | CHECK `commission_rules` (TC-FIN-024) |
| Cơ sở = giá hàng của đơn con sau giảm giá do shop chịu; **không tính phí giao** | CHECK công thức trên `commission_records`: `fee = floor(base × bps / 10000)` (TC-FIN-003) |
| Chọn quy tắc lúc checkout: STORE đang hiệu lực ưu tiên PLATFORM_DEFAULT | `nova.select_commission_rule` (TC-CHK-004) |
| Hai quy tắc ACTIVE cùng phạm vi (và cùng shop) không chồng thời gian | EXCLUDE `btree_gist` trên khoảng hiệu lực (TC-FIN-023) |
| Snapshot rule/bps/base tại checkout; sửa quy tắc sau đó không đổi đơn cũ | `commission_records` + DB-GRANT (app chỉ SELECT) (TC-FIN-025, TC-SEC-007) |
| Không tính hoa hồng trùng | unique 1 commission record / đơn con; ledger unique `event_key` (TC-FIN-006, 007) |
| Shop do nền tảng vận hành (legacy) không có hoa hồng/ledger | trigger bỏ qua `is_platform_operated` |
| Đơn con bị hủy trước khi ghi nhận | commission → CANCELLED, không có bút toán (TC-FIN-026) |

## 3. Kịch bản đối soát bắt buộc (blueprint §29)

Giả định: không voucher, không phí bên thứ ba, hoa hồng 6% trên giá hàng, phí giao thuộc nhà bán.

| | Shop A | Shop B | Tổng |
|---|---|---|---|
| Hàng hóa | 300.000 | 500.000 | 800.000 |
| Phí giao | 20.000 | 20.000 | 40.000 |
| **Payment allocation** | **320.000** | **520.000** | **840.000 = Order total** |
| **Hoa hồng 6%** | **18.000** | **30.000** | **48.000** |
| **Phải trả nhà bán** | **302.000** | **490.000** | **792.000** |

**840.000 = 48.000 + 792.000.**

Kiểm chứng:

| Nơi | Kết quả |
|---|---|
| Test pgTAP (fixture shop-a 300.000 / shop-b 500.000) | TC-FIN-001…005: PASS |
| Dữ liệu demo `nova_dev`, đơn `ORD-261202-000082` (đơn S1, khóa idempotency `aaaaaaaa-…-0001`; mã đơn phụ thuộc bộ đếm chứng từ nên có thể khác sau `seed-db -Reset`) | Lumio Official (-A): 500.000 + 20.000 → allocation 520.000, hoa hồng 30.000, phải trả 490.000. Deskly Studio (-B): 300.000 + 20.000 → 320.000, 18.000, 302.000. Cả hai COMPLETED, COLLECTED |

Các kiểm tra thêm:

| Tình huống | Kết quả mong đợi | Test |
|---|---|---|
| Hoàn một phần 100.000 hàng | REFUND_DEBIT −100.000, COMMISSION_REVERSAL +6.000 | TC-FIN-010 |
| Hoàn toàn bộ một đơn con (hàng + ship) | Đảo đúng toàn bộ hoa hồng; hoàn phí giao không đảo hoa hồng; số còn nợ shop cho đơn đó = 0 | TC-FIN-011, 012 |
| Hoàn sau khi kỳ đã PAID | −300.000 + 18.000 = **−282.000** ghi vào kỳ sau, kỳ cũ không bị sửa | TC-FIN-020; demo: Deskly `RF:7:DEBIT` −300.000, `RF:7:COMMISSION` +18.000 |
| Số dư âm | Không được duyệt chi (approved_amount > 0), mang sang kỳ sau; **không thu ngược từ nhà bán** ở phase này | TC-FIN-021 |
| Ghi ledger trùng (kể cả đồng thời) | Bị từ chối bởi unique `event_key` | TC-FIN-006/007, TC-CON-013…015 |
| Một bút toán vào hai kỳ (kể cả đồng thời) | Bị từ chối (unique `ledger_entry_id`) | TC-FIN-016, TC-CON-016/017 |
| Chi trả trùng / vượt số duyệt (kể cả đồng thời) | Bị từ chối (bộ đếm `paid_amount` + CHECK + row lock) | TC-FIN-017…019, TC-CON-018…020 |

## 4. Đối soát (settlement)

| Bước | Quy tắc |
|---|---|
| DRAFT | Tạo kỳ cho một shop; thêm bút toán có `available_at` ≤ cuối kỳ và chưa thuộc kỳ nào; `total_amount` = Σ item (trigger) |
| APPROVED | Chỉ nhân sự nền tảng (database kiểm tra vai trò PLATFORM_*; quyền chi tiết `settlement.manage` do backend kiểm tra); chỉ khi tổng > 0; kỳ, shop, tổng đóng băng |
| PAID | Khi Σ payout SUCCEEDED = approved_amount; payout FAILED trả lại hạn mức |
| CANCELLED | Chỉ từ DRAFT; bút toán được giải phóng cho kỳ khác |
| Kỳ của một shop không chồng nhau | EXCLUDE trên `daterange(period_start, period_end)` (TC-FIN-022) |

Trạng thái demo (`nova_dev`, 02.12.2026):

| Shop | Kỳ | Trạng thái | Tổng | Đã trả |
|---|---|---|---|---|
| Deskly Studio | 01–15/11/2026 | PAID | 613.400 | 613.400 |
| Lumio Official | 01–15/11/2026 | PAID | 1.075.200 | 1.075.200 |
| Kabo Cable House | 01–15/11/2026 | PAID | 160.060 | 160.060 |
| Lumio Official | 16–30/11/2026 | APPROVED | 2.589.380 | 0 |
| Deskly Studio | 16–30/11/2026 | DRAFT | 39.610 | 0 |

Quy tắc hoa hồng demo: `COMM-DEFAULT-2026` 600 bps từ 01/11/2026; `COMM-DESKLY-PROMO` 500 bps cho Deskly 20/11–31/12/2026; `COMM-DRAFT-2027` 650 bps (DRAFT, chưa áp dụng). Thời điểm lưu UTC (ví dụ 2026-10-31 17:00 UTC = 01/11/2026 00:00 giờ Việt Nam).

## 5. Định nghĩa báo cáo

| Chỉ số | Định nghĩa |
|---|---|
| GMV | Σ `seller_orders.total_amount` của đơn con DELIVERED/COMPLETED (theo ngày giao) |
| Doanh thu hoa hồng Nova | Σ COMMISSION_DEBIT − Σ COMMISSION_REVERSAL (theo ngày hạch toán) |
| Doanh thu thuần shop | Σ SALE_CREDIT − Σ REFUND_DEBIT |
| Công nợ còn phải trả | Σ ledger của shop − Σ kỳ PAID |
| Đủ điều kiện chi ngay | Phần ledger có `available_at ≤ now()` − Σ kỳ PAID |

Truy vấn tham chiếu: Q09–Q14 trong `database/queries/business_queries.sql` (đo hiệu năng ở `performance-report.md`).

## 6. Ngoài phạm vi (cần quyết định kinh doanh)

Thuế (VAT, khấu trừ thuế TMĐT cho hộ/cá nhân kinh doanh), phí cổng thanh toán, voucher do nền tảng/shop chịu, thu hồi số dư âm, hóa đơn điện tử, chi trả thật qua ngân hàng (cần KYC tài khoản nhận và đơn vị trung gian thanh toán được cấp phép). Không có phần nào được mô phỏng như thể đã được phê duyệt.
