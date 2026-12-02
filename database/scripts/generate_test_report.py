"""Generate docs/database/test-report.md from REAL test output.

Inputs (written by scripts/test-db.ps1 and scripts/restore-db.ps1 -Verify):
  database/tests/results/pgtap-output.txt   pg_prove --verbose output
  database/tests/results/script-results.tsv migration/data checks
  database/tests/results/backup-results.tsv backup/restore verification
Test inputs/expectations are extracted from the test source files themselves.
A test that has no result line is reported as NOT RUN — never as PASS.
Usage: python -I database/scripts/generate_test_report.py <NovaRoot>
"""
import datetime
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from rules_catalog import RULES, expand, test_to_rules  # noqa: E402

PRECONDITIONS = {
    "01_schema.sql": "nova_test tạo mới, áp dụng toàn bộ migration V001–Vn bằng Flyway (cài đặt sạch).",
    "99_concurrency.sql": "Fixture + 2 kết nối dblink thật ('a','b') tới nova_test, READ COMMITTED, dữ liệu được COMMIT; dùng SKU riêng CON-* của shop-a/shop-b.",
}
DEFAULT_PRE = ("Fixture base_fixture.sql (shop-a, shop-b ACTIVE, shop-c chờ duyệt; owner/staff theo quyền; quy tắc hoa hồng mặc định 600 bps, "
               "shop-b 400 bps; 3 khách; offer SKU-1/SKU-2/SKU-P2/CON-*) + nova_sim; file chạy trong BEGIN … ROLLBACK.")
SCRIPT_TESTS = {
    "TC-MIG-003": ("Database nova_test rỗng", "flyway migrate (V001–Vn)", "Áp dụng toàn bộ migration thành công"),
    "TC-MIG-004": ("Schema đã migrate", "flyway validate", "Checksum và thứ tự khớp"),
    "TC-MIG-005": ("Schema đã ở phiên bản mới nhất", "flyway migrate lần 2", "Không áp dụng gì thêm (idempotent)"),
    "TC-MIG-006": ("Bản sao migrations, V001 bị sửa 1 dòng", "flyway validate trên bản sửa", "Báo checksum mismatch, không chạy"),
    "TC-MIG-007": ("Bản sao migrations + V900 lỗi (CREATE TABLE rồi chia cho 0)", "flyway migrate", "Thất bại; bảng tạm không tồn tại, history không có V900"),
    "TC-DAT-001": ("Sau khi chạy toàn bộ test kể cả concurrency", "consistency_checks.sql trên nova_test", "0 vi phạm"),
    "TC-DAT-002": ("nova_dev đã seed dữ liệu demo marketplace", "consistency_checks.sql trên nova_dev", "0 vi phạm"),
    "TC-DAT-003": ("nova_dev đã seed", "Đếm seller/shop/sản phẩm/listing variant/đơn nhiều shop/hoa hồng/ledger/kỳ/chi trả/đổi trả/ticket",
                   "Đạt khối lượng yêu cầu của blueprint v3 mục 27"),
    "TC-UPG-001": ("Bản sao dump v2 (V018) khôi phục vào nova_upgrade_check", "flyway migrate tới bản mới nhất", "Áp dụng thành công, kiểm tra backfill V027 không lỗi"),
    "TC-UPG-002": ("Ảnh chụp 18 chỉ số trước nâng cấp", "So sánh sau nâng cấp", "Đơn, dòng đơn (hash snapshot), thanh toán, hoàn tiền, tồn, lịch sử, vận đơn, bảo hành, đổi trả, user giữ nguyên"),
    "TC-UPG-003": ("Sau nâng cấp", "Đếm đơn v2 và đơn con", "Mỗi đơn v2 có đúng một đơn con cùng trạng thái/tổng tiền"),
    "TC-UPG-004": ("Sau nâng cấp", "Đếm hoa hồng/ledger/kỳ đối soát", "0 (không tạo số liệu tài chính lịch sử)"),
    "TC-UPG-005": ("Sau nâng cấp", "Kiểm tra shop legacy", "1 shop do nền tảng vận hành, không tạo tài khoản/hồ sơ/thành viên giả"),
    "TC-UPG-006": ("Sau nâng cấp", "consistency_checks.sql", "0 vi phạm"),
    "TC-UPG-007": ("Sau nâng cấp", "flyway validate", "Hợp lệ"),
    "TC-BAK-001": ("File .dump + .sha256 do backup-db.ps1 tạo", "So sánh SHA-256", "Khớp"),
    "TC-BAK-002": ("nova_restore_check được tạo lại rỗng", "pg_restore --single-transaction --exit-on-error", "Exit 0"),
    "TC-BAK-003": ("Đã khôi phục", "So số dòng từng bảng nguồn vs đích", "Giống hệt nhau ở mọi bảng"),
    "TC-BAK-004": ("Đã khôi phục", "consistency_checks.sql trên bản khôi phục", "0 vi phạm"),
    "TC-BAK-005": ("Đã khôi phục", "flyway validate trên bản khôi phục", "Hợp lệ"),
    "TC-BAK-006": ("Đã khôi phục", "Kiểm tra quyền nova_app trên bản khôi phục", "Quyền least-privilege còn nguyên"),
}


