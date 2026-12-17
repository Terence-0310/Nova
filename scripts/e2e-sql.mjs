#!/usr/bin/env node
/** Chạy MỘT câu SQL trên database nova_e2e và in kết quả (dạng -tA). Chỉ dùng cho test E2E dựng dữ liệu. */
import { execFileSync } from "node:child_process";
import { e2eDatabaseUrl, libpqUrl, pgTool } from "./pg-tools.mjs";

const sql = process.argv[2];
if (!sql) {
  console.error("Cách dùng: node scripts/e2e-sql.mjs \"<SQL>\"");
  process.exit(2);
}
process.stdout.write(execFileSync(pgTool("psql"), [libpqUrl(e2eDatabaseUrl()), "-v", "ON_ERROR_STOP=1", "-tAqc", sql], { encoding: "utf8" }));
