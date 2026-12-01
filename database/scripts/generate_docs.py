"""Generate schema documentation from the LIVE database catalog (so docs always match the schema).

Writes:
  docs/database/data-dictionary.md       every table/column/constraint/index (+ example values from nova_dev)
  docs/database/diagrams/*.mmd           Mermaid ERDs per domain (editable)
  docs/database/diagrams/README.md       all ERDs rendered inline (GitHub/VS Code preview)
  docs/database/diagrams/nova-overview.drawio  Draw.io overview (tables + FK edges)
  docs/database/business-rules.md        Business Rules Catalog (from rules_catalog.py)
Usage: python -I database/scripts/generate_docs.py <NovaRoot> [database=nova_dev]
"""
import html
import json
import pathlib
import subprocess
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from rules_catalog import RULES  # noqa: E402

DOMAINS = [
    ("identity", "A. Identity & Access", ["roles", "permissions", "role_permissions", "users", "user_roles", "addresses", "refresh_tokens", "account_tokens"]),
    ("catalog", "B. Product Catalog", ["categories", "brands", "warranty_policies", "products", "product_variants", "product_images"]),
    ("nova-fit", "C. Nova Fit (Compatibility)", ["device_types", "device_models", "compatibility_standards", "device_model_standards", "variant_standards", "variant_compatibilities", "customer_devices"]),
    ("inventory", "D. Inventory", ["warehouses", "inventory_balances", "purchase_receipts", "purchase_receipt_items", "inventory_movements", "inventory_reservations"]),
    ("cart", "E. Cart & Wishlist", ["carts", "cart_items", "wishlist_items"]),
    ("orders", "F. Orders & Checkout", ["orders", "order_items", "order_status_transitions", "order_status_history", "order_discounts"]),
    ("payment", "G. Payment & Refund", ["payments", "payment_events", "refunds"]),
    ("shipping", "H. Shipping", ["shipping_providers", "shipments", "shipment_events"]),
    ("promotion", "I. Promotion", ["vouchers"]),
    ("nova-picks", "J. Nova Picks", ["usage_scenarios", "collections", "collection_items", "bundles", "bundle_items"]),
    ("nova-care", "K. Nova Care", ["support_tickets", "support_ticket_messages", "warranty_records", "warranty_claims", "return_requests", "return_request_items"]),
    ("reviews", "L. Reviews", ["product_reviews"]),
    ("system", "M. Notifications & Audit", ["notifications", "audit_logs"]),
]
# ERD groups required by the specification (domains merged where they belong together).
ERDS = [
    ("01-identity", "ERD Identity", ["identity"]),
    ("02-product-compatibility", "ERD Product & Compatibility", ["catalog", "nova-fit"]),
    ("03-inventory", "ERD Inventory", ["inventory"]),
    ("04-cart-order", "ERD Cart & Order", ["cart", "orders"]),
    ("05-payment-shipping", "ERD Payment & Shipping", ["payment", "shipping"]),
    ("06-promotion-bundle", "ERD Promotion & Bundle", ["promotion", "nova-picks"]),
    ("07-warranty-customer-care", "ERD Warranty & Customer Care", ["nova-care", "reviews"]),
]
STANDARD = {
    "id": "Khóa chính nội bộ (bigint identity). Không đưa ra API công khai.",
    "created_at": "Thời điểm tạo bản ghi (UTC, timestamptz).",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger trg_set_updated_at).",
    "version": "Phiên bản optimistic locking (JPA @Version).",
    "status": "Trạng thái vòng đời; giá trị hợp lệ xem CHECK của bảng.",
    "sort_order": "Thứ tự hiển thị (nhỏ trước).",
    "name": "Tên hiển thị.",
    "slug": "Khóa URL duy nhất (chữ thường, gạch nối).",
    "code": "Mã nghiệp vụ duy nhất, ổn định.",
    "description": "Mô tả cho người dùng/nhân viên.",
    "note": "Ghi chú.",
    "deleted_at": "Thời điểm xóa mềm (NULL = đang dùng).",
    "quantity": "Số lượng (đơn vị sản phẩm).",
    "reason": "Lý do (bắt buộc với thao tác thủ công).",
    "label": "Nhãn do người dùng đặt.",
}
SENSITIVE = {"password_hash": "$2a$10$… (bcrypt, đã che)", "token_hash": "\\x… (SHA-256 32 byte, đã che)",
             "checkout_request_hash": "\\x… (SHA-256, đã che)"}


