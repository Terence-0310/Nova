# Store Isolation — cô lập dữ liệu giữa các shop (BR-01)

## 1. Mô hình quyền

Có **hai trục quyền độc lập**:

| Trục | Lưu ở | Giá trị | Ý nghĩa |
|---|---|---|---|
| Vai trò nền tảng | `user_roles` → `roles` | `CUSTOMER`, `PLATFORM_STAFF`, `PLATFORM_ADMIN` | Nhân sự Nova: duyệt seller/shop/listing, quản lý hoa hồng, đối soát, chi trả |
| Thành viên shop | `store_members` | `OWNER` / `STAFF` + 5 cờ quyền | Người làm việc cho một shop cụ thể |

Một user có thể là khách hàng và đồng thời là owner/staff của một hay nhiều shop. Quyền shop **không** được suy ra từ vai trò `CUSTOMER`.

Cờ quyền của `store_members` và quyền logic tương ứng trong `nova.store_member_can(user, store, permission)`:

| Quyền logic | Cột | OWNER | STAFF |
|---|---|---|---|
| `VIEW` | (thành viên ACTIVE) | ✓ | ✓ |
| `LISTINGS` | `can_manage_listings` | ✓ | theo cờ |
| `INVENTORY` | `can_manage_inventory` | ✓ | theo cờ |
| `ORDERS` | `can_manage_orders` | ✓ | theo cờ |
| `FINANCE` | `can_view_finance` | ✓ | theo cờ |
| `MEMBERS` | `can_manage_members` | ✓ | theo cờ |

Ràng buộc: một dòng mỗi (shop, user) (`store_members_store_user_uk`), một OWNER mỗi shop (partial unique), OWNER bắt buộc có đủ cờ (CHECK). Thành viên hoặc user không ACTIVE thì mất mọi quyền. User có vai trò nền tảng có mọi quyền shop (hỗ trợ/kiểm duyệt).

## 2. Ba lớp bảo vệ

| Lớp | Cơ chế | Vai trò |
|---|---|---|
| 1. Backend (Phase 02) | Mọi repository của Seller Center lọc `WHERE store_id = :currentStore` và kiểm tra membership trước khi gọi | **Lớp chính** — quyết định ai thấy gì |
| 2. Database — cấu trúc | FK kép `(…, store_id)` tới bảng cha: listing variant ↔ listing ↔ shop, inventory ↔ kho ↔ shop, dòng đơn ↔ đơn con ↔ shop, allocation/refund/ledger/settlement item ↔ cùng shop (40 FK kép) | Dữ liệu **không thể** trỏ chéo shop dù backend có lỗi |
| 3. Database — hành vi | Trigger gọi `nova.assert_store_access(store, permission)`; lỗi `42501` với constraint `store_access_denied`. Thao tác chỉ dành cho nền tảng gọi `nova.assert_platform_actor` (`platform_role_required`) | **Lưới an toàn**: chặn sửa giá/tồn/đơn/thành viên/ticket của shop khác |

Người thực hiện được truyền bằng `SET LOCAL nova.actor_user_id = <user id>` trong transaction (`nova.current_actor_id()`).

> **Giới hạn quan trọng:** khi transaction **không đặt actor**, database coi đó là tác vụ hệ thống (webhook, job đối soát, migration) và không kiểm tra quyền shop. Vì vậy backend **bắt buộc** đặt actor cho mọi request do người dùng khởi tạo (interceptor/AOP ở tầng transaction). Đây là ranh giới tin cậy của role `nova_app`, đã ghi vào `backend-handoff.md` và rủi ro còn lại trong báo cáo hoàn thành.

## 3. Ma trận phân quyền (đã kiểm chứng ở tầng database)

| Hành động | Owner shop A | Staff A (chỉ ORDERS) | Staff A (INVENTORY) | Owner shop B | Khách | Nền tảng | Test |
|---|---|---|---|---|---|---|---|
| Sửa giá listing của A | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | TC-ISO-001, 002 |
| Điều chỉnh tồn của A | ✓ | ✗ | ✓ | ✗ | ✗ | ✓ | TC-ISO-003…005 |
| Xử lý đơn con của A | ✓ | ✓ | ✗ | ✗ | chỉ hủy đơn của mình khi còn chờ | ✓ | TC-FUL-006…008 |
| Xem tài chính của A (`store_finance_summary`) | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | TC-ISO-006…008 |
| Thêm thành viên vào A | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | TC-ISO-009 |
| Ghi bút toán điều chỉnh ledger | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | TC-FIN-027 |
| Duyệt listing của A | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | TC-MOD-002 |
| Duyệt seller / mở shop | ✗ (kể cả tự duyệt) | ✗ | ✗ | ✗ | ✗ | ✓ | TC-ONB-001…003 |
| Viết vào ticket / quyết định đổi trả của A | ✓ | theo cờ ORDERS | ✗ | ✗ | chỉ ticket của mình | ✓ | TC-CARE-004…006 |

**Không kiểm thử ở phase này:** phân quyền ở tầng API (Spring Security), vì backend chưa tồn tại. Không tuyên bố đã kiểm thử API authorization.

## 4. Row Level Security — đã đánh giá, chưa bật

| Tiêu chí | Đánh giá |
|---|---|
| Lợi ích | Lọc tự động theo shop cho mọi SELECT, kể cả khi backend quên `WHERE store_id` |
| Chi phí | Một role `nova_app` dùng chung qua connection pool → cần `SET LOCAL` biến phiên ở mỗi transaction (đã có `nova.actor_user_id`), policy cho ~25 bảng, ảnh hưởng planner trên truy vấn báo cáo, khó debug, dễ sai với job hệ thống |
| Rủi ro hiện tại không có RLS | **Đọc** chéo shop chỉ được ngăn ở backend; **ghi** chéo shop đã bị chặn bởi FK kép + trigger |
| Quyết định | Không bật RLS ở v3.0. Ghi nhận ở ADR-006; xem lại khi có API công khai cho bên thứ ba hoặc khi audit bảo mật yêu cầu |

## 5. Dữ liệu riêng tư theo shop

| Dữ liệu | Ai đọc được |
|---|---|
| `listing_variants.cost_price_vnd` | Shop sở hữu (backend), nền tảng. Role báo cáo `nova_readonly` **không** (TC-SEC-018) |
| `seller_ledger_entries`, `settlements`, `payouts` | Shop có quyền FINANCE, nền tảng. `nova_readonly` **không** (TC-SEC-015, 016) |
| `sellers.tax_code`, `contact_email`, `contact_phone` | Nền tảng. `nova_readonly` **không** (TC-SEC-019) |
| `seller_verifications.document_reference` | Nền tảng. Chỉ lưu tham chiếu kho bảo mật (`vault://…`), **không lưu file/số giấy tờ** (TC-ONB-005, TC-SEC-017) |
