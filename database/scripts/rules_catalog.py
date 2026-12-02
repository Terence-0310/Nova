"""Business Rules Catalog v3 (Nova Curated Multi-Vendor Marketplace) — single source of truth.

Used by generate_docs.py (business-rules.md, requirements-traceability.md) and by
generate_test_report.py (maps each test case to its rule). Test references use exact
ids or ranges written as "TC-FIN-001..006".
Enforcement layer codes:
  DB-CHECK, DB-UNIQUE, DB-EXCLUDE, DB-FK (composite FK = same store/order/product), DB-TRIGGER (guard / row lock +
  counter), DB-DEFERRED (commit-time trigger), DB-FUNC (authorization function), DB-GRANT (privileges),
  BACKEND (Spring service, Phase 02), PROCESS (operations/people).
BR-01..BR-10 are the mandatory marketplace rules of the v3 blueprint (section 28); sub-rules BR-xx.y detail them.
"""

# Business requirements (blueprint v3.0) -> used by the traceability matrix.
REQUIREMENTS = [
    # id, title, rules, backend handoff section (docs/database/backend-handoff.md)
    ("BRQ-01", "Nhà bán đăng ký, được Nova duyệt rồi mới mở shop (curated marketplace)", ["BR-01.5"], "§5 Store membership authorization"),
    ("BRQ-02", "Mỗi shop chỉ quản lý tài nguyên của mình; nhân viên shop có quyền theo cờ", ["BR-01.1", "BR-01.2", "BR-01.3", "BR-01.4"], "§4 Repository scoping, §5"),
    ("BRQ-03", "Catalog chuẩn dùng chung; mỗi shop bán bằng listing/SKU riêng, giá riêng", ["BR-02.1", "BR-02.2", "BR-02.3"], "§3 JPA mapping, §6 composite FK"),
    ("BRQ-04", "Nova kiểm duyệt listing trước khi hiển thị công khai", ["BR-02.4"], "§12 REST resources"),
    ("BRQ-05", "Một giỏ hàng nhiều shop, một lần checkout, tách đơn theo shop", ["BR-03.1", "BR-03.2", "BR-03.3"], "§7 Transaction boundaries"),
    ("BRQ-06", "Không tạo đơn trùng khi khách bấm lại / mạng chập chờn", ["BR-04"], "§9 Checkout idempotency"),
    ("BRQ-07", "Không bán quá tồn kho của từng shop", ["BR-05.1", "BR-05.2", "BR-05.3"], "§8 Inventory locking"),
    ("BRQ-08", "Mỗi shop xử lý, giao, hủy đơn của mình độc lập", ["BR-06"], "§7, §12"),
    ("BRQ-09", "Đơn lịch sử không đổi khi giá/tên thay đổi", ["BR-07"], "§3"),
    ("BRQ-10", "Một khoản thanh toán của khách được phân bổ cho từng shop; COD thu theo shop", ["BR-08.1", "BR-08.2", "BR-08.4"], "§10 Payment allocation"),
    ("BRQ-11", "Hoàn tiền theo shop, không vượt số đã thu", ["BR-08.3", "BR-09.3"], "§14 Refund handling"),
    ("BRQ-12", "Nova thu hoa hồng theo tỷ lệ, ghi sổ công nợ nhà bán", ["BR-09.1", "BR-09.2"], "§11 Commission, Seller ledger"),
    ("BRQ-13", "Đối soát định kỳ và chi trả cho nhà bán (mô phỏng)", ["BR-09.4", "BR-09.5"], "§13 Settlement"),
    ("BRQ-14", "Nova Care: đổi trả, ticket theo đơn con của từng shop", ["BR-10", "BR-01.4"], "§12"),
    ("BRQ-15", "Nova Fit: kết luận tương thích có nguồn, dùng chung cho mọi offer", ["BR-FIT-01", "BR-FIT-02"], "§3"),
    ("BRQ-16", "Nova Picks: combo theo nhu cầu, giá tính từ offer hiện tại", ["BR-PCK-01"], "§12"),
    ("BRQ-17", "Tài khoản an toàn, đánh giá thật, nhật ký kiểm toán", ["BR-IAM-01", "BR-REV-01", "BR-SYS-09"], "§16 Audit logging"),
    ("BRQ-18", "Vận hành an toàn: least privilege, migration, upgrade, backup", ["BR-SYS-01", "BR-SYS-04", "BR-SYS-05", "BR-SYS-07"], "§1, §15 Constraint-to-error mapping"),
]

