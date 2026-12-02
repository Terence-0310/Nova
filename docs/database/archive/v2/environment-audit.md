> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Kiểm tra môi trường (Environment Audit) — Phase 01

Ngày kiểm tra: **02.12.2026**. Máy kiểm tra: máy phát triển của nhóm (Windows). Mọi số liệu bên dưới được lấy bằng lệnh thật. Chỗ nào không lấy được thì ghi rõ.

## 1. Kết quả kiểm tra công cụ

| Thành phần | Kết quả thực tế | Đánh giá |
|---|---|---|
| Hệ điều hành | Windows 11 Pro, build 26300 | OK |
| CPU / RAM | Intel i7-12700H (20 luồng), RAM 15,6 GB (lúc kiểm tra còn trống khoảng 3,4 GB) | Đủ. PostgreSQL dev dùng dưới 300 MB |
| Ổ đĩa trống | C: 261,8 GB · D: 837,9 GB | Đủ. Image + volume dưới 2 GB |
| Git | 2.55.0.windows.5 | OK. **Thư mục dự án chưa là git repository** (xem mục 4) |
| Docker Engine | 29.8.2 (Docker Desktop, backend WSL2 Ubuntu-26.04) | OK. Lúc đầu **chưa chạy**, đã khởi động Docker Desktop ở quyền user |
| Docker Compose | v5.6.0 | OK |
| PostgreSQL client (máy host) | psql 18.6 (cài kèm PostgreSQL 18 cho Windows) | OK. Cùng major version với server 18.7 |
| pg_dump / pg_restore | Dùng bản **trong container** (18.7) để khớp version với server | OK |
| Java JDK | Temurin 21.0.12.1 LTS | OK cho Phase 02 (Spring Boot) |
| Maven | 3.10.0 | OK cho Phase 02 |
| DBeaver | Có thư mục `C:\Program Files\DBeaver` | Có thể dùng để xem schema/ERD |
| Python | 3.14 (máy host) | Chỉ dùng để sinh tài liệu/báo cáo test |

## 2. Cổng và dịch vụ PostgreSQL có sẵn

| Phát hiện | Xử lý |
|---|---|
| Windows service `postgresql-x64-18` **đang chạy** và chiếm cổng **5432** (PID 8160) | **Không động vào** service này. Container Nova dùng cổng host **55432**, chỉ bind `127.0.0.1` |
| Docker service `com.docker.service` ở trạng thái Stopped/Manual | Mở Docker Desktop bằng quyền user. Không đổi cấu hình hệ thống |
| Chưa có container hay volume PostgreSQL nào của Nova | Đã tạo mới container `nova-postgres` và volume `nova_pgdata` |

## 3. Lựa chọn phiên bản (đã đối chiếu nguồn chính thức)

| Thành phần | Phiên bản chọn | Lý do |
|---|---|---|
| PostgreSQL | **18.7** (image `postgres:18.7-trixie`) | Bản minor mới nhất của nhánh 18, phát hành 12.11.2026 và được hỗ trợ tới 2030. PostgreSQL 19 mới ra ngày 19.11.2026: chưa chọn vì quá mới, hệ sinh thái (driver, Flyway, tài liệu) cần thời gian ổn định. PostgreSQL 14 đã EOL. |
| Flyway | **13.12.2 OSS** (image `flyway/flyway:13.12.2-alpine`) | Phát hành 12.11.2026, đủ "chín" (trên 2 tuần). Đã chạy thật với PostgreSQL 18.7, migrate và validate đều thành công. Bản 13.13.0 (19.11.2026) có sẵn nhưng chưa cần nâng. |
| pgTAP | **1.3.4** (gói `postgresql-18-pgtap=1.3.4-2.pgdg13+1`) | Framework unit test chuẩn cho PostgreSQL. Phiên bản được pin trong Dockerfile. |
| pg_prove | **3.37** | Bộ chạy test TAP đi kèm pgTAP |
| Locale | `builtin C.UTF-8` (provider builtin của PG17+) | Ổn định khi nâng cấp OS/ICU, không phải REINDEX vì đổi collation; `lower()` hoạt động đúng với tiếng Việt |
| Timezone server | `UTC` | Lưu `timestamptz` nhất quán. Tầng ứng dụng hiển thị theo `Asia/Ho_Chi_Minh` |

Không dùng tag `latest` ở bất kỳ đâu. Image dev/test `nova-postgres:18.7-pgtap1.3.4` được build từ [database/docker/Dockerfile](../../database/docker/Dockerfile). Image này chỉ thêm pgTAP/pg_prove. Production nên dùng image PostgreSQL gốc.

Nguồn đối chiếu:
- Ghi chú phát hành PostgreSQL 18.7: https://www.postgresql.org/docs/release/18.7.0/
- Thông báo cập nhật 12.11.2026 (18.7, 14.25 EOL, 19 RC2): https://www.postgresql.org/about/news/postgresql-1871712161615201425-19-rc-2-3442/
- Danh sách tag Docker Hub (`library/postgres`, `flyway/flyway`): tra cứu trực tiếp qua Docker Hub API ngày 02.12.2026.

## 4. Những việc chưa làm hoặc cần người dùng quyết định

| Hạng mục | Trạng thái | Lý do / hướng dẫn |
|---|---|---|
| `git init` | **Chưa làm** | Yêu cầu Phase 01 không cho tự commit/push. Nếu nhóm muốn quản lý bằng Git: `cd Nova; git init; git add .; git status`. Kiểm tra `.env` **không** nằm trong danh sách trước khi commit. |
| Cài đặt phần mềm toàn hệ thống | Không cần | Mọi công cụ DB chạy trong container |
| Quyền Administrator | Không cần | |
| Thay đổi service PostgreSQL Windows | Không làm | Tránh ảnh hưởng dự án khác trên máy |

## 5. Tài liệu đầu vào đã đọc

| Tài liệu | Nội dung liên quan |
|---|---|
| `Nova_Product.docx` (Product & Business Blueprint v2.0, 01.12.2026) | Nguồn nghiệp vụ chính: phạm vi MVP, Nova Fit/Picks/Care, mô hình dữ liệu sơ bộ, kiểm thử bắt buộc, unit economics |
| `Thuyết trình LTDD.pdf` | Bài thuyết trình môn học về plugin camera/quét mã vạch Flutter. **Không phải** tài liệu Nova. Chỉ dùng làm cơ sở thêm cột `barcode` (tùy chọn) cho SKU. |

Workspace không có README, mã nguồn hay cấu hình nào trước Phase 01.
