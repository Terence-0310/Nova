# ADR-010: Hoa hồng bằng basis point, sổ công nợ append-only, đối soát theo kỳ

- Trạng thái: **Chấp nhận** (02.12.2026)
- Bối cảnh: Nova thu hoa hồng và chi trả cho nhà bán; cần chính xác đến đồng, không ghi trùng, chịu được hoàn tiền sau khi đã chi trả.

## Quyết định

- Tỷ lệ `rate_bps` (integer), phí = `floor(base × bps / 10000)`, CHECK trên bản ghi; quy tắc có khoảng hiệu lực không chồng (EXCLUDE). Snapshot mỗi đơn con.
- Công nợ là **ledger append-only** với `event_key` duy nhất cho mỗi sự kiện; số dư = Σ bút toán. Không bao giờ sửa bút toán — điều chỉnh bằng bút toán mới.
- Hoàn tiền sinh REFUND_DEBIT + COMMISSION_REVERSAL; nếu kỳ cũ đã chi trả, số âm rơi vào kỳ sau.
- Kỳ đối soát nhóm bút toán (mỗi bút toán tối đa một kỳ), duyệt khi tổng > 0, chi trả có bộ đếm và idempotency key. Chi trả là mô phỏng.

## Hệ quả

Kịch bản 840.000 = 48.000 + 792.000 và hoàn sau đối soát −282.000 được kiểm chứng (TC-FIN-001…027). GMV không bị coi là doanh thu Nova.
