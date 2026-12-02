> **SUPERSEDED / ARCHIVED (02.12.2026).** Tài liệu này mô tả Nova **v2.0 single vendor** (Phase 01, Flyway V001–V018, commit `a4783ce`). Nó được giữ nguyên để tra cứu lịch sử và **không còn mô tả hệ thống hiện tại**. Bản hiện hành (v3.0 multi-vendor marketplace) nằm ở `docs/database/` (xem `docs/database/archive/README.md`).

# Mô hình bảo mật database

## 1. Vai trò database (khác vai trò nghiệp vụ)

| Role | Đăng nhập | Dùng bởi | Quyền |
|---|---|---|---|
| `postgres` (superuser) | Có, **chỉ qua socket trong container** hoặc 127.0.0.1 | Setup, test runner, backup/restore | Toàn quyền. **Ứng dụng không bao giờ dùng.** |
| `nova_owner` | **Không** (NOLOGIN) | Sở hữu schema `nova` và mọi đối tượng | DDL. Chỉ được "mượn" qua `SET ROLE`. |
| `nova_migrator` | Có | Flyway | `NOINHERIT`, được `SET ROLE nova_owner` (callback `afterConnect.sql`). Bản thân không có quyền nào. |
| `nova_app` | Có | Spring Boot runtime | `USAGE` schema; `SELECT` các bảng nghiệp vụ; `INSERT/UPDATE/DELETE` theo **danh sách trắng từng bảng/cột** (V017); `EXECUTE` hàm của nova_owner; `USAGE` sequence. Không DDL, không TRUNCATE, không đọc lịch sử Flyway. Giới hạn 50 kết nối, `statement_timeout 15s`, `lock_timeout 5s`, `idle_in_transaction_session_timeout 60s`. |
| `nova_readonly` | Có | Báo cáo/BI | `SELECT` mọi bảng **trừ** `users.password_hash`, `refresh_tokens`, `account_tokens`. Phiên mặc định read-only, `statement_timeout 60s`. |

Vai trò nghiệp vụ CUSTOMER/STAFF/ADMIN nằm trong bảng `roles`/`user_roles` và do backend (Spring Security) kiểm soát. Database **không** tạo login riêng cho từng người dùng cuối.

## 2. Least privilege — các điểm quan trọng (đã kiểm thử)

| Không được phép với `nova_app` | Cơ chế | Test |
|---|---|---|
| Sửa trực tiếp `inventory_balances` | Không cấp UPDATE. Chỉ trigger SECURITY DEFINER sửa | TC-SEC-005 |
| Sửa `orders.payment_status`, các khoản tiền, mốc thời gian | Cấp UPDATE theo cột, không gồm các cột này | TC-SEC-006, 007 |
| Xóa đơn, sửa/xóa sổ kho, lịch sử, audit | Không cấp DELETE/UPDATE + trigger chặn | TC-SEC-008, 011, 014 |
| Tự ghi lịch sử trạng thái giả | Không cấp INSERT. Trigger SECURITY DEFINER ghi | TC-SEC-009 |
| Đặt lại bộ đếm voucher | Không cấp UPDATE `used_count` | TC-SEC-010 |
| DDL | Không có CREATE trên schema | TC-SEC-004 |

Hàm `SECURITY DEFINER` đều đặt `SET search_path = nova, pg_temp` để tránh tấn công chiếm search_path.

## 3. Bí mật và cấu hình

- Không hardcode mật khẩu. `.env` (bị `.gitignore`) sinh ngẫu nhiên cho từng máy. `.env.example` chỉ có giá trị mẫu.
- Mật khẩu role được đọc từ biến môi trường bằng `\getenv` trong `bootstrap-cluster.sql` (forward qua `docker exec -e NAME`), **không** xuất hiện trên dòng lệnh hay trong file.
- Docker port bind **127.0.0.1:55432**, không mở ra mạng. `pg_hba`: host dùng `scram-sha-256`. Socket trong container dùng trust (chỉ ai có quyền Docker trên máy mới truy cập được).
- Backup nằm ở `database/backup/` (git-ignored) và có checksum SHA-256. Bản schema-only có thể chia sẻ vì không chứa dữ liệu.

## 4. Dữ liệu nhạy cảm

| Dữ liệu | Xử lý |
|---|---|
| Mật khẩu | BCrypt/Argon2id hash (CHECK chặn chuỗi không phải hash) |
| Refresh token, mã xác minh/đặt lại | SHA-256 (32 byte). Token phải đủ ngẫu nhiên (≥ 128 bit). OTP 6 số **không** đủ entropy để chỉ băm SHA-256: backend phải dùng HMAC với khóa bí mật hoặc giới hạn số lần thử. |
| Thẻ, CVV, OTP thanh toán | Không có cột. CHECK chặn khóa nhạy cảm trong `payment_events.payload` |
| Audit log | CHECK chặn khóa password/token/otp/cvv/card_number/secret. Backend che giá trị trước khi ghi |
| PII khi xóa tài khoản | Ẩn danh (physical-model.md §7) |

## 5. Môi trường

| | Development | Test | Production (định hướng) |
|---|---|---|---|
| Database | `nova_dev` (Docker, volume `nova_pgdata`) | `nova_test` (tạo lại mỗi lần chạy test) | Managed PostgreSQL 18 hoặc VM riêng |
| Dữ liệu | Demo giả lập | Fixture tối thiểu | Thật |
| Extension test (pgTAP, dblink) | Không | Có (schema `tap`) | **Không** |
| Schema `nova_sim` (giả lập backend) | Có (do seed tạo) | Có | **Không** |
| Kết nối | localhost | localhost | Mạng riêng/VPC, **TLS bắt buộc** (`sslmode=verify-full`) |
| Bí mật | `.env` | `.env` | Secret manager (Vault/AWS Secrets Manager/Azure Key Vault), xoay vòng mật khẩu |
| Superuser | Có cho dev | Có cho test | Chỉ DBA, không trên ứng dụng |

## 6. Row Level Security (RLS) — đánh giá

**Không bật ở Phase 01.** Lý do:
- Spring Boot dùng **một** role kết nối (`nova_app`) qua connection pool. RLS theo người dùng cuối đòi hỏi `SET LOCAL nova.actor_user_id` + policy trên mọi bảng, và mọi truy vấn của backend phải chạy trong transaction có biến này. Rất dễ sai và khó debug với JPA.
- Quyền sở hữu (khách A không xem đơn B) đã được kiểm tra ở backend theo blueprint (403/404).

**Khi nào bật:** khi có nhiều ứng dụng/dịch vụ truy cập trực tiếp database, hoặc khi cần tầng phòng thủ thứ hai cho dữ liệu khách. Hướng triển khai: policy `USING (user_id = current_setting('nova.actor_user_id')::bigint OR <staff>)` cho `orders`, `addresses`, `support_tickets`…, kèm test pgTAP. Hạ tầng `nova.current_actor_id()` đã có sẵn.
