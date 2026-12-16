# 04 — Pipeline thu thập và xử lý tri thức

## Lệnh

| Lệnh | Bước (§9) | Script |
|---|---|---|
| `npm run kb:fetch [-- --dry-run --force --only SRC-A,SRC-B --max N]` | 2–6: chuẩn hóa URL, kiểm robots/giấy phép, tải nội dung được phép, tách văn bản | `knowledge/scripts/fetch-sources.ts` |
| `npm run kb:test [-- --only TC-0001 --file <jsonl>]` | 12: kiểm thử kỹ thuật | `test-technical.ts` |
| `npm run kb:verify` | 11–12: đối chiếu trích đoạn với snapshot, suy ra mức xác minh | `verify-evidence.ts` |
| `npm run kb:gate` | 10, 13: schema, toàn vẹn, trùng lặp, graph, bản quyền; nâng trạng thái tự động | `quality-gate.ts` |
| `npm run kb:manifest` | Manifest + checksum | `build-manifest.ts` |
| `npm run kb:reports` | Sinh báo cáo 02/08/09/10/license từ dữ liệu | `build-reports.ts` |
| `npm run kb:import [-- --dry-run]` | 14: nạp staging vào DB | `import-db.ts` |
| `npm run kb:check` | verify → gate → manifest → reports | |
| `npm run kb:all` | test → check → import | |

Bước 15–16 (human review, controlled publication) làm trên `/admin/knowledge/<KU>`.

## Bảo vệ máy chủ nguồn (`knowledge/config/pipeline.json`)

- User-Agent tự giới thiệu, tôn trọng `robots.txt` (nhóm `*` và nhóm khớp tên pipeline).
- Chỉ các host trong `allowed_hosts`. Tối thiểu 2,5 giây giữa hai request tới cùng một host; song song tối đa 3 host khác nhau, tuần tự trong cùng host.
- Timeout 20 giây, retry tối đa 3 lần với exponential backoff cho 429/5xx; giới hạn kích thước tài liệu; **ngân sách 60 request mỗi lần chạy**.
- 401/403/451 thì đánh dấu BLOCKED và đi tiếp. Không vượt đăng nhập, CAPTCHA hay paywall; không xoay IP.
- Không gọi API trả phí nào.

## Tính idempotent, checkpoint và resume

- Nguồn đã tải trong `refetch_after_days` (30 ngày) được bỏ qua, trừ khi có `--force`.
- Sau mỗi nguồn, registry được ghi lại (qua file tạm rồi rename) và `knowledge/checkpoints/fetch-sources.json` được cập nhật. Ngắt giữa chừng rồi chạy lại sẽ tiếp tục, không tải lại phần đã xong.
- Mỗi lần tải ghi một dòng vào `catalog/fetch-log.jsonl` (run_id, HTTP status, `content_hash`, số byte, Last-Modified). Đây là audit log và là hàng đợi lỗi: các dòng `FAILED*`/`BLOCKED*` cần xử lý lại.
- **Phát hiện thay đổi:** `content_hash` mới khác hash cũ thì pipeline báo "cần tái xác minh evidence liên quan". `kb:verify` sẽ đánh dấu evidence không còn khớp là NOT_FOUND, và quality gate chặn KU đó.

## Lưu trữ theo giấy phép

- `license.raw_storage_allowed === true` thì snapshot lưu ở `raw-authorized/<SRC>/`.
- Legal notice, REFERENCE_ONLY hoặc UNKNOWN_LICENSE (đã cho phép tải để đọc) thì lưu ở `raw-authorized/_transient/<SRC>/`, chỉ để kiểm tra trích đoạn.
- Giấy phép không cho phép thì không lưu gì.
- `raw-authorized/` không bao giờ được commit.

## Định dạng

Hiện xử lý HTML (`htmlToText`) và text. PDF, JSON, CSV, XML, API chính thức và Git repo nằm trong kế hoạch tiếp theo. Nguyên tắc với PDF scan đọc không chính xác: đánh dấu cần kiểm tra thủ công, không đoán nội dung.

## Trích xuất tri thức

Ở Batch 0, việc tách claim từ tài liệu do AI agent đọc thủ công từng trang đã tải (không tự động hóa bằng LLM). Mỗi claim có trích đoạn nguyên văn ≤ 300 ký tự, và máy kiểm tra trích đoạn đó có trong snapshot. Văn bản giải thích, ví dụ và câu hỏi là do NOVA tự viết. Quality gate có bộ phát hiện chuỗi 10 từ trùng nguyên văn với nguồn để chặn sao chép.
