"""Generate docs/database/schema-diff-v2-v3.md by comparing two LIVE catalogs.

Usage: python -I database/scripts/generate_schema_diff.py <NovaRoot> <v2_database> <v3_database>
  v2_database: a database migrated with `flyway migrate -target=18` (e.g. nova_test prepared by scripts/schema-diff.ps1)
  v3_database: a database at the latest version (nova_dev)
Every line comes from pg_catalog; nothing is typed by hand.
"""
import datetime
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from generate_docs import CATALOG_SQL, psql_json  # noqa: E402

KIND = {"p": "PK", "f": "FK", "u": "UNIQUE", "c": "CHECK", "x": "EXCLUDE"}


def load(db):
    cat = {t["name"]: t for t in psql_json(db, CATALOG_SQL)}
    ver = psql_json(db, "SELECT to_json(max(version)) FROM nova.flyway_schema_history WHERE version IS NOT NULL;")
    return cat, ver


def md(x):
    return str(x if x is not None else "").replace("|", "\\|").replace("\n", " ")


def main():
    root, v2db, v3db = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    v2, v2ver = load(v2db)
    v3, v3ver = load(v3db)
    added = sorted(set(v3) - set(v2))
    removed = sorted(set(v2) - set(v3))
    common = sorted(set(v2) & set(v3))
    out = ["# Schema diff v2 (single vendor) → v3 (multi-vendor marketplace)", "",
           f"> **Sinh tự động** bởi `database/scripts/generate_schema_diff.py` lúc {datetime.datetime.now():%d.%m.%Y %H:%M}, "
           f"so sánh catalog thật của `{v2db}` (Flyway V{v2ver}, chỉ dùng làm mốc so sánh) với `{v3db}` (V{v3ver}).",
           "> Bảng KEEP/MODIFY/ADD/DEPRECATE/REMOVE có giải thích nghiệp vụ nằm ở `marketplace-migration-report.md`.", "",
           "## 1. Tổng quan", "", "| Chỉ số | v2 | v3 | Thay đổi |", "|---|---|---|---|"]

    def count(cat, f):
        return sum(f(t) for t in cat.values())
    rows = [("Bảng", len(v2), len(v3)),
            ("Cột", count(v2, lambda t: len(t["columns"])), count(v3, lambda t: len(t["columns"]))),
            ("Foreign key", count(v2, lambda t: sum(k["type"] == "f" for k in t["constraints"] or [])),
             count(v3, lambda t: sum(k["type"] == "f" for k in t["constraints"] or []))),
            ("CHECK", count(v2, lambda t: sum(k["type"] == "c" for k in t["constraints"] or [])),
             count(v3, lambda t: sum(k["type"] == "c" for k in t["constraints"] or []))),
            ("UNIQUE constraint", count(v2, lambda t: sum(k["type"] == "u" for k in t["constraints"] or [])),
             count(v3, lambda t: sum(k["type"] == "u" for k in t["constraints"] or []))),
            ("Index", count(v2, lambda t: len(t["indexes"] or [])), count(v3, lambda t: len(t["indexes"] or []))),
            ("Trigger", count(v2, lambda t: len(t["triggers"] or [])), count(v3, lambda t: len(t["triggers"] or [])))]
    for name, a, b in rows:
        out.append(f"| {name} | {a} | {b} | {b - a:+d} |")
    out += ["", f"## 2. Bảng mới ({len(added)})", "", "| Bảng | Mục đích (COMMENT ON) | Số cột |", "|---|---|---|"]
    out += [f"| `{t}` | {md(v3[t]['comment'])} | {len(v3[t]['columns'])} |" for t in added]
    out += ["", f"## 3. Bảng bị xóa ({len(removed)})", "", ", ".join(f"`{t}`" for t in removed) or "Không có. v3 không xóa bảng nào (Expand → Backfill → Validate → Contract; contract phá hủy chưa thực hiện).", ""]
    out += ["## 4. Bảng thay đổi", "", "Chỉ liệt kê bảng có khác biệt. `+` thêm, `−` bỏ, `~` đổi (kiểu hoặc NULL/NOT NULL).", ""]
    changed = 0
    for t in common:
        a, b = v2[t], v3[t]
        ca = {c["name"]: c for c in a["columns"]}
        cb = {c["name"]: c for c in b["columns"]}
        lines = []
        for c in cb:
            if c not in ca:
                lines.append(f"- `+` cột `{c}` {cb[c]['type']}{' NOT NULL' if cb[c]['notnull'] else ''}")
            else:
                if ca[c]["type"] != cb[c]["type"]:
                    lines.append(f"- `~` cột `{c}`: {ca[c]['type']} → {cb[c]['type']}")
                if ca[c]["notnull"] != cb[c]["notnull"]:
                    lines.append(f"- `~` cột `{c}`: {'NOT NULL → NULL (deprecated/nullable)' if ca[c]['notnull'] else 'NULL → NOT NULL'}")
                if (ca[c]["comment"] or "") != (cb[c]["comment"] or "") and "DEPRECATED" in (cb[c]["comment"] or ""):
                    lines.append(f"- `!` cột `{c}` đánh dấu: {md(cb[c]['comment'])}")
        lines += [f"- `−` cột `{c}`" for c in ca if c not in cb]
        ka = {k["name"]: k for k in a["constraints"] or []}
        kb = {k["name"]: k for k in b["constraints"] or []}
        lines += [f"- `+` {KIND.get(kb[k]['type'], kb[k]['type'])} `{k}`: `{md(kb[k]['def'])}`" for k in kb if k not in ka]
        lines += [f"- `−` {KIND.get(ka[k]['type'], ka[k]['type'])} `{k}`" for k in ka if k not in kb]
        lines += [f"- `~` {KIND.get(kb[k]['type'], kb[k]['type'])} `{k}`: `{md(kb[k]['def'])}`" for k in kb if k in ka and ka[k]["def"] != kb[k]["def"]]
        ia = {i["name"] for i in a["indexes"] or []} - set(ka)
        ib = {i["name"] for i in b["indexes"] or []} - set(kb)
        lines += [f"- `+` index `{i}`" for i in sorted(ib - ia)]
        lines += [f"- `−` index `{i}`" for i in sorted(ia - ib)]
        ta, tb = set(a["triggers"] or []), set(b["triggers"] or [])
        lines += [f"- `+` trigger `{x}`" for x in sorted(tb - ta)]
        lines += [f"- `−` trigger `{x}`" for x in sorted(ta - tb)]
        if (a["comment"] or "") != (b["comment"] or "") and any(w in (b["comment"] or "") for w in ("DEPRECATED", "LEGACY", "P1")):
            lines.append(f"- `!` bảng đánh dấu: {md(b['comment'])}")
        if lines:
            changed += 1
            out += [f"### {t}", ""] + lines + [""]
    out.insert(out.index("## 4. Bảng thay đổi") + 1, f"\n{changed} bảng có thay đổi; {len(common) - changed} bảng giữ nguyên hoàn toàn.")
    (root / "docs/database/schema-diff-v2-v3.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"schema-diff: added={len(added)} removed={len(removed)} changed={changed} unchanged={len(common) - changed}")


if __name__ == "__main__":
    main()
