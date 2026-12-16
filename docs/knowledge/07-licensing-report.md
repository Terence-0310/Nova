# 07 — Licensing Report (tóm tắt)

Chi tiết từng nguồn (sinh tự động từ dữ liệu): [`source-license-report.md`](source-license-report.md). Chính sách: [`licensing-policy.md`](licensing-policy.md).

## Các giấy phép đã xác minh bằng cách đọc legal notice thật (2026-12-16)

| Bộ tài liệu | Giấy phép | Căn cứ đã tải | Phân loại NOVA | Nghĩa vụ |
|---|---|---|---|---|
| PostgreSQL Documentation (bản 18) | PostgreSQL License | `SRC-POSTGRESQL-LEGALNOTICE`: "Permission to use, copy, modify, and distribute this software and its documentation for any purpose, without fee…" | COMMERCIAL_REUSE_ALLOWED | Giữ copyright notice và hai đoạn miễn trừ trong mọi bản sao → NOVA luôn ghi nguồn |
| SQLite Documentation | Public Domain | `SRC-SQLITE-COPYRIGHT`: "All of the code and documentation in SQLite has been dedicated to the public domain by the authors." | COMMERCIAL_REUSE_ALLOWED | Không bắt buộc ghi công; NOVA vẫn trích dẫn để truy vết |
| CS2023 (website, báo cáo) | **Chưa xác định** | Chưa tìm thấy điều khoản trên các trang đã đọc | UNKNOWN_LICENSE | Chỉ dùng dữ kiện (tên và mã 17 Knowledge Area) để đối chiếu taxonomy; không lưu toàn văn, không tải tiếp |

## Ghi chú

- Ban đầu, `/docs/current/` của PostgreSQL trỏ tới **bản 19** (phát hành 19/11/2026). Toàn bộ nguồn được ghim về `/docs/18/` để khớp môi trường kiểm thử PostgreSQL 18.6. Legal notice của bản 18 được tải và kiểm tra riêng.
- Chưa đăng ký sách thương mại nào: chưa xác minh được metadata (ISBN, edition) từ trang nhà xuất bản, và quy tắc là không điền metadata khi chưa xác minh.
- Không có nguồn NON_COMMERCIAL hay SHARE_ALIKE nào trong batch này, nên chưa phát sinh nhu cầu cách ly.
