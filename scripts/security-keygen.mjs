#!/usr/bin/env node
/**
 * Tạo khóa bí mật cho mã hóa.
 *   npm run security:keygen              → in ra khóa mới (không ghi file)
 *   npm run security:keygen -- --write   → thêm vào .env các khóa CÒN THIẾU (không bao giờ ghi đè khóa đã có)
 *
 * DATA_ENCRYPTION_KEY   khóa AES-256 cho dữ liệu nhạy cảm trong database
 * BACKUP_PASSPHRASE     mật khẩu mã hóa bản sao lưu (npm run backup, dịch vụ backup trong Docker)
 * Hãy lưu bản sao các khóa này NGOÀI máy chủ (trình quản lý mật khẩu). Mất khóa = không giải mã được dữ liệu/bản sao lưu.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env");
const fresh = {
  DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString("base64"),
  BACKUP_PASSPHRASE: crypto.randomBytes(32).toString("base64url"),
};

if (!process.argv.includes("--write")) {
  for (const [k, v] of Object.entries(fresh)) console.log(`${k}="${v}"`);
  process.exit(0);
}

let text = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
const hasValue = (k) => new RegExp(`^${k}\\s*=\\s*"?[^"\\s]+`, "m").test(text);
const missing = Object.entries(fresh).filter(([k]) => !hasValue(k));
if (!missing.length) {
  console.log("✔ .env đã có đủ khóa mã hóa — không thay đổi gì.");
  process.exit(0);
}
const append = [];
for (const [k, v] of missing) {
  const empty = new RegExp(`^${k}\\s*=\\s*"?"?\\s*$`, "m");
  if (empty.test(text)) text = text.replace(empty, `${k}="${v}"`); // dòng mẫu rỗng (từ .env.example) → điền vào chỗ
  else append.push(`${k}="${v}"`);
}
if (append.length) {
  text = text.replace(/\n*$/, "\n") + ["", "# Mã hóa dữ liệu nhạy cảm và bản sao lưu (npm run security:keygen). LƯU BẢN SAO NGOÀI MÁY CHỦ — mất khóa là mất dữ liệu đã mã hóa.", ...append, ""].join("\n");
}
fs.writeFileSync(envFile, text, { mode: 0o600 });
console.log(`✔ Đã thêm vào .env: ${missing.map(([k]) => k).join(", ")}. Hãy sao lưu các giá trị này vào trình quản lý mật khẩu.`);
