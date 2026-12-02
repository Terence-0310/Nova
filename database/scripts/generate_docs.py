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
from rules_catalog import REQUIREMENTS, RULES, expand  # noqa: E402
from generate_test_report import parse_tap, parse_tsv  # noqa: E402

# v3: one domain per required ERD (blueprint v3 section 30) + 2 supplementary ERDs (shipping, Picks & system).
DOMAINS = [
    ("identity-store", "A. Identity & Store Membership", ["roles", "permissions", "role_permissions", "users", "user_roles", "addresses",
                                                          "refresh_tokens", "account_tokens", "sellers", "seller_verifications", "stores", "store_members"]),
    ("catalog-listing", "B. Master Catalog & Listing", ["categories", "brands", "warranty_policies", "products", "product_variants", "product_images",
                                                        "product_listings", "listing_variants", "product_moderations"]),
    ("nova-fit", "C. Nova Fit", ["device_types", "device_models", "compatibility_standards", "device_model_standards", "variant_standards",
                                 "variant_compatibilities", "customer_devices"]),
    ("inventory", "D. Store Inventory", ["warehouses", "inventories", "inventory_balances", "purchase_receipts", "purchase_receipt_items",
                                         "inventory_movements", "inventory_reservations"]),
    ("order", "E. Multi-Vendor Order (cart → parent order → seller orders)", ["carts", "cart_items", "wishlist_items", "orders", "seller_orders",
                                                                              "order_address_snapshots", "order_items", "order_status_transitions",
                                                                              "order_status_history", "vouchers", "order_discounts"]),
    ("payment", "F. Payment Allocation & Refund", ["payments", "payment_allocations", "payment_events", "refunds"]),
    ("commission-ledger", "G. Commission & Seller Ledger", ["commission_rules", "commission_records", "seller_ledger_entries"]),
    ("settlement", "H. Settlement & Payout", ["settlements", "settlement_items", "payouts"]),
    ("nova-care", "I. Nova Care & Reviews", ["support_tickets", "support_ticket_messages", "warranty_records", "warranty_claims",
                                             "return_requests", "return_request_items", "product_reviews"]),
    ("shipping", "J. Shipping per Seller Order", ["shipping_providers", "shipments", "shipment_events"]),
    ("picks-system", "K. Nova Picks, Notifications & Audit", ["usage_scenarios", "collections", "collection_items", "bundles", "bundle_items",
                                                              "notifications", "audit_logs"]),
]
ERDS = [
    ("01-identity-store-membership", "ERD Identity & Store Membership", ["identity-store"]),
    ("02-master-catalog-listing", "ERD Master Catalog & Listing", ["catalog-listing"]),
    ("03-nova-fit", "ERD Nova Fit", ["nova-fit"]),
    ("04-inventory", "ERD Inventory", ["inventory"]),
    ("05-multi-vendor-order", "ERD Multi-Vendor Order", ["order"]),
    ("06-payment-allocation", "ERD Payment Allocation", ["payment"]),
    ("07-commission-ledger", "ERD Commission & Ledger", ["commission-ledger"]),
    ("08-settlement-payout", "ERD Settlement & Payout", ["settlement"]),
    ("09-nova-care", "ERD Nova Care", ["nova-care"]),
    ("10-shipping", "ERD Shipping (bổ sung)", ["shipping"]),
    ("11-picks-system", "ERD Nova Picks, Notifications & Audit (bổ sung)", ["picks-system"]),
]
# Marketplace Overview: the core aggregates only (relationships among them), to stay readable.
OVERVIEW_TABLES = ["users", "sellers", "stores", "store_members", "products", "product_variants", "product_listings", "listing_variants",
                   "variant_compatibilities", "inventories", "orders", "seller_orders", "order_items", "payments", "payment_allocations",
                   "refunds", "shipments", "commission_records", "seller_ledger_entries", "settlements", "settlement_items", "payouts",
                   "return_requests", "support_tickets"]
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
    lines = ["---", "title: ERD Marketplace Overview (aggregate chính, chỉ quan hệ)", "---", "erDiagram"]
    scope = set(OVERVIEW_TABLES)
    seen = set()
    for t in OVERVIEW_TABLES:
        cat = catalog[t]
        for k in cat["constraints"] or []:
            if k["type"] != "f":
                continue
            parent = k["ref"].split(".")[-1]
            if parent not in scope or parent == t or (parent, t) in seen:
                continue
            # audit/actor columns (approved_by, cancelled_by, ...) are shown in the domain ERDs only
            if parent == "users" and not set(k["cols"]) & {"user_id", "owner_user_id"}:
                continue
            seen.add((parent, t))
            nullable = any(not c["notnull"] for c in cat["columns"] if c["name"] in k["cols"])
            uniques = [set(u["cols"]) for u in cat["constraints"] if u["type"] in ("u", "p")]
            right = "o|" if any(set(k["cols"]) == u for u in uniques) else "o{"
            lines.append(f'    {parent} {"|o" if nullable else "||"}--{right} {t} : "{",".join(k["cols"])}"')
    return "\n".join(lines) + "\n"