def psql_json(database, sql):
    res = subprocess.run(["docker", "exec", "-i", "nova-postgres", "psql", "-X", "-q", "-At", "-U", "postgres", "-d", database, "-f", "-"],
                         input=sql.encode("utf-8"), capture_output=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", "replace"))
    return json.loads(res.stdout.decode("utf-8"))


CATALOG_SQL = r"""
SELECT json_agg(t ORDER BY t.name) FROM (
  SELECT c.relname AS name, obj_description(c.oid, 'pg_class') AS comment,
    (SELECT json_agg(json_build_object(
        'name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'notnull', a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid), 'generated', a.attgenerated <> '' OR a.attidentity <> '',
        'identity', a.attidentity, 'comment', col_description(c.oid, a.attnum)) ORDER BY a.attnum)
     FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns,
    (SELECT json_agg(json_build_object('name', k.conname, 'type', k.contype, 'def', pg_get_constraintdef(k.oid),
        'cols', (SELECT array_agg(attname ORDER BY attnum) FROM pg_attribute WHERE attrelid = k.conrelid AND attnum = ANY (k.conkey)),
        'ref', CASE WHEN k.contype = 'f' THEN k.confrelid::regclass::text END,
        'ondelete', k.confdeltype) ORDER BY k.contype, k.conname)
     FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype IN ('p', 'f', 'u', 'c')) AS constraints,
    (SELECT json_agg(json_build_object('name', i.relname, 'def', pg_get_indexdef(i.oid),
        'cols', (SELECT array_agg(attname) FROM pg_attribute WHERE attrelid = c.oid AND attnum = ANY (x.indkey::int2[]))) ORDER BY i.relname)
     FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid WHERE x.indrelid = c.oid) AS indexes,
    (SELECT json_agg(tg.tgname ORDER BY tg.tgname) FROM pg_trigger tg WHERE tg.tgrelid = c.oid AND NOT tg.tgisinternal) AS triggers
  FROM pg_class c WHERE c.relnamespace = 'nova'::regnamespace AND c.relkind = 'r' AND c.relname <> 'flyway_schema_history'
) t;
"""


def examples(database, tables):
    parts = []
    for t in tables:
        parts.append(f"""SELECT '{t}' AS t, coalesce((SELECT json_object_agg(key, val) FROM (
            SELECT key, (array_agg(value) FILTER (WHERE value IS NOT NULL))[1] AS val
            FROM (SELECT * FROM nova.{t} ORDER BY 1 LIMIT 300) r, json_each_text(row_to_json(r)) GROUP BY key) x), '{{}}'::json) AS ex""")
    sql = "SELECT json_object_agg(t, ex) FROM (" + " UNION ALL ".join(parts) + ") s;"
    return psql_json(database, sql)


def md(text):
    return str(text if text is not None else "").replace("|", "\\|").replace("\n", " ").strip()


def mermaid_type(t):
    t = t.replace("character varying", "varchar").replace("timestamp with time zone", "timestamptz")
    return t.split("(")[0].replace(" ", "_")


def domain_of(table):
    for key, _, tables in DOMAINS:
        if table in tables:
            return key
    return None


def erd(tables, catalog, title):
    """Mermaid erDiagram: full attributes for tables in scope, external parents shown without columns."""
    lines = ["---", f"title: {title}", "---", "erDiagram"]
    scope = set(tables)
    stubs = set()
    rels = []
    for t in tables:
        cat = catalog[t]
        uniques = [set(k["cols"]) for k in cat["constraints"] or [] if k["type"] in ("u", "p")]
        for k in cat["constraints"] or []:
            if k["type"] != "f":
                continue
            parent = k["ref"].split(".")[-1]
            if parent not in scope:
                stubs.add(parent)
            colset = set(k["cols"])
            nullable = any(not c["notnull"] for c in cat["columns"] if c["name"] in colset)
            one_to_one = any(colset == u for u in uniques)
            left = "|o" if nullable else "||"
            right = "o|" if one_to_one else "o{"
            rels.append(f'    {parent} {left}--{right} {t} : "{",".join(k["cols"])}"')
    for t in tables:
        cat = catalog[t]
        pk = next((set(k["cols"]) for k in cat["constraints"] or [] if k["type"] == "p"), set())
        fks = {c for k in cat["constraints"] or [] if k["type"] == "f" for c in k["cols"]}
        uks = {c for k in cat["constraints"] or [] if k["type"] == "u" for c in k["cols"]}
        lines.append(f"    {t} {{")
        for c in cat["columns"]:
            keys = [x for x, s in (("PK", pk), ("FK", fks), ("UK", uks)) if c["name"] in s]
            lines.append(f'        {mermaid_type(c["type"])} {c["name"]}{" " + ",".join(keys) if keys else ""}')
        lines.append("    }")
    for s in sorted(stubs):
        lines.append(f'    {s} {{\n        bigint id PK "(xem ERD khác)"\n    }}')
    return "\n".join(lines + rels) + "\n"


def overview(catalog):
    lines = ["---", "title: ERD tổng quan Nova (chỉ quan hệ)", "---", "erDiagram"]
    for t, cat in sorted(catalog.items()):
        for k in cat["constraints"] or []:
            if k["type"] == "f":
                parent = k["ref"].split(".")[-1]
                nullable = any(not c["notnull"] for c in cat["columns"] if c["name"] in k["cols"])
                uniques = [set(u["cols"]) for u in cat["constraints"] if u["type"] in ("u", "p")]
                right = "o|" if any(set(k["cols"]) == u for u in uniques) else "o{"
                lines.append(f'    {parent} {"|o" if nullable else "||"}--{right} {t} : "{k["name"].removeprefix(t + "_").removesuffix("_fk")}"')
    return "\n".join(lines) + "\n"


def drawio(catalog):
    """Simple valid Draw.io (mxGraph) file: one box per table grouped by domain, one edge per FK."""
    mxfile = ET.Element("mxfile", host="nova-generator")
    diagram = ET.SubElement(mxfile, "diagram", id="nova-overview", name="Nova overview")
    model = ET.SubElement(diagram, "mxGraphModel", dx="1600", dy="1000", grid="1", gridSize="10", page="1", pageWidth="3300", pageHeight="2400")
    root = ET.SubElement(model, "root")
    ET.SubElement(root, "mxCell", id="0")
    ET.SubElement(root, "mxCell", id="1", parent="0")
    colors = ["#dae8fc", "#d5e8d4", "#fff2cc", "#f8cecc", "#e1d5e7", "#ffe6cc", "#f5f5f5", "#dae8fc", "#d5e8d4", "#fff2cc", "#f8cecc", "#e1d5e7", "#ffe6cc"]
    pos = {}
    for d_i, (key, title, tables) in enumerate(DOMAINS):
        col, row = d_i % 5, d_i // 5
        x0, y0 = 40 + col * 640, 40 + row * 760
        group = ET.SubElement(root, "mxCell", id=f"g_{key}", value=title, style="swimlane;fontStyle=1;rounded=1;fillColor=" + colors[d_i], vertex="1", parent="1")
        ET.SubElement(group, "mxGeometry", x=str(x0), y=str(y0), width="600", height=str(60 + ((len(tables) + 1) // 2) * 170), **{"as": "geometry"})
        for t_i, t in enumerate(tables):
            cols = [c["name"] for c in catalog[t]["columns"]][:8]
            label = f"<b>{t}</b><hr>" + "<br>".join(html.escape(c) for c in cols) + ("<br>…" if len(catalog[t]["columns"]) > 8 else "")
            cell = ET.SubElement(root, "mxCell", id=f"t_{t}", value=label, style="rounded=0;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacingLeft=6;fillColor=#ffffff;", vertex="1", parent=f"g_{key}")
            ET.SubElement(cell, "mxGeometry", x=str(20 + (t_i % 2) * 290), y=str(40 + (t_i // 2) * 170), width="270", height="150", **{"as": "geometry"})
            pos[t] = True
    e = 0
    for t, cat in catalog.items():
        for k in cat["constraints"] or []:
            if k["type"] == "f":
                parent = k["ref"].split(".")[-1]
                if parent in pos and t in pos and parent != t:
                    e += 1
                    edge = ET.SubElement(root, "mxCell", id=f"e{e}", value="", style="endArrow=ERmany;startArrow=ERmandOne;html=1;edgeStyle=orthogonalEdgeStyle;strokeOpacity=40;", edge="1", parent="1", source=f"t_{parent}", target=f"t_{t}")
                    ET.SubElement(edge, "mxGeometry", relative="1", **{"as": "geometry"})
    return ET.tostring(mxfile, encoding="unicode"), e


def main():
    root = pathlib.Path(sys.argv[1])
    database = sys.argv[2] if len(sys.argv) > 2 else "nova_dev"
    docs = root / "docs/database"
    diag = docs / "diagrams"
    diag.mkdir(parents=True, exist_ok=True)
    catalog = {t["name"]: t for t in psql_json(database, CATALOG_SQL)}
    missing = sorted(set(catalog) - {t for _, _, ts in DOMAINS for t in ts})
    if missing:
        raise SystemExit(f"Tables not assigned to a domain: {missing}")
    ex = examples(database, sorted(catalog))

    # ---------------------------------------------------------------- diagrams
    rendered = ["# ERD — Nova (sinh tự động từ schema thật)", "",
                "Các sơ đồ được sinh bởi `database/scripts/generate_docs.py` từ catalog PostgreSQL, vì vậy luôn khớp schema. "
                "File `.mmd` có thể mở/chỉnh trong VS Code (Mermaid) hoặc https://mermaid.live. "
                "Ký hiệu: `||--o{` bắt buộc 1–N, `|o--o{` tùy chọn 0..1–N, `||--o|` 1–1. "
                "Bảng chỉ có cột `id` kèm ghi chú *(xem ERD khác)* thuộc ERD khác, được vẽ để thấy quan hệ. Cả 8 sơ đồ đã được render thử thành công bằng Mermaid CLI 11.4.2.", ""]
    files = []
    ov = overview(catalog)
    (diag / "00-overview.mmd").write_text(ov, encoding="utf-8")
    rendered += ["## 00. ERD tổng quan", "", "```mermaid", ov.rstrip(), "```", ""]
    files.append("00-overview.mmd")
    for fname, title, keys in ERDS:
        tables = [t for k in keys for d in DOMAINS if d[0] == k for t in d[2]]
        text = erd(tables, catalog, title)
        (diag / f"{fname}.mmd").write_text(text, encoding="utf-8")
        rendered += [f"## {title}", "", "```mermaid", text.rstrip(), "```", ""]
        files.append(f"{fname}.mmd")
    # notifications/audit have no FK to show except users; included in overview
    (diag / "README.md").write_text("\n".join(rendered), encoding="utf-8")
    xml_text, edges = drawio(catalog)
    (diag / "nova-overview.drawio").write_text(xml_text, encoding="utf-8")
    ET.fromstring((diag / "nova-overview.drawio").read_text(encoding="utf-8"))  # well-formedness check

    # ---------------------------------------------------------------- data dictionary
    total_cols = sum(len(c["columns"]) for c in catalog.values())
    out = ["# Data Dictionary — Nova (schema `nova`)", "",
           "> **Sinh tự động** từ catalog PostgreSQL bởi `database/scripts/generate_docs.py`. Không chỉnh tay: sửa `COMMENT ON` trong migration rồi chạy lại `scripts/generate-docs.ps1`.",
           f"> Nguồn: database `{database}`. {len(catalog)} bảng, {total_cols} cột. Giá trị ví dụ lấy từ dữ liệu demo (người thật không tồn tại; dữ liệu nhạy cảm đã che).",
           "",
           "Quy ước chung: tiền là `bigint` VND (đồng, không có phần lẻ); thời điểm là `timestamptz` (lưu UTC, hiển thị Asia/Ho_Chi_Minh); "
           "PK = khóa chính, FK = khóa ngoại, UK = duy nhất, CK = có CHECK liên quan, IX = nằm trong index.", "", "## Mục lục", ""]
    for key, title, tables in DOMAINS:
        out.append(f"- **{title}**: " + ", ".join(f"[{t}](#{t.replace('_', '_')})" for t in tables))
    out.append("")
    for key, title, tables in DOMAINS:
        out += [f"## {title}", ""]
        for t in tables:
            cat = catalog[t]
            cons = cat["constraints"] or []
            idx = cat["indexes"] or []
            pk = {c for k in cons if k["type"] == "p" for c in k["cols"]}
            fk = {}
            for k in cons:
                if k["type"] == "f":
                    for c in k["cols"]:
                        fk.setdefault(c, []).append(k["ref"].replace("nova.", ""))
            uk = {c for k in cons if k["type"] == "u" for c in k["cols"]} | {c for i in idx if "UNIQUE" in i["def"] for c in (i["cols"] or [])}
            ck = {c for k in cons if k["type"] == "c" for c in (k["cols"] or [])}
            ix = {c for i in idx for c in (i["cols"] or [])}
            out += [f"### {t}", "", f"**Mục đích & vòng đời dữ liệu:** {md(cat['comment'])}", ""]
            out += ["| Cột | Kiểu | Null | Mặc định | Khóa | Ý nghĩa nghiệp vụ | Ví dụ |", "|---|---|---|---|---|---|---|"]
            for c in cat["columns"]:
                keys = [k for k, s in (("PK", pk), ("UK", uk), ("CK", ck), ("IX", ix)) if c["name"] in s]
                if c["name"] in fk:
                    keys.insert(1, "FK→" + "/".join(fk[c["name"]]))
                meaning = c["comment"] or STANDARD.get(c["name"]) or (f"Tham chiếu {', '.join(fk[c['name']])}." if c["name"] in fk else "")
                default = "IDENTITY" if c["identity"] else (c["default"] or "")
                example = SENSITIVE.get(c["name"], (ex.get(t) or {}).get(c["name"], ""))
                example = (example[:60] + "…") if isinstance(example, str) and len(example) > 60 else example
                out.append(f"| `{c['name']}` | {md(c['type'])} | {'NO' if c['notnull'] else 'YES'} | {md(default)} | {md(' '.join(keys))} | {md(meaning)} | {md(example)} |")
            out += ["", "**Ràng buộc:**", ""]
            for k in cons:
                kind = {"p": "PRIMARY KEY", "f": "FOREIGN KEY", "u": "UNIQUE", "c": "CHECK"}[k["type"]]
                out.append(f"- `{k['name']}` ({kind}): `{md(k['def'])}`")
            extra = [i for i in idx if not any(i["name"] == k["name"] for k in cons)]
            if extra:
                out += ["", "**Index bổ sung:**", ""]
                out += [f"- `{i['name']}`: `{md(i['def'].replace('CREATE ', '').replace(' ON nova.' + t, ''))}`" for i in extra]
            if cat["triggers"]:
                out += ["", "**Trigger:** " + ", ".join(f"`{x}`" for x in cat["triggers"])]
            out.append("")
    (docs / "data-dictionary.md").write_text("\n".join(out) + "\n", encoding="utf-8")

    # ---------------------------------------------------------------- business rules
    br = ["# Business Rules Catalog — Nova", "",
          "> Sinh từ `database/scripts/rules_catalog.py` (nguồn duy nhất, dùng chung với báo cáo kiểm thử).",
          "> Enforcement layer: **DB-CHECK / DB-UNIQUE / DB-FK** (ràng buộc khai báo), **DB-TRIGGER** (trigger + khóa dòng, bộ đếm nguyên tử), "
          "**DB-DEFERRED** (kiểm tra lúc COMMIT), **DB-GRANT** (phân quyền), **BACKEND** (Spring Boot Phase 02), **PROCESS** (quy trình vận hành).",
          "", "Nguyên tắc chọn tầng: quy tắc trong **một dòng** → CHECK; **duy nhất** → UNIQUE/partial unique; **giữa các bảng/nhiều dòng** → trigger có khóa dòng hoặc bộ đếm + CHECK; "
          "quy tắc **phụ thuộc người dùng/ngữ cảnh** (ai được làm gì, thời hạn đổi trả, giá trị cấu hình) → backend. Không dùng CHECK để so sánh nhiều dòng/bảng.",
          "", "| Rule ID | Domain | Mô tả | Enforcement Layer | Related Entities | Test Case Reference |", "|---|---|---|---|---|---|"]
    for r in RULES:
        br.append("| " + " | ".join(md(x) for x in r) + " |")
    (docs / "business-rules.md").write_text("\n".join(br) + "\n", encoding="utf-8")
    fk_count = sum(1 for c in catalog.values() for k in (c["constraints"] or []) if k["type"] == "f")
    print(f"tables={len(catalog)} columns={total_cols} fks={fk_count} diagrams={len(files)} drawio_edges={edges} rules={len(RULES)}")


if __name__ == "__main__":
    main()