GROUP_ORDER = ["SCH", "MIG", "UPG", "ISO", "ONB", "CAT", "MOD", "CHK", "IDM", "INV", "FUL", "SNP", "PAY", "FIN", "CARE",
               "FIT", "PCK", "IAM", "REV", "AUD", "SEC", "CON", "DAT", "BAK"]


def md(text):
    return str(text).replace("|", "\\|").replace("\n", " ").strip()


def short_sql(sql, limit=260):
    sql = re.sub(r"\s+", " ", sql).strip()
    return sql if len(sql) <= limit else sql[:limit] + " …"


def extract_sources(test_dir):
    """Map TC id -> (file, input, expected) by parsing each assertion statement."""
    info = {}
    for path in sorted(test_dir.glob("*.sql")):
        text = path.read_text(encoding="utf-8")
        statements = re.split(r";\s*\n(?=SELECT |-- |INSERT |UPDATE |\n)", text)
        for stmt in statements:
            m = re.search(r"'(TC-[A-Z]+-\d{3}):", stmt)
            if not m:
                continue
            tc = m.group(1)
            dollar = re.findall(r"\$\$(.*?)\$\$", stmt, flags=re.S)
            if "throws_constraint" in stmt:
                con = re.findall(r"'([a-z_]+)',\s*'TC-", stmt)
                expected = f"Bị từ chối bởi constraint `{con[-1]}`" if con else "Bị từ chối"
            elif "try_as" in stmt:
                role = re.search(r"try_as\('([a-z_]+)'", stmt).group(1)
                code = re.search(r"\),\s*'([A-Z0-9]+)'", stmt)
                expected = f"Chạy với role `{role}` → SQLSTATE `{code.group(1) if code else '?'}`"
            elif "matches(" in stmt:
                expected = "Phiên B nhận lỗi chứa `" + re.findall(r"'([a-z_]+_ck)'", stmt)[0] + "`" if re.findall(r"'([a-z_]+_ck)'", stmt) else "Khớp mẫu"
            else:
                arr = re.search(r"\),\s*(ARRAY\[[^\]]*\][^,]*|'[^']*'|-?\d+[^,]*),\s*'TC-", stmt)
                expected = f"Giá trị = `{md(arr.group(1))}`" if arr else "Điều kiện đúng (ok)"
            inp = " ; ".join(short_sql(d) for d in dollar) if dollar else short_sql(stmt.split("'TC-")[0])
            info[tc] = (path.name, inp, expected)
    return info


def parse_tap(path):
    results, current = {}, None
    if not path.exists():
        return results, ""
    lines = path.read_text(encoding="utf-8-sig", errors="replace").splitlines()
    for i, line in enumerate(lines):
        f = re.search(r"/nova/database/tests/(\S+\.sql)", line)
        if f:
            current = f.group(1)
        m = re.match(r"^(not ok|ok) \d+ - (TC-[A-Z]+-\d{3}): (.*)$", line)
        if m:
            diag = []
            j = i + 1
            while j < len(lines) and lines[j].startswith("#"):
                diag.append(lines[j].lstrip("# ").strip())
                j += 1
            results[m.group(2)] = ("PASS" if m.group(1) == "ok" else "FAIL", m.group(3), current, " ".join(diag))
    summary = next((l for l in lines if l.startswith("Files=")), "")
    return results, summary


def parse_tsv(path):
    out = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines()[1:]:
            parts = line.split("\t")
            if len(parts) >= 3:
                out[parts[0]] = (parts[1], parts[2])
    return out


