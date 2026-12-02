# Security Model — Nova v3.0 Marketplace (tầng database)

> Phạm vi: những gì PostgreSQL bảo đảm. Xác thực người dùng, phiên đăng nhập, phân quyền API (Spring Security) thuộc Phase 02 và **chưa được kiểm thử** vì backend chưa tồn tại. Cô lập giữa các shop: `store-isolation.md`.

## 1. Role database

| Role | Đăng nhập | Dùng cho | Quyền |
|---|---|---|---|
| `postgres` | có (chỉ trong container) | Quản trị cluster, bootstrap | superuser — **không dùng cho ứng dụng** |
| `nova_owner` | **không** (NOLOGIN) | Sở hữu mọi đối tượng trong `nova` | DDL |
| `nova_migrator` | có | Flyway; `SET ROLE nova_owner` qua callback | thành viên `nova_owner` |
| `nova_app` | có | Backend (Phase 02) | DML tối thiểu theo bảng/cột; không DDL, không superuser, không BYPASSRLS (TC-SEC-001…004) |
| `nova_readonly` | có | Báo cáo/BI | SELECT có giới hạn cột; không thấy dữ liệu tài chính/riêng tư của nhà bán |

Mật khẩu role nằm trong `.env` (không commit; `.env.example` chỉ có placeholder). PUBLIC không có quyền trên database Nova (TC-SEC-003). PostgreSQL chỉ lắng nghe `127.0.0.1:55432`.

## 2. Nguyên tắc cấp quyền cho `nova_app`

| Loại dữ liệu | Quyền app | Ai thay đổi |
|---|---|---|
| Tồn kho (`inventories`) | SELECT | Trigger SECURITY DEFINER từ `inventory_movements` / `inventory_reservations` (TC-SEC-005) |
| Sổ công nợ (`seller_ledger_entries`) | SELECT | Trigger + hàm `post_*` (TC-SEC-006) |
| Hoa hồng (`commission_records`) | SELECT | Trigger lúc tạo đơn con (TC-SEC-007) |
| Tiền đơn con, trạng thái đơn cha | INSERT (đơn con) / không UPDATE tiền; không UPDATE `orders.status` | Trigger dẫn xuất (TC-SEC-008, 009) |
| Bộ đếm hoàn tiền/chi trả | không UPDATE | Trigger (TC-SEC-010, 011) |
| Đơn con | không DELETE | — (TC-SEC-012) |
| Voucher legacy (`order_discounts`) | không INSERT | Đóng với checkout marketplace (TC-SEC-013) |
| Checkout đầy đủ nhiều shop | đủ quyền | TC-SEC-014 chạy toàn bộ checkout bằng `nova_app` |

UPDATE được cấp **theo cột** (ví dụ `orders`: chỉ `version`, `updated_at`; trạng thái đơn con, giá listing… theo cột cần thiết). Danh sách đầy đủ: V017 + V030.

## 3. `nova_readonly` (báo cáo)

Đọc được: catalog, offer công khai, đơn (không địa chỉ chi tiết), thống kê. **Không** đọc được: `seller_ledger_entries`, `settlements`, `payouts` (TC-SEC-015, 016), `seller_verifications` (TC-SEC-017), `listing_variants.cost_price_vnd` (TC-SEC-018), `sellers.tax_code / contact_*` (TC-SEC-019), `store_members`, hash mật khẩu/token. Đọc được giá/seller SKU công khai (TC-SEC-020).

## 4. Dữ liệu nhạy cảm

| Dữ liệu | Cách xử lý |
|---|---|
| Mật khẩu, refresh token, mã một lần | Chỉ hash (bcrypt/argon2id; SHA-256 32 byte), CHECK định dạng (TC-IAM-003, 004) |
| Thẻ, CVV, OTP, tài khoản ngân hàng | **Không có cột nào**; payload webhook đi qua CHECK từ chối khóa nhạy cảm |
| Giấy tờ xác minh nhà bán | Chỉ tham chiếu `vault://…` (CHECK), không file/số giấy tờ (TC-ONB-005) |
| Nhật ký kiểm toán | CHECK từ chối bí mật, append-only (TC-AUD-001, 002) |
| Chi trả nhà bán | Mô phỏng, `external_ref` `SIM-…`; không lưu thông tin tài khoản nhận |

## 5. Actor và SECURITY DEFINER

- Backend đặt `SET LOCAL nova.actor_user_id` trong mỗi transaction do người dùng khởi tạo; trigger dùng `nova.current_actor_id()` cho lịch sử, kiểm tra quyền shop (`assert_store_access`) và quyền nền tảng (`assert_platform_actor`).
- **Không có actor = tác vụ hệ thống** (webhook, job). Backend phải bảo đảm request của người dùng luôn có actor — đây là ranh giới tin cậy của `nova_app` (rủi ro còn lại, xem completion report).
- 30 hàm SECURITY DEFINER đều đặt `search_path = nova, pg_temp` để chống chiếm quyền qua search_path; owner là `nova_owner` (NOLOGIN).

## 6. Row Level Security

Đã đánh giá, **chưa bật** (ADR-006, `store-isolation.md` §4). Ghi chéo shop bị chặn bởi FK kép + trigger; đọc chéo shop do backend lọc.

## 7. Kiểm chứng

TC-SEC-001…020 (20/20 PASS), TC-ISO-001…011, TC-ONB-001…005, TC-BAK-006 (quyền còn nguyên sau khôi phục). Quét secret trong mã nguồn: xem completion report §18.