def drawio_page(mxfile, page_id, name, tables, catalog):
    """One Draw.io page: every table of the ERD with all columns (PK/FK/UK, '?' = nullable), stubs for external
    parents, one edge per FK with crow's-foot markers (start = parent side mandatory/optional one; end = many or one)."""
    diagram = ET.SubElement(mxfile, "diagram", id=page_id, name=name)
    model = ET.SubElement(diagram, "mxGraphModel", dx="1600", dy="1000", grid="1", gridSize="10", page="1",
                          pageWidth="2400", pageHeight="1800")
    root = ET.SubElement(model, "root")
    ET.SubElement(root, "mxCell", id="0")
    ET.SubElement(root, "mxCell", id="1", parent="0")
    scope = list(tables)
    stubs = sorted({k["ref"].split(".")[-1] for t in tables for k in catalog[t]["constraints"] or []
                    if k["type"] == "f" and k["ref"].split(".")[-1] not in scope})
    col_y = [40, 40, 40, 40]
    for t in scope + stubs:
        is_stub = t in stubs
        cons = catalog[t]["constraints"] or []
        pk = {c for k in cons if k["type"] == "p" for c in k["cols"]}
        fk = {c for k in cons if k["type"] == "f" for c in k["cols"]}
        uk = {c for k in cons if k["type"] == "u" for c in k["cols"]}
        if is_stub:
            rows = ["PK id", "<i>(xem ERD khác)</i>"]
        else:
            rows = []
            for c in catalog[t]["columns"]:
                keys = ",".join(x for x, st in (("PK", pk), ("FK", fk), ("UK", uk)) if c["name"] in st)
                rows.append(f"{keys + ' ' if keys else ''}{html.escape(c['name'])}: {html.escape(mermaid_type(c['type']))}{'' if c['notnull'] else '?'}")
        height = 34 + 15 * len(rows)
        col = min(range(4), key=lambda x: col_y[x])
        x, y = 40 + col * 520, col_y[col]
        col_y[col] += height + 40
        fill = "#f5f5f5" if is_stub else "#dae8fc"
        label = f"<b>{t}</b><hr>" + "<br>".join(rows)
        cell = ET.SubElement(root, "mxCell", id=f"{page_id}_t_{t}", value=label,
                             style=f"rounded=0;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacingLeft=6;fontSize=11;fillColor={fill};",
                             vertex="1", parent="1")
        ET.SubElement(cell, "mxGeometry", x=str(x), y=str(y), width="460", height=str(height), **{"as": "geometry"})
    edges = 0
    for t in scope:
        cat = catalog[t]
        uniques = [set(u["cols"]) for u in cat["constraints"] or [] if u["type"] in ("u", "p")]
        for k in cat["constraints"] or []:
            if k["type"] != "f":
                continue
            parent = k["ref"].split(".")[-1]
            nullable = any(not c["notnull"] for c in cat["columns"] if c["name"] in k["cols"])
            one = any(set(k["cols"]) == u for u in uniques)
            edges += 1
            style = ("html=1;edgeStyle=orthogonalEdgeStyle;fontSize=9;endFill=0;startFill=0;"
                     f"startArrow={'ERzeroToOne' if nullable else 'ERmandOne'};endArrow={'ERzeroToOne' if one else 'ERzeroToMany'};")
            edge = ET.SubElement(root, "mxCell", id=f"{page_id}_e{edges}", value=",".join(k["cols"]), style=style, edge="1",
                                 parent="1", source=f"{page_id}_t_{parent}", target=f"{page_id}_t_{t}")
            ET.SubElement(edge, "mxGeometry", relative="1", **{"as": "geometry"})
    return edges