def main():
    root = pathlib.Path(sys.argv[1])
    res_dir = root / "database/tests/results"
    tap, summary = parse_tap(res_dir / "pgtap-output.txt")
    scripts = parse_tsv(res_dir / "script-results.tsv")
    scripts.update(parse_tsv(res_dir / "backup-results.tsv"))
    scripts.update(parse_tsv(res_dir / "upgrade-results.tsv"))
    sources = extract_sources(root / "database/tests")
    rule_map = test_to_rules()

    all_ids = sorted(set(tap) | set(scripts) | set(sources) | set(SCRIPT_TESTS) | set(rule_map),
                     key=lambda s: (GROUP_ORDER.index(s.split("-")[1]) if s.split("-")[1] in GROUP_ORDER else 99,
                                    s.split("-")[1], int(s.split("-")[2])))
    rows, counts = [], {"PASS": 0, "FAIL": 0, "NOT RUN": 0}
    for tc in all_ids:
        if tc in tap:
            status, title, file, diag = tap[tc]
            src = sources.get(tc, (file, "", ""))
            pre = PRECONDITIONS.get(file, DEFAULT_PRE)
            execution = f"pg_prove `{file}`"
            actual = ("Đạt" if status == "PASS" else "Không đạt: " + diag) if status == "PASS" else "Không đạt: " + md(diag)
            inp, expected = src[1], src[2]
        elif tc in scripts:
            status, actual = scripts[tc]
            pre, inp, expected = SCRIPT_TESTS.get(tc, ("", "", ""))
            title = expected
            execution = {"BAK": "scripts/restore-db.ps1 -Verify", "UPG": "scripts/upgrade-check.ps1"}.get(tc.split("-")[1], "scripts/test-db.ps1")
        else:
            status, title, pre, inp, expected, execution = "NOT RUN", "", "", "", "", ""
            actual = "Không có kết quả chạy thực tế"
        counts[status] = counts.get(status, 0) + 1
        rows.append((tc, ", ".join(rule_map.get(tc, ["—"])), title, pre, inp, execution, expected, actual, status))

    covered = {r for tc, *_, s in rows if s == "PASS" for r in rule_map.get(tc, [])}
    uncovered = [r[0] for r in RULES if r[0] not in covered]
    now = datetime.datetime.now().strftime("%d.%m.%Y %H:%M")
    by_group = {}
    for row in rows:
        g = row[0].split("-")[1]
        by_group.setdefault(g, {"PASS": 0, "FAIL": 0, "NOT RUN": 0})
        by_group[g][row[-1]] += 1

    out = [
        "# Báo cáo kiểm thử database — Nova v3.0 Marketplace",
        "",
        f"> Tệp này được **sinh tự động** bởi `database/scripts/generate_test_report.py` từ kết quả chạy thật (lần sinh: {now}).",
        "> Không chỉnh tay. Muốn cập nhật: chạy `scripts/test-db.ps1`, `scripts/upgrade-check.ps1 -File <dump v2>` và `scripts/restore-db.ps1 -File <dump> -Verify`.",
        "> Phạm vi: kiểm thử ở tầng database. **API authorization (Spring Security, Phase 02) chưa tồn tại nên chưa được kiểm thử.**",
        "",
        "## 1. Tổng quan",
        "",
        "| Chỉ số | Giá trị |",
        "|---|---|",
        f"| Tổng số test case | **{len(rows)}** |",
        f"| PASS | **{counts['PASS']}** |",
        f"| FAIL | **{counts['FAIL']}** |",
        f"| NOT RUN | **{counts['NOT RUN']}** |",
        f"| pg_prove | `{summary or 'không có output'}` |",
        f"| Quy tắc nghiệp vụ có ít nhất 1 test PASS | {len(RULES) - len(uncovered)} / {len(RULES)} |",
        "",
        "Công cụ: pgTAP 1.3.4 + pg_prove 3.37 trên PostgreSQL 18.7 (container `nova-postgres`). Các test concurrency dùng **2 kết nối dblink thật**. Mỗi kịch bản kiểm tra trước rằng phiên B **đang bị chặn bởi khóa** (`pg_stat_activity.wait_event_type = 'Lock'`), sau đó mới commit phiên A.",
        "",
        "| Nhóm | PASS | FAIL | NOT RUN |",
        "|---|---|---|---|",
    ]
    names = {"SCH": "Schema & index validation", "MIG": "Migration & fresh install", "UPG": "Upgrade v2 → v3 (bản sao)",
             "ISO": "BR-01 Store isolation", "ONB": "BR-01 Seller onboarding", "CAT": "BR-02 Catalog integrity", "MOD": "BR-02 Moderation",
             "CHK": "BR-03 Atomic checkout", "IDM": "BR-04 Idempotency", "INV": "BR-05 Inventory", "FUL": "BR-06 Independent fulfillment",
             "SNP": "BR-07 Snapshot", "PAY": "BR-08 Payment allocation", "FIN": "BR-09 Commission, ledger, settlement",
             "CARE": "BR-10 Nova Care", "FIT": "Nova Fit", "PCK": "Nova Picks", "IAM": "Identity", "REV": "Reviews", "AUD": "Audit",
             "SEC": "Database privileges", "CON": "Concurrency & deadlock (đa phiên thật)", "DAT": "Data / seed consistency",
             "BAK": "Backup & restore"}
    for g, c in by_group.items():
        out.append(f"| {names.get(g, g)} (TC-{g}) | {c['PASS']} | {c['FAIL']} | {c['NOT RUN']} |")
    if uncovered:
        out += ["", "**Quy tắc chưa có test PASS:** " + ", ".join(uncovered)]
    out += ["", "## 2. Chi tiết test case", "",
            "Cột *Input* là câu lệnh SQL thực tế trong file test (rút gọn). *Expected* lấy từ assertion. *Actual* lấy từ output của pg_prove/script.",
            "",
            "| Test Case ID | Business Rule | Mô tả | Preconditions | Input | Execution | Expected Result | Actual Result | Status |",
            "|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        out.append("| " + " | ".join(md(x) if i not in (4,) else md(f"`{x}`" if x else "") for i, x in enumerate(r)) + " |")
    (root / "docs/database/test-report.md").write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"test-report.md: {len(rows)} cases, PASS={counts['PASS']} FAIL={counts['FAIL']} NOT RUN={counts['NOT RUN']}, uncovered rules={uncovered}")


if __name__ == "__main__":
    main()
