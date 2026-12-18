#!/usr/bin/env node
/**
 * Thiết lập Nova Academy lần đầu trên máy dev:
 *   npm run setup          → PostgreSQL local (nếu .env chưa trỏ DB khác) + migrate + nội dung
 *   npm run setup:demo     → như trên + tài khoản demo có sẵn dữ liệu học
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const demo = process.argv.includes("--demo");
const run = (cmd) => {
  console.log(`\n› ${cmd}`);
  execSync(cmd, { stdio: "inherit", cwd: root, shell: true });
};

const envPath = path.join(root, ".env");
if (!fs.existsSync(envPath)) {
  fs.copyFileSync(path.join(root, ".env.example"), envPath);
  console.log("✔ Tạo file .env từ .env.example");
}
const env = fs.readFileSync(envPath, "utf8");
const url = /^DATABASE_URL\s*=\s*"?([^"\n]*)"?/m.exec(env)?.[1] ?? "";
// .env vẫn là giá trị mẫu (hoặc SQLite cũ) → tự dựng PostgreSQL local
if (!url.startsWith("postgres") || url.includes("nova:matkhau@")) run("node scripts/db-local.mjs");
else if (/@localhost:5433\//.test(url) && fs.existsSync(path.join(root, "data", "pg"))) run("node scripts/db-local.mjs"); // bật lại cụm local nếu đang tắt

fs.mkdirSync(path.join(root, "data", "backups"), { recursive: true });
run("node scripts/security-keygen.mjs --write"); // khóa mã hóa dữ liệu nhạy cảm + bản sao lưu (chỉ thêm khóa còn thiếu)
run("npx prisma generate");
run("npx prisma migrate deploy");
run(`npx tsx prisma/seed.ts${demo ? " --demo" : ""}`);
run("npx tsx scripts/encrypt-at-rest.ts");

console.log(`
✅ Xong! Chạy app:  npm run dev  →  http://localhost:3000
   Mở trang, bấm "Đăng ký" để tạo tài khoản (tài khoản đầu tiên là quản trị viên).${demo ? "\n   Tài khoản demo: demo@nova.academy / NovaDemo2026" : ""}
`);