RULES = [
    # id, domain, description, enforcement, entities, tests
    # ---------------------------------------------------------------- BR-01 Store isolation
    ("BR-01.1", "BR-01 Store Isolation", "Quyền trên shop đi qua store_members: OWNER có mọi quyền; STAFF chỉ có quyền theo cờ (listings/inventory/orders/finance/members); mỗi (shop, user) một dòng; một owner mỗi shop.",
     "DB-FUNC `store_member_can` / `assert_store_access`; DB-CHECK owner đủ quyền; DB-UNIQUE", "store_members", "TC-ISO-001, TC-ISO-010..011"),
    ("BR-01.2", "BR-01 Store Isolation", "Seller A không sửa được giá, tồn kho, thành viên, đơn con của Seller B; nhân viên chỉ làm đúng phần được cấp.",
     "DB-TRIGGER gọi `assert_store_access` (lỗi 42501 `store_access_denied`); BACKEND lọc theo store", "listing_variants, inventory_movements, store_members, seller_orders",
     "TC-ISO-002..005, TC-ISO-009, TC-FUL-006"),
    ("BR-01.3", "BR-01 Store Isolation", "Số liệu tài chính shop chỉ người có quyền FINANCE của chính shop đó (hoặc nền tảng) xem được; shop không tự ghi bút toán điều chỉnh.",
     "DB-FUNC `store_finance_summary`; DB-TRIGGER `assert_platform_actor`; DB-GRANT", "seller_ledger_entries", "TC-ISO-006..008, TC-FIN-027"),
    ("BR-01.4", "BR-01 Store Isolation", "Shop chỉ xử lý ticket/đổi trả thuộc đơn con của mình.", "DB-TRIGGER", "support_tickets, support_ticket_messages, return_requests", "TC-CARE-005..006"),
    ("BR-01.5", "BR-01 Store Isolation", "Onboarding: chỉ Nova duyệt seller/shop; seller không tự duyệt; cần hồ sơ xác minh được duyệt; hồ sơ đã quyết định thì bất biến; chỉ lưu tham chiếu vault, không lưu file giấy tờ.",
     "DB-TRIGGER, DB-CHECK (`^(vault|demo)://`)", "sellers, seller_verifications, stores", "TC-ONB-001..005"),
    # ---------------------------------------------------------------- BR-02 Catalog integrity
    ("BR-02.1", "BR-02 Catalog Integrity", "Listing variant không thể trỏ sai sản phẩm hoặc sai shop; tồn kho không thể thuộc shop khác.",
     "DB-FK kép (listing_id, store_id, product_id), (product_variant_id, product_id), (inventory, store)", "listing_variants, inventories", "TC-CAT-001..002, TC-CAT-006, TC-SCH-013"),
    ("BR-02.2", "BR-02 Catalog Integrity", "Seller SKU duy nhất trong một shop (shop khác được trùng); một listing cho mỗi (shop, sản phẩm); một listing variant cho mỗi (listing, biến thể chuẩn).",
     "DB-UNIQUE", "product_listings, listing_variants", "TC-CAT-003..005, TC-CAT-007"),
    ("BR-02.3", "BR-02 Catalog Integrity", "Catalog chuẩn (products/product_variants) dùng chung; mỗi shop có giá riêng (> 0) cho cùng biến thể chuẩn.",
     "Thiết kế; DB-CHECK giá", "products, product_variants, listing_variants", "TC-CAT-008..009"),
    ("BR-02.4", "BR-02 Catalog Integrity", "Chỉ listing APPROVED + ACTIVE của shop ACTIVE mới công khai; shop không tự duyệt; từ chối/đình chỉ phải có lý do; lịch sử kiểm duyệt chỉ thêm.",
     "DB-TRIGGER, view `v_public_listing_variants`", "product_listings, product_moderations", "TC-MOD-001..006"),
    # ---------------------------------------------------------------- BR-03 Atomic checkout
    ("BR-03.1", "BR-03 Atomic Checkout", "Một checkout tạo một đơn cha và một đơn con cho mỗi shop, kèm dòng đơn, giữ hàng, phân bổ thanh toán, snapshot hoa hồng; tổng cha = Σ đơn con.",
     "DB-TRIGGER, DB-DEFERRED (tổng tiền, phân bổ)", "orders, seller_orders, order_items, inventory_reservations, payment_allocations, commission_records", "TC-CHK-001..005"),
    ("BR-03.2", "BR-03 Atomic Checkout", "Một SKU không bán được (chưa duyệt, hết hàng, shop bị đình chỉ) làm rollback toàn bộ checkout (MVP).",
     "DB-TRIGGER trong một transaction", "order_items, inventories", "TC-CHK-006..009"),
    ("BR-03.3", "BR-03 Atomic Checkout", "Đơn con không có dòng hoặc tổng ≠ Σ dòng bị từ chối lúc COMMIT.", "DB-DEFERRED", "seller_orders, order_items", "TC-CHK-010"),
    # ---------------------------------------------------------------- BR-04 Idempotency
    ("BR-04", "BR-04 Idempotency", "Cùng (khách, idempotency key) + cùng request hash trả lại đúng đơn cũ, kể cả khi gửi đồng thời; cùng key khác payload bị từ chối; thiếu hash bị từ chối.",
     "DB-UNIQUE + hàm `find_checkout` (lỗi `orders_idempotency_conflict`)", "orders", "TC-IDM-001..003, TC-CON-004..006"),
    # ---------------------------------------------------------------- BR-05 Inventory integrity
    ("BR-05.1", "BR-05 Inventory Integrity", "Không bán vượt tồn của từng shop kể cả khi nhiều khách mua đồng thời; khóa theo thứ tự ổn định nên checkout chéo không deadlock.",
     "DB-CHECK (reserved ≤ on_hand) + row lock", "inventories, inventory_reservations", "TC-INV-001, TC-CON-001..003, TC-CON-029..030"),
    ("BR-05.2", "BR-05 Inventory Integrity", "Tồn không âm; inventory_movements là nơi duy nhất thay đổi on_hand; mỗi thao tác kho có operation_key duy nhất (chạy lại không trừ hai lần); ứng dụng không sửa tồn trực tiếp.",
     "DB-CHECK, DB-UNIQUE, DB-TRIGGER SECURITY DEFINER, DB-GRANT", "inventories, inventory_movements", "TC-INV-002..006, TC-SEC-005"),
    ("BR-05.3", "BR-05 Inventory Integrity", "Giữ hàng chỉ giải phóng một lần; hủy đơn con giải phóng đúng phần của shop đó, kể cả khi hủy đồng thời.",
     "DB-TRIGGER + row lock", "inventory_reservations", "TC-FUL-003..004, TC-CON-021..023"),
    # ---------------------------------------------------------------- BR-06 Independent fulfillment
    ("BR-06", "BR-06 Independent Fulfillment", "Đơn con của mỗi shop đi theo ma trận trạng thái riêng; hủy đơn con A không ảnh hưởng đơn con B; trạng thái đơn cha được tính lại (đơn con kém tiến độ nhất, CANCELLED khi tất cả hủy); không mất cập nhật khi hai nhân viên sửa cùng lúc.",
     "DB-TRIGGER (`refresh_order_status`, ma trận chuyển trạng thái), optimistic lock (version), DB-GRANT", "orders, seller_orders, order_status_history",
     "TC-FUL-001..002, TC-FUL-005, TC-FUL-007..010, TC-CON-024..026, TC-SEC-009"),
    # ---------------------------------------------------------------- BR-07 Historical snapshot
    ("BR-07", "BR-07 Historical Snapshot", "Dòng đơn lưu snapshot giá, SKU, tên shop, bảo hành, địa chỉ; đổi giá hiện tại không làm đổi đơn lịch sử; giá cũ trong giỏ bị phát hiện khi checkout; tiền đơn con bất biến.",
     "DB-TRIGGER (DB tự điền giá/snapshot), DB-GRANT", "order_items, order_address_snapshots, seller_orders", "TC-SNP-001..006, TC-SEC-008"),
    # ---------------------------------------------------------------- BR-08 Payment allocation & refund
    ("BR-08.1", "BR-08 Payment Allocation & Refund", "Mỗi lần thanh toán phân bổ hết cho các đơn con; phân bổ của một đơn con = tổng đơn con đó.",
     "DB-DEFERRED, DB-TRIGGER", "payments, payment_allocations", "TC-PAY-005..006, TC-FIN-002"),
    ("BR-08.2", "BR-08 Payment Allocation & Refund", "COD chỉ được thu cho từng shop khi đơn con đó giao thành công; payment PAID khi mọi phần đã thu; chọn COD không bao giờ làm đơn PAID.",
     "DB-TRIGGER (`refresh_payment_from_allocations`)", "payment_allocations, payments, orders", "TC-PAY-001..004"),
    ("BR-08.3", "BR-08 Payment Allocation & Refund", "Tổng hoàn tiền của một phần phân bổ không vượt số đã thu, kể cả khi hoàn đồng thời; tiền chưa thu không hoàn được; ứng dụng không reset bộ đếm.",
     "DB-CHECK trên `refunded_amount` + row lock, DB-GRANT", "payment_allocations, refunds", "TC-PAY-009..010, TC-CON-010..012, TC-FIN-013, TC-SEC-010"),
    ("BR-08.4", "BR-08 Payment Allocation & Refund", "Không ghi nhận thanh toán trùng: webhook gửi lại xử lý một lần; một mã giao dịch ngoài chỉ ghi một lần.",
     "DB-UNIQUE (inbox key, external ref)", "payment_events, payments", "TC-PAY-007..008, TC-CON-007..009"),
    # ---------------------------------------------------------------- BR-09 Commission & settlement
    ("BR-09.1", "BR-09 Commission & Settlement", "Hoa hồng = floor(giá hàng sau giảm của shop × bps / 10000), không tính phí giao; quy tắc STORE ưu tiên PLATFORM_DEFAULT; hai quy tắc cùng phạm vi không chồng thời gian; bps 0–10000; snapshot không đổi khi sửa quy tắc.",
     "DB-CHECK (công thức), DB-EXCLUDE (btree_gist), DB-TRIGGER (`select_commission_rule`), DB-GRANT", "commission_rules, commission_records",
     "TC-CHK-004, TC-FIN-001, TC-FIN-003..005, TC-FIN-023..025, TC-SEC-007"),
    ("BR-09.2", "BR-09 Commission & Settlement", "Sổ công nợ nhà bán chỉ thêm, dấu theo loại bút toán, mỗi sự kiện nghiệp vụ ghi đúng một lần (event_key), chỉ ghi doanh thu sau khi giao và đã thu; ứng dụng không ghi trực tiếp.",
     "DB-UNIQUE (event_key), DB-CHECK (dấu), DB-TRIGGER append-only, DB-GRANT", "seller_ledger_entries", "TC-FIN-006..009, TC-FIN-026, TC-CON-013..015, TC-SEC-006"),
    ("BR-09.3", "BR-09 Commission & Settlement", "Hoàn tiền tạo bút toán trừ và đảo hoa hồng tương ứng phần hàng (hoàn phí giao không đảo hoa hồng); hoàn sau khi đã đối soát được ghi vào kỳ sau (số âm mang sang).",
     "DB-TRIGGER (`post_refund_ledger`)", "refunds, seller_ledger_entries, commission_records", "TC-FIN-010..012, TC-FIN-020"),
    ("BR-09.4", "BR-09 Commission & Settlement", "Một bút toán chỉ thuộc một kỳ đối soát (kể cả đồng thời); kỳ của một shop không chồng nhau; tổng kỳ = Σ bút toán; số dư âm không được duyệt chi.",
     "DB-UNIQUE (ledger_entry_id), DB-EXCLUDE, DB-CHECK (approved > 0), DB-TRIGGER", "settlements, settlement_items", "TC-FIN-014..016, TC-FIN-021..022, TC-CON-016..017"),
    ("BR-09.5", "BR-09 Commission & Settlement", "Tổng chi trả không vượt số đã duyệt (kể cả đồng thời); chi trả lỗi trả lại hạn mức; kỳ đã trả đủ không chi thêm; ứng dụng không reset bộ đếm. Chi trả là mô phỏng, không kết nối ngân hàng.",
     "DB-CHECK trên `paid_amount` + row lock, DB-UNIQUE (idempotency key), DB-GRANT", "payouts, settlements", "TC-FIN-017..019, TC-CON-018..020, TC-SEC-011"),
    # ---------------------------------------------------------------- BR-10 Nova Care
    ("BR-10", "BR-10 Nova Care", "Chỉ trả hàng khi đơn con của shop đó đã giao; không trả vượt số đã mua; một yêu cầu trả chỉ chứa dòng của đúng đơn con; khách chỉ mở ticket trên đơn của mình; giao hàng tạo bảo hành từ snapshot.",
     "DB-CHECK (bộ đếm `return_claimed_quantity`), DB-FK kép, DB-TRIGGER", "return_requests, return_request_items, support_tickets, warranty_records", "TC-CARE-001..004, TC-CARE-007"),
    # ---------------------------------------------------------------- modules kept from v2
    ("BR-FIT-01", "Nova Fit", "Chỉ lưu 3 kết luận VERIFIED / CONDITIONAL / NOT_COMPATIBLE (không có dòng = UNKNOWN), có điều kiện/nguồn bắt buộc, một kết luận cho mỗi (biến thể chuẩn, thiết bị).",
     "DB-CHECK, DB-UNIQUE", "variant_compatibilities", "TC-FIT-001..005"),
    ("BR-FIT-02", "Nova Fit", "Kết luận gắn với biến thể chuẩn nên áp dụng cho mọi offer công khai của các shop bán biến thể đó.", "Thiết kế (FK tới product_variants)", "variant_compatibilities, listing_variants", "TC-FIT-006"),
    ("BR-PCK-01", "Nova Picks", "Giá combo = Σ offer công khai rẻ nhất hiện tại × số lượng (không lưu giá); số lượng mỗi món 1–10.", "View `v_bundle_pricing`, DB-CHECK", "bundles, bundle_items", "TC-PCK-001..003"),
    ("BR-IAM-01", "Identity", "Email duy nhất, chữ thường; chỉ lưu hash mật khẩu/token; một địa chỉ mặc định; xóa mềm; public_id UUIDv7.",
     "DB-UNIQUE, DB-CHECK", "users, refresh_tokens, addresses", "TC-IAM-001..008"),
    ("BR-REV-01", "Reviews", "Chỉ người mua của dòng đơn thuộc đơn con đã giao mới được đánh giá; một đánh giá mỗi dòng.", "DB-TRIGGER, DB-UNIQUE", "product_reviews", "TC-REV-001..003"),
    # ---------------------------------------------------------------- system
    ("BR-SYS-01", "System", "Least privilege: ứng dụng không phải superuser, không DDL, không sửa tiền/bộ đếm/trạng thái dẫn xuất; role báo cáo không đọc ledger, payout, hồ sơ xác minh, giá vốn, thuế/liên hệ nhà bán; voucher P1 đóng với checkout marketplace.",
     "DB-GRANT, thuộc tính role", "tất cả", "TC-SEC-001..004, TC-SEC-012..020"),
    ("BR-SYS-02", "System", "Tiền là bigint VND; thời điểm là timestamptz.", "Kiểu dữ liệu", "tất cả", "TC-SCH-003..005"),
    ("BR-SYS-03", "System", "Mọi bảng có PK, FK có index, tài liệu hóa, đặt tên nhất quán, owner nova_owner, không CASCADE trên dữ liệu giao dịch (index validation).",
     "Kiểm thử schema", "tất cả", "TC-SCH-001..002, TC-SCH-006..012"),
    ("BR-SYS-04", "System", "Schema chỉ thay đổi qua Flyway; cài mới thành công; migration đã áp dụng không sửa; migration lỗi rollback hoàn toàn; cột liên kết v3 NOT NULL sau backfill.",
     "Flyway validate/checksum, DDL trong transaction", "flyway_schema_history", "TC-MIG-001..008"),
    ("BR-SYS-05", "System", "Nâng cấp từ v2 (single vendor) bảo toàn dữ liệu lịch sử: số đơn, tổng tiền, snapshot dòng đơn giữ nguyên; dữ liệu cũ thuộc shop vận hành bởi nền tảng; không tạo hoa hồng/ledger giả cho giao dịch cũ.",
     "V027 backfill có kiểm tra (DO block raise khi lệch); scripts/upgrade-check.ps1", "toàn bộ", "TC-UPG-001..007"),
    ("BR-SYS-06", "System", "Dữ liệu nhất quán, không orphan, seed demo khớp các bất biến marketplace (tồn = sổ kho, tổng tiền, phân bổ, ledger).",
     "DB-FK; consistency_checks.sql", "tất cả", "TC-DAT-001..003"),
    ("BR-SYS-07", "System", "Bản sao lưu chỉ hợp lệ khi đã khôi phục thử vào database riêng và kiểm tra.", "PROCESS + scripts backup/restore", "toàn bộ database", "TC-BAK-001..006"),
    ("BR-SYS-08", "System", "Deadlock (40P01) được PostgreSQL phát hiện, hủy đúng một giao dịch; dữ liệu vẫn nhất quán; backend retry.", "PostgreSQL deadlock detector; BACKEND retry", "tất cả", "TC-CON-027..028"),
    ("BR-SYS-09", "System", "Nhật ký kiểm toán không chứa bí mật và chỉ thêm (kể cả bản ghi theo shop).", "DB-CHECK, DB-TRIGGER", "audit_logs", "TC-AUD-001..002"),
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