def drawio(catalog):
    mxfile = ET.Element("mxfile", host="nova-generator")
    total = 0
    for fname, title, keys in ERDS:
        tables = [t for k in keys for d in DOMAINS if d[0] == k for t in d[2]]
        total += drawio_page(mxfile, fname, title.replace("ERD ", ""), tables, catalog)
    return ET.tostring(mxfile, encoding="unicode"), total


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
                "Bảng chỉ có cột `id` kèm ghi chú *(xem ERD khác)* thuộc ERD khác, được vẽ để thấy quan hệ. Bản Draw.io `nova-erd.drawio` có một trang cho mỗi ERD (mọi cột, PK/FK/UK, `?` = cho phép NULL, cạnh crow's-foot thể hiện cardinality/optionality).", ""]
    files = []
    ov = overview(catalog)
    (diag / "00-marketplace-overview.mmd").write_text(ov, encoding="utf-8")
    rendered += ["## 00. ERD Marketplace Overview", "", "```mermaid", ov.rstrip(), "```", ""]
    files.append("00-marketplace-overview.mmd")
    for fname, title, keys in ERDS:
        tables = [t for k in keys for d in DOMAINS if d[0] == k for t in d[2]]
        text = erd(tables, catalog, title)
        (diag / f"{fname}.mmd").write_text(text, encoding="utf-8")
        rendered += [f"## {title}", "", "```mermaid", text.rstrip(), "```", ""]
        files.append(f"{fname}.mmd")
    # notifications/audit have no FK to show except users; included in overview
    (diag / "README.md").write_text("\n".join(rendered), encoding="utf-8")
    xml_text, edges = drawio(catalog)
    (diag / "nova-erd.drawio").write_text(xml_text, encoding="utf-8")
    ET.fromstring((diag / "nova-erd.drawio").read_text(encoding="utf-8"))  # well-formedness check

    # ---------------------------------------------------------------- data dictionary
    total_cols = sum(len(c["columns"]) for c in catalog.values())
    out = ["# Data Dictionary — Nova v3.0 Marketplace (schema `nova`)", "",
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

    # ---------------------------------------------------------------- logical model (relational schema)
    lm = (pathlib.Path(__file__).parent / "templates/logical-model.head.md").read_text(encoding="utf-8").rstrip().split("\n")
    lm += ["", "## Relational Schema (sinh từ catalog)", "",
           "Ký hiệu: **gạch chân đậm** = khóa chính; `→ bảng` = khóa ngoại; `→ bảng(…)` = **FK kép** (ràng buộc cùng shop/đơn/sản phẩm); "
           "`AK` = khóa thay thế (UNIQUE); `?` = cho phép NULL. Cột audit chuẩn (`created_at`, `updated_at`, `version`) được lược bỏ để dễ đọc.", ""]
    for key, title, tables in DOMAINS:
        lm += [f"### {title}", ""]
        for t in tables:
            cat = catalog[t]
            cons = cat["constraints"] or []
            pk = next((k["cols"] for k in cons if k["type"] == "p"), [])
            single_fk = {}
            composite = []
            for k in cons:
                if k["type"] == "f":
                    if len(k["cols"]) == 1:
                        single_fk[k["cols"][0]] = k["ref"].replace("nova.", "")
                    else:
                        composite.append(f"({', '.join(k['cols'])}) → {k['ref'].replace('nova.', '')}")
            parts = []
            for c in cat["columns"]:
                if c["name"] in ("created_at", "updated_at", "version"):
                    continue
                s = f"<ins>**{c['name']}**</ins>" if c["name"] in pk else c["name"]
                if c["name"] in single_fk:
                    s += f" → {single_fk[c['name']]}"
                if not c["notnull"]:
                    s += "?"
                parts.append(s)
            aks = [f"AK({', '.join(k['cols'])})" for k in cons if k["type"] == "u"]
            lm.append(f"- **{t}**({', '.join(parts)})")
            extra = composite + aks
            if extra:
                lm.append(f"  - {'; '.join(extra)}")
        lm.append("")
    (docs / "logical-model.md").write_text("\n".join(lm) + "\n", encoding="utf-8")

    # ---------------------------------------------------------------- business rules
    br = ["# Business Rules Catalog — Nova v3.0 Marketplace", "",
          "> Sinh từ `database/scripts/rules_catalog.py` (nguồn duy nhất, dùng chung với báo cáo kiểm thử và ma trận truy vết).",
          "> BR-01..BR-10 là các quy tắc bắt buộc của blueprint v3.0 (mục 28); BR-xx.y là quy tắc chi tiết.",
          "> Enforcement layer: **DB-CHECK / DB-UNIQUE / DB-EXCLUDE / DB-FK** (ràng buộc khai báo; FK kép = cùng shop/đơn/sản phẩm), "
          "**DB-TRIGGER** (trigger + khóa dòng, bộ đếm nguyên tử), **DB-DEFERRED** (kiểm tra lúc COMMIT), **DB-FUNC** (hàm phân quyền shop), "
          "**DB-GRANT** (phân quyền database), **BACKEND** (Spring Boot Phase 02), **PROCESS** (quy trình vận hành).",
          "", "Nguyên tắc chọn tầng: quy tắc trong **một dòng** → CHECK; **duy nhất** → UNIQUE/partial unique/EXCLUDE; "
          "**giữa các bảng/nhiều dòng** → FK kép, trigger có khóa dòng hoặc bộ đếm + CHECK; "
          "**quyền theo shop** → hàm `assert_store_access` trong trigger (lưới an toàn) + lọc theo store ở backend (lớp chính); "
          "quy tắc **phụ thuộc cấu hình/chính sách** (thời hạn đổi trả, phí) → backend.",
          "", "| Rule ID | Domain | Mô tả | Enforcement Layer | Related Entities | Test Case Reference |", "|---|---|---|---|---|---|"]
    for r in RULES:
        br.append("| " + " | ".join(md(x) for x in r) + " |")
    (docs / "business-rules.md").write_text("\n".join(br) + "\n", encoding="utf-8")

    # ---------------------------------------------------------------- requirements traceability
    res = root / "database/tests/results"
    status = {k: v[0] for k, v in parse_tap(res / "pgtap-output.txt")[0].items()}
    for f in ("script-results.tsv", "upgrade-results.tsv", "backup-results.tsv"):
        status.update({k: v[0] for k, v in parse_tsv(res / f).items()})
    rules = {r[0]: r for r in RULES}
    tr = ["# Requirements Traceability Matrix — Nova v3.0 Marketplace", "",
          "> Sinh tự động bởi `database/scripts/generate_docs.py` từ `rules_catalog.py` và kết quả chạy test thật trong `database/tests/results/`.",
          "> Chuỗi truy vết: **Business Requirement → Business Rule → Database Table → Constraint/Transaction → Test Case (trạng thái thật) → Backend Handoff**.",
          "> Trạng thái test lấy từ lần chạy gần nhất (PASS / FAIL / NOT RUN). API authorization chưa tồn tại (Phase 02) nên không nằm trong ma trận.", "",
          "| Requirement | Business Rule | Database Tables | Constraint / Transaction | Test Cases | Kết quả | Backend Handoff |",
          "|---|---|---|---|---|---|---|"]
    for rid, title, rule_ids, handoff in REQUIREMENTS:
        for i, br_id in enumerate(rule_ids):
            r = rules[br_id]
            st = [status.get(tc, "NOT RUN") for tc in expand(r[5])]
            summary = f"{st.count('PASS')}/{len(st)} PASS"
            if "FAIL" in st:
                summary += f", {st.count('FAIL')} FAIL"
            if "NOT RUN" in st:
                summary += f", {st.count('NOT RUN')} NOT RUN"
            req = md(rid + " " + title) if i == 0 else "〃"
            tr.append(f"| {req} | **{br_id}** {md(r[2])} | {md(r[4])} | {md(r[3])} | {md(r[5])} | {summary} | {md(handoff)} |")
    unmapped = sorted(set(rules) - {x for _, _, ids, _ in REQUIREMENTS for x in ids})
    tr += ["", f"Quy tắc chưa gắn yêu cầu nghiệp vụ (quy tắc kỹ thuật): {', '.join(unmapped) if unmapped else 'không có'}.", "",
           f"Số liệu: {len(REQUIREMENTS)} yêu cầu, {len(RULES)} quy tắc, {len({tc for r in RULES for tc in expand(r[5])})} test case được tham chiếu."]
    (docs / "requirements-traceability.md").write_text("\n".join(tr) + "\n", encoding="utf-8")
    fk_count = sum(1 for c in catalog.values() for k in (c["constraints"] or []) if k["type"] == "f")
    print(f"tables={len(catalog)} columns={total_cols} fks={fk_count} diagrams={len(files)} drawio_edges={edges} rules={len(RULES)}")


if __name__ == "__main__":
    main()
