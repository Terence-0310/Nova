#!/usr/bin/env node
/**
 * Khôi phục database từ bản sao lưu. GHI ĐÈ toàn bộ dữ liệu hiện tại.
 *   npm run restore -- latest                 → bản mới nhất trong data/backups
 *   npm run restore -- <file.dump.enc|file.dump>
 * Bản .enc được kiểm tra HMAC rồi giải mã bằng BACKUP_PASSPHRASE (bản rõ tạm thời bị xóa ngay sau khi khôi phục).
 * Nên tắt app trước khi khôi phục.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { libpqUrl, loadEnv, pgTool, root } from "./pg-tools.mjs";
import { decryptFile } from "./backup-crypto.mjs";

loadEnv();
const dir = path.join(root, "data", "backups");
const isBackup = (f) => f.endsWith(".dump.enc") || f.endsWith(".dump");
const arg = process.argv[2];
if (!arg) {
  const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter(isBackup).sort().reverse() : [];
  console.log("Cách dùng: npm run restore -- latest | <file.dump.enc>\n\nCác bản sao lưu:\n" + (list.map((f) => "  " + f).join("\n") || "  (chưa có)"));
  process.exit(1);
}
let file = arg;
if (arg === "latest") {
  const latest = fs.readdirSync(dir).filter((f) => f.endsWith(".dump.enc")).sort().reverse()[0];
  if (!latest) throw new Error("Chưa có bản sao lưu mã hóa nào trong data/backups");
  file = path.join(dir, latest);
} else if (!fs.existsSync(file) && fs.existsSync(path.join(dir, file))) file = path.join(dir, file);
if (!fs.existsSync(file)) throw new Error(`Không thấy file ${file}`);

console.log(`› Khôi phục từ ${file}`);
let source = file;
const tmp = `${file}.${process.pid}.plain.tmp`;
try {
  if (file.endsWith(".enc")) {
    fs.writeFileSync(tmp, decryptFile(file), { mode: 0o600 });
    source = tmp;
  }
  execFileSync(pgTool("pg_restore"), ["--clean", "--if-exists", "--no-owner", "--no-privileges", "--single-transaction", `--dbname=${libpqUrl()}`, source], { stdio: "inherit" });
} finally {
  fs.rmSync(tmp, { force: true });
}
console.log("✔ Khôi phục xong. Khởi động lại app.");
