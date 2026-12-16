#!/usr/bin/env node
/**
 * Khôi phục database từ bản pg_dump. GHI ĐÈ toàn bộ dữ liệu hiện tại.
 *   npm run restore -- latest            → bản mới nhất trong data/backups
 *   npm run restore -- <file.dump>
 * Nên tắt app trước khi khôi phục.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { libpqUrl, pgTool, root } from "./pg-tools.mjs";

const dir = path.join(root, "data", "backups");
const arg = process.argv[2];
if (!arg) {
  const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".dump")).sort().reverse() : [];
  console.log("Cách dùng: npm run restore -- latest | <file.dump>\n\nCác bản sao lưu:\n" + (list.map((f) => "  " + f).join("\n") || "  (chưa có)"));
  process.exit(1);
}
let file = arg;
if (arg === "latest") {
  const latest = fs.readdirSync(dir).filter((f) => f.endsWith(".dump")).sort().reverse()[0];
  if (!latest) throw new Error("Chưa có bản sao lưu nào trong data/backups");
  file = path.join(dir, latest);
} else if (!fs.existsSync(file) && fs.existsSync(path.join(dir, file))) file = path.join(dir, file);
if (!fs.existsSync(file)) throw new Error(`Không thấy file ${file}`);

console.log(`› Khôi phục từ ${file}`);
execFileSync(pgTool("pg_restore"), ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--single-transaction", `--dbname=${libpqUrl()}`, file], { stdio: "inherit" });
console.log("✔ Khôi phục xong. Khởi động lại app.");
