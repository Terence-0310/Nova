"""Run the business queries (database/queries/business_queries.sql) with EXPLAIN ANALYZE.

Usage:  python -I database/scripts/run_queries.py <NovaRoot> <database> [runs]
Writes database/tests/results/perf_<database>.json (raw measurements). The report
generator turns it into docs/database/performance-report.md. Values are measured,
never estimated: every number comes from PostgreSQL's own EXPLAIN ANALYZE output.
"""
import json
import pathlib
import re
import statistics
import subprocess
import sys

CONTAINER = "nova-postgres"


def psql(database, sql, variables=None, json_out=False):
    args = ["docker", "exec", "-i", CONTAINER, "psql", "-X", "-q", "-At", "-U", "postgres", "-d", database,
            "-v", "ON_ERROR_STOP=1"]
    for key, value in (variables or {}).items():
        args += ["-v", f"{key}={value}"]
    args += ["-f", "-"]
    res = subprocess.run(args, input=sql.encode("utf-8"), capture_output=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", "replace"))
    return res.stdout.decode("utf-8", "replace")


def pick_variables(database):
    q = """
    SELECT json_build_object(
      'user_id',     (SELECT user_id FROM nova.orders GROUP BY user_id ORDER BY count(*) DESC, user_id LIMIT 1),
      'device_id',   (SELECT device_model_id FROM nova.variant_compatibilities GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1),
      'store_id',    (SELECT store_id FROM nova.seller_orders GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1),
      'variant_id',  (SELECT product_variant_id FROM nova.listing_variants GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1),
      'rows_orders', (SELECT count(*) FROM nova.orders),
      'rows_seller_orders', (SELECT count(*) FROM nova.seller_orders),
      'rows_items',  (SELECT count(*) FROM nova.order_items),
      'rows_products', (SELECT count(*) FROM nova.products),
      'rows_listing_variants', (SELECT count(*) FROM nova.listing_variants),
      'rows_ledger', (SELECT count(*) FROM nova.seller_ledger_entries),
      'rows_compat', (SELECT count(*) FROM nova.variant_compatibilities),
      'rows_users',  (SELECT count(*) FROM nova.users));
    """
    meta = json.loads(psql(database, q).strip())
    variables = {k: meta[k] for k in ("user_id", "device_id", "store_id", "variant_id")}
    variables.update({"search": "'ban phim'", "days": 90})
    sizes = {k[5:]: v for k, v in meta.items() if k.startswith("rows_")}
    return variables, sizes


def walk(node, acc):
    acc.append(node)
    for child in node.get("Plans", []):
        walk(child, acc)
    return acc


def main():
    root = pathlib.Path(sys.argv[1])
    database = sys.argv[2]
    runs = int(sys.argv[3]) if len(sys.argv) > 3 else 5
    text = (root / "database/queries/business_queries.sql").read_text(encoding="utf-8")
    blocks = re.split(r"^-- name: ", text, flags=re.M)[1:]
    variables, sizes = pick_variables(database)
    # psql needs quoted text variables written as :'search'; we pass the raw value
    variables["search"] = "ban phim"
    version = psql(database, "SELECT version();").strip()
    results = []
    for block in blocks:
        header, _, body = block.partition("\n")
        qid, _, title = header.partition(" | ")
        sql = body.strip().rstrip(";")
        times, plan = [], None
        for _ in range(runs):
            out = psql(database, f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql};", variables)
            data = json.loads(out)[0]
            times.append(data["Execution Time"])
            plan = data
        nodes = walk(plan["Plan"], [])
        indexes = sorted({n["Index Name"] for n in nodes if "Index Name" in n})
        seq = sorted({f'{n["Relation Name"]}({int(n.get("Actual Rows", 0) * n.get("Actual Loops", 1))})'
                      for n in nodes if n["Node Type"] == "Seq Scan"})
        results.append({
            "id": qid.strip(), "title": title.strip(), "runs": runs,
            "median_ms": round(statistics.median(times), 3), "min_ms": round(min(times), 3), "max_ms": round(max(times), 3),
            "planning_ms": round(plan["Planning Time"], 3),
            "rows": plan["Plan"].get("Actual Rows"),
            "indexes": indexes, "seq_scans": seq,
            "shared_hit": plan["Plan"].get("Shared Hit Blocks"), "shared_read": plan["Plan"].get("Shared Read Blocks"),
        })
        print(f'{qid.strip():4} {statistics.median(times):10.3f} ms  idx={",".join(indexes) or "-"}  seq={",".join(seq) or "-"}')
    out_dir = root / "database/tests/results"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"perf_{database}.json").write_text(json.dumps(
        {"database": database, "server": version, "variables": variables, "sizes": sizes, "results": results},
        ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
