"""Business Rules Catalog — single source of truth.

Used by generate_docs.py (writes docs/database/business-rules.md) and by
generate_test_report.py (maps each test case to its rule). Test references use
exact ids or ranges written as "TC-ORD-001..006".
Enforcement layer codes:
  DB-CHECK, DB-UNIQUE, DB-FK, DB-TRIGGER (row lock + counter/guard), DB-DEFERRED (commit-time trigger),
  DB-GRANT (privileges), BACKEND (Spring service, Phase 02), PROCESS (operations/people).
"""

RULES = [
    # id, domain, description, enforcement, entities, tests
    ("BR-IAM-001", "Identity", "Email đăng nhập là duy nhất và lưu chữ thường.", "DB-UNIQUE, DB-CHECK; BACKEND chuẩn hóa trước khi lưu", "users", "TC-IAM-001..002"),
    ("BR-IAM-002", "Identity", "Không lưu mật khẩu, refresh token, mã xác minh ở dạng dùng được: chỉ lưu hash (bcrypt/argon2id cho mật khẩu, SHA-256 cho token).", "DB-CHECK (định dạng hash, độ dài 32 byte), DB-UNIQUE; BACKEND băm", "users, refresh_tokens, account_tokens", "TC-IAM-003..005, TC-IAM-009"),
    ("BR-IAM-003", "Identity", "Mỗi khách có tối đa một địa chỉ mặc định đang dùng.", "DB-UNIQUE (partial index)", "addresses", "TC-IAM-006"),
    ("BR-IAM-004", "Identity", "Xóa tài khoản là xóa mềm + ẩn danh dữ liệu cá nhân; trạng thái DELETED đi kèm deleted_at.", "DB-CHECK; BACKEND ẩn danh", "users", "TC-IAM-007"),
    ("BR-IAM-005", "Identity", "API không lộ khóa nội bộ: người dùng dùng public_id UUIDv7, đơn hàng dùng order_code.", "DB-UNIQUE + DEFAULT; BACKEND", "users, orders", "TC-IAM-008"),
    ("BR-IAM-006", "Identity", "Guest không có bản ghi; đặt hàng bắt buộc đăng nhập (orders.user_id NOT NULL). Vai trò nghiệp vụ (CUSTOMER/STAFF/ADMIN) tách khỏi vai trò database.", "DB (NOT NULL, FK); BACKEND (Spring Security)", "users, roles, orders", "TC-SEC-001"),
    ("BR-CAT-001", "Catalog", "SKU (biến thể) là đơn vị bán, giá, tồn; mã SKU duy nhất, viết hoa.", "DB-UNIQUE, DB-CHECK", "product_variants", "TC-CAT-001..002"),
    ("BR-CAT-002", "Catalog", "Cây danh mục không được có vòng lặp.", "DB-TRIGGER", "categories", "TC-CAT-006"),
    ("BR-CAT-003", "Catalog", "Giá bán > 0, giá gạch > giá bán, giá vốn ≥ 0; tiền là số nguyên VND.", "DB-CHECK, kiểu bigint", "product_variants", "TC-CAT-003..004"),
    ("BR-CAT-004", "Catalog", "JSONB chỉ cho thông số linh hoạt và phải là object; dữ liệu cần lọc/JOIN để ở cột riêng.", "DB-CHECK; thiết kế", "products, product_variants, device_models", "TC-CAT-005"),
    ("BR-CAT-005", "Catalog", "Ảnh gắn với biến thể phải thuộc cùng sản phẩm.", "DB-FK (khóa ngoại kép)", "product_images", "TC-CAT-007"),
    ("BR-CAT-006", "Catalog", "Sản phẩm ACTIVE phải có published_at.", "DB-CHECK", "products", "TC-CAT-008"),
    ("BR-FIT-001", "Nova Fit", "Chỉ lưu 3 kết luận VERIFIED_COMPATIBLE / CONDITIONAL_COMPATIBLE / NOT_COMPATIBLE. Không có dòng = UNKNOWN. Không bao giờ suy ra tương thích từ việc trùng chuẩn cổng.", "DB-CHECK; BACKEND trả UNKNOWN khi thiếu dữ liệu", "variant_compatibilities", "TC-FIT-004..006"),
    ("BR-FIT-002", "Nova Fit", "Kết luận có điều kiện hoặc không tương thích phải ghi rõ điều kiện/lý do.", "DB-CHECK", "variant_compatibilities", "TC-FIT-001"),
    ("BR-FIT-003", "Nova Fit", "Mỗi kết luận có nguồn (URL hoặc ghi chú), người xác minh và thời điểm xác minh.", "DB-CHECK, NOT NULL, FK", "variant_compatibilities", "TC-FIT-002"),
    ("BR-FIT-004", "Nova Fit", "Mỗi cặp (SKU, thiết bị) chỉ có một kết luận.", "DB-UNIQUE", "variant_compatibilities", "TC-FIT-003"),
    ("BR-FIT-005", "Nova Fit", "Dữ liệu minh họa đánh dấu source_type = ILLUSTRATIVE và không được hiển thị như đã xác minh ở production.", "DB-CHECK (giá trị); BACKEND/PROCESS lọc", "variant_compatibilities", "TC-DAT-002"),
    ("BR-INV-001", "Inventory", "Tồn thực tế (on_hand) không âm và luôn bằng tổng sổ kho (ledger).", "DB-CHECK; DB-TRIGGER SECURITY DEFINER là nơi duy nhất cập nhật on_hand", "inventory_balances, inventory_movements", "TC-INV-001..002, TC-INV-004, TC-INV-008, TC-DAT-001..002"),
    ("BR-INV-002", "Inventory", "Số giữ hàng không vượt tồn thực tế (không oversell), kể cả khi nhiều khách đặt cùng lúc; reserved = tổng giữ hàng ACTIVE.", "DB-CHECK (reserved ≤ on_hand) + row lock của UPDATE nguyên tử", "inventory_balances, inventory_reservations", "TC-INV-010..011, TC-CON-001..003"),
    ("BR-INV-003", "Inventory", "Bàn giao vận chuyển trừ kho đúng một lần cho mỗi dòng đơn (tiêu thụ giữ hàng).", "DB-TRIGGER", "orders, inventory_reservations, inventory_movements", "TC-ORD-024"),
    ("BR-INV-004", "Inventory", "Giữ hàng chỉ chuyển một lần ACTIVE → RELEASED hoặc CONSUMED; hủy đơn giải phóng đúng số đã giữ, không giải phóng hai lần.", "DB-TRIGGER, DB-UNIQUE", "inventory_reservations", "TC-INV-012..015, TC-ORD-016, TC-CON-014..015"),
    ("BR-INV-005", "Inventory", "Sổ kho chỉ thêm, không sửa/xóa; hàng chỉ xuất bán qua giữ hàng đã tiêu thụ; điều chỉnh tay bắt buộc có lý do.", "DB-TRIGGER, DB-CHECK, DB-GRANT", "inventory_movements", "TC-INV-005..007, TC-INV-009, TC-SEC-005, TC-SEC-014"),
    ("BR-INV-006", "Inventory", "Phiếu nhập đã ghi sổ (POSTED) thì đóng băng, không sửa dòng.", "DB-TRIGGER", "purchase_receipts, purchase_receipt_items", "TC-INV-003"),
    ("BR-INV-007", "Inventory", "Hàng trả lỗi/hư hỏng không nhập lại kho bán; nhập lại phải khớp dòng trả đã nhận.", "DB-CHECK, DB-TRIGGER", "return_request_items, inventory_movements", "TC-CARE-008"),
    ("BR-INV-008", "Inventory", "Hàng hoàn về do giao thất bại chỉ nhập lại từ vận đơn RETURNED và không vượt số đã giao.", "DB-TRIGGER, DB-UNIQUE", "inventory_movements, shipments", "TC-SHP-006"),
    ("BR-CRT-001", "Cart", "Mỗi khách một giỏ; mỗi SKU một dòng; số lượng 1–99.", "DB-UNIQUE, DB-CHECK", "carts, cart_items", "TC-CRT-001..003"),
    ("BR-CRT-002", "Cart", "Giỏ không giữ hàng và không lưu giá; giá và tồn được đọc lại khi checkout, không tin tổng tiền từ app.", "Thiết kế (không có cột giá); BACKEND", "cart_items, orders", "TC-ORD-001, TC-PAY-001"),
    ("BR-ORD-001", "Orders", "Đơn hàng lịch sử không đổi theo giá/tên sản phẩm hiện tại: dòng đơn và tiền trên đơn là snapshot bất biến.", "DB-TRIGGER, DB-GRANT", "orders, order_items", "TC-ORD-007, TC-ORD-009, TC-ORD-011, TC-SEC-007"),
    ("BR-ORD-002", "Orders", "Dòng đơn chỉ được tạo lúc checkout và không bao giờ bị xóa.", "DB-TRIGGER", "order_items", "TC-ORD-008"),
    ("BR-ORD-003", "Orders", "Đơn mới luôn bắt đầu ở PENDING_CONFIRMATION / UNPAID.", "DB-TRIGGER", "orders", "TC-ORD-018"),
    ("BR-ORD-004", "Orders", "Chỉ cho phép các chuyển trạng thái trong ma trận order_status_transitions; CANCELLED, COMPLETED là trạng thái cuối; không ghi đè khi hai nhân viên cập nhật cùng lúc.", "DB-TRIGGER + bảng ma trận; optimistic lock (version)", "orders, order_status_transitions", "TC-ORD-012, TC-ORD-021, TC-CON-017..019"),
    ("BR-ORD-005", "Orders", "Tổng tiền đơn = Σ dòng đơn; giảm giá đơn = Σ giảm giá dòng = Σ voucher; tổng thanh toán = tạm tính − giảm giá + phí giao − giảm phí giao.", "DB-CHECK (trong dòng), DB-DEFERRED (lúc COMMIT)", "orders, order_items, order_discounts", "TC-ORD-001..006, TC-DAT-001..002"),
    ("BR-ORD-006", "Orders", "Mọi thay đổi trạng thái được ghi lịch sử (kèm người thực hiện) và lịch sử không sửa được.", "DB-TRIGGER SECURITY DEFINER, DB-GRANT", "order_status_history", "TC-ORD-018..020, TC-SEC-009"),
    ("BR-ORD-007", "Orders", "Địa chỉ giao trên đơn là snapshot độc lập với sổ địa chỉ; chỉ được sửa trước khi đóng gói.", "Thiết kế (cột snapshot), DB-TRIGGER", "orders, addresses", "TC-ORD-010, TC-ORD-025"),
    ("BR-ORD-008", "Orders", "SHIPPING cần vận đơn đã lấy hàng; DELIVERED cần vận đơn đã giao.", "DB-TRIGGER", "orders, shipments", "TC-ORD-023, TC-ORD-026"),
    ("BR-ORD-009", "Orders", "Đơn chỉ COMPLETED khi đã thu tiền (hoặc không phải trả).", "DB-TRIGGER", "orders, payments", "TC-ORD-028"),
    ("BR-ORD-010", "Orders", "Hủy đơn bắt buộc có lý do; đơn đang giao chỉ hủy được sau khi giao thất bại/hoàn về.", "DB-CHECK, DB-TRIGGER", "orders, shipments", "TC-ORD-013, TC-ORD-027"),
    ("BR-ORD-011", "Orders", "Checkout idempotent: cùng (khách, idempotency key) chỉ tạo một đơn, kể cả khi gửi đồng thời.", "DB-UNIQUE + INSERT ... ON CONFLICT; BACKEND trả lại đơn cũ", "orders", "TC-ORD-014..015, TC-CON-004..006"),
    ("BR-ORD-012", "Orders", "Không xóa cứng đơn hàng (nghĩa vụ lưu trữ kế toán/thuế).", "DB-TRIGGER, DB-GRANT", "orders", "TC-ORD-022, TC-SEC-008"),
    ("BR-PRM-001", "Promotion", "Voucher chỉ áp dụng khi ACTIVE, trong thời hạn, đúng đối tượng (hàng/phí giao) và đạt giá trị đơn tối thiểu.", "DB-TRIGGER", "vouchers, order_discounts", "TC-PRM-003..005"),
    ("BR-PRM-002", "Promotion", "Không vượt tổng lượt dùng và lượt dùng mỗi khách, kể cả khi nhiều checkout chạy đồng thời.", "DB-CHECK trên bộ đếm used_count + row lock; DB-TRIGGER đếm theo khách; DB-GRANT", "vouchers, order_discounts", "TC-PRM-006..007, TC-CON-011..013, TC-SEC-010"),
    ("BR-PRM-003", "Promotion", "Giảm giá không vượt mức cho phép: không quá giá trị cố định, % làm tròn xuống và có trần, không quá số tiền gốc; voucher % bắt buộc có trần.", "DB-CHECK, DB-TRIGGER, hàm voucher_max_discount", "vouchers, order_discounts", "TC-PRM-001..002, TC-PRM-008"),
    ("BR-PRM-004", "Promotion", "Hủy đơn trả lại lượt dùng voucher đúng một lần; bản ghi giảm giá không sửa được.", "DB-TRIGGER", "order_discounts, vouchers", "TC-ORD-017, TC-CON-016"),
    ("BR-PAY-001", "Payment", "Một mã giao dịch bên ngoài chỉ được ghi nhận một lần cho mỗi phương thức.", "DB-UNIQUE", "payments, refunds", "TC-PAY-005"),
    ("BR-PAY-002", "Payment", "Một đơn có nhiều lần thử thanh toán nhưng tối đa một lần đang mở và một lần thành công.", "DB-UNIQUE (partial index)", "payments", "TC-PAY-002, TC-PAY-004, TC-CON-010"),
    ("BR-PAY-003", "Payment", "Tổng hoàn tiền không vượt số đã thanh toán thành công, kể cả khi đồng thời; hoàn thất bại trả lại hạn mức.", "DB-CHECK trên bộ đếm refunded_amount + row lock; DB-TRIGGER", "payments, refunds", "TC-PAY-009..014, TC-CON-020..021"),
    ("BR-PAY-004", "Payment", "Webhook gửi lại nhiều lần chỉ được xử lý một lần.", "DB-UNIQUE (inbox) + ON CONFLICT DO NOTHING", "payment_events", "TC-PAY-007, TC-CON-007..009"),
    ("BR-PAY-005", "Payment", "Số tiền thanh toán = tổng đơn; phương thức khớp với đơn; trạng thái theo ma trận, SUCCEEDED là trạng thái cuối.", "DB-TRIGGER, DB-FK kép", "payments", "TC-PAY-001, TC-PAY-006, TC-PAY-015"),
    ("BR-PAY-006", "Payment", "orders.payment_status là dữ liệu dẫn xuất, chỉ database tính lại từ payments/refunds.", "DB-TRIGGER SECURITY DEFINER, DB-GRANT", "orders, payments, refunds", "TC-PAY-003, TC-PAY-010, TC-PAY-013, TC-SEC-006"),
    ("BR-PAY-007", "Payment", "Không lưu số thẻ, CVV, OTP hay dữ liệu thanh toán nhạy cảm.", "Thiết kế (không có cột), DB-CHECK trên payload", "payment_events", "TC-PAY-008"),
    ("BR-SHP-001", "Shipping", "Chỉ tạo vận đơn cho đơn đã xác nhận; MVP tối đa một vận đơn đang hoạt động cho mỗi đơn.", "DB-TRIGGER, DB-UNIQUE (partial)", "shipments", "TC-SHP-001..002"),
    ("BR-SHP-002", "Shipping", "Trạng thái vận đơn theo ma trận và mọi thay đổi được ghi vào lịch sử vận chuyển.", "DB-TRIGGER", "shipments, shipment_events", "TC-SHP-003, TC-SHP-005"),
    ("BR-SHP-003", "Shipping", "Đơn vị vận chuyển bên ngoài phải có mã vận đơn khi lấy hàng.", "DB-TRIGGER", "shipments", "TC-SHP-004"),
    ("BR-PCK-001", "Nova Picks", "Giá combo luôn tính từ giá SKU hiện tại, không lưu giá combo.", "Thiết kế (view v_bundle_pricing)", "bundles, bundle_items", "TC-PCK-001"),
    ("BR-PCK-002", "Nova Picks", "Số lượng mỗi món trong combo từ 1 đến 10; combo do nhân viên cấu hình thủ công.", "DB-CHECK", "bundle_items", "TC-PCK-002"),
    ("BR-CARE-001", "Nova Care", "Chỉ yêu cầu đổi trả sau khi đơn đã giao.", "DB-TRIGGER; BACKEND áp thời hạn đổi trả", "return_requests", "TC-CARE-001"),
    ("BR-CARE-002", "Nova Care", "Tổng số lượng trả của một dòng đơn không vượt số đã mua, kể cả khi đồng thời; yêu cầu bị từ chối/hủy trả lại số lượng.", "DB-CHECK trên bộ đếm return_claimed_quantity + row lock; DB-TRIGGER", "order_items, return_request_items", "TC-CARE-005..007, TC-CON-022..023"),
    ("BR-CARE-003", "Nova Care", "Yêu cầu bảo hành chỉ trong thời hạn bảo hành và không vượt số lượng được bảo hành.", "DB-TRIGGER", "warranty_claims, warranty_records", "TC-CARE-012..013"),
    ("BR-CARE-004", "Nova Care", "Bảo hành theo chính sách tại thời điểm mua (snapshot trên dòng đơn), tự tạo khi giao hàng.", "DB-TRIGGER, snapshot", "order_items, warranty_records", "TC-CARE-003..004"),
    ("BR-CARE-005", "Nova Care", "Khách chỉ mở ticket/đổi trả/bảo hành trên đơn của chính mình.", "DB-TRIGGER; BACKEND kiểm tra quyền sở hữu", "support_tickets, return_requests, warranty_claims", "TC-CARE-002"),
    ("BR-CARE-006", "Nova Care", "Ticket, đổi trả, bảo hành có ma trận trạng thái và lịch sử xử lý trong luồng ticket; đo thời gian phản hồi đầu tiên.", "DB-TRIGGER", "support_tickets, support_ticket_messages, return_requests, warranty_claims", "TC-CARE-009..011, TC-CARE-014"),
    ("BR-REV-001", "Reviews", "Chỉ người mua của dòng đơn đã giao mới được đánh giá (verified purchase).", "DB-TRIGGER, DB-FK kép", "product_reviews", "TC-REV-002..003"),
    ("BR-REV-002", "Reviews", "Mỗi dòng đơn một đánh giá, điểm 1–5; dữ liệu mẫu có is_sample = true.", "DB-UNIQUE, DB-CHECK", "product_reviews", "TC-REV-001, TC-REV-004"),
    ("BR-SYS-001", "System", "Sổ kho, lịch sử trạng thái, lịch sử vận chuyển, luồng ticket và nhật ký kiểm toán chỉ được thêm, không sửa/xóa.", "DB-TRIGGER, DB-GRANT", "inventory_movements, order_status_history, shipment_events, support_ticket_messages, audit_logs", "TC-INV-006..007, TC-ORD-020, TC-AUD-002, TC-SEC-011"),
    ("BR-SYS-002", "System", "Nhật ký kiểm toán không chứa mật khẩu, token, OTP, số thẻ.", "DB-CHECK; BACKEND che dữ liệu", "audit_logs", "TC-AUD-001"),
    ("BR-SYS-003", "System", "Least privilege: ứng dụng không dùng superuser, không có DDL, chỉ có quyền DML cần thiết theo bảng/cột; báo cáo chỉ đọc và không thấy dữ liệu bí mật.", "DB-GRANT, thuộc tính role", "tất cả", "TC-SEC-001..017"),
    ("BR-SYS-004", "System", "Tiền là số nguyên VND (bigint); thời điểm giao dịch là timestamptz.", "Kiểu dữ liệu; kiểm thử schema", "tất cả", "TC-SCH-003..005"),
    ("BR-SYS-005", "System", "Schema chỉ thay đổi qua Flyway; migration đã áp dụng không được sửa; migration lỗi không để lại dấu vết.", "Flyway validate/checksum, DDL trong transaction", "flyway_schema_history", "TC-MIG-001..007"),
    ("BR-SYS-006", "System", "Chuẩn đặt tên, khóa chính, chỉ mục khóa ngoại, tài liệu hóa và quyền sở hữu thống nhất.", "Kiểm thử schema", "tất cả", "TC-SCH-001..002, TC-SCH-006..012"),
    ("BR-SYS-007", "System", "Dữ liệu nhất quán, không có bản ghi mồ côi (FK) và không có liên kết mềm trỏ sai.", "DB-FK; truy vấn kiểm tra consistency_checks.sql", "tất cả", "TC-DAT-001..003"),
    ("BR-SYS-008", "System", "Bản sao lưu chỉ được coi là hợp lệ khi đã khôi phục thử thành công vào database riêng và kiểm tra.", "PROCESS + scripts backup/restore", "toàn bộ database", "TC-BAK-001..006"),
]


def expand(ref):
    """'TC-ORD-001..006, TC-ORD-009' -> ['TC-ORD-001', ..., 'TC-ORD-006', 'TC-ORD-009']"""
    out = []
    for part in [p.strip() for p in ref.split(",") if p.strip()]:
        if ".." in part:
            start, end = part.split("..")
            prefix, num = start.rsplit("-", 1)
            for n in range(int(num), int(end) + 1):
                out.append(f"{prefix}-{n:03d}")
        else:
            out.append(part)
    return out


def test_to_rules():
    mapping = {}
    for rule in RULES:
        for tc in expand(rule[5]):
            mapping.setdefault(tc, []).append(rule[0])
    return mapping
