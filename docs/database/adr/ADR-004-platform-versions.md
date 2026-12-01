# ADR-004: PostgreSQL 18.7, Flyway 13.12.2 OSS, pgTAP 1.3.4, Docker

- Trạng thái: **Chấp nhận** (02.12.2026)

## Quyết định và lý do

| Thành phần | Chọn | Không chọn | Lý do |
|---|---|---|---|
| PostgreSQL | 18.7 | 19.0 (ra 19.11.2026); 17.x | 18 là major ổn định mới nhất đã qua 7 bản vá. Có `uuidv7()`, locale `builtin`. 19 quá mới cho đồ án/pilot. 17 thiếu `uuidv7()`. Client psql trên máy là 18.6, nên dump/restore tương thích. |
| Image | `postgres:18.7-trixie` (Debian) | `-alpine`, `latest` | Debian có gói PGDG `postgresql-18-pgtap` pin được version; musl/alpine dễ khác locale. Không dùng `latest`. |
| Flyway | 13.12.2 OSS (Docker) | 13.13.0 (mới 2 tuần) | Đã chạy thật với PG 18.7. Ưu tiên bản đã ổn định. Callback `afterConnect` thay `initSql` (deprecated). |
| Test | pgTAP 1.3.4 + pg_prove 3.37 + dblink | Test bằng JUnit/Testcontainers | Test bất biến ngay ở tầng database, chạy độc lập với backend. dblink tạo phiên thật cho test đồng thời. Phase 02 có thể bổ sung Testcontainers. |
| Hạ tầng | Docker Compose, port 127.0.0.1:55432 | Cài PostgreSQL trên Windows | Tái lập trên mọi máy. Cổng 5432 trên máy đã có PostgreSQL khác dùng. |
| Locale | `builtin C.UTF-8` | ICU `vi-VN` mặc định | Ổn định khi nâng cấp. Sắp xếp tiếng Việt dùng `COLLATE "vi-VN-x-icu"` khi cần. |
