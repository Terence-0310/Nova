#!/usr/bin/env node
/**
 * Sao lưu toàn bộ database (mọi tài khoản) bằng pg_dump (định dạng custom, đã nén) rồi MÃ HÓA.
 *   npm run backup                → data/backups/nova-YYYYMMDD-HHMMSS.dump.enc (+ .hmac)
 *   npm run backup -- D:\path\x.dump.enc
 * Mã hóa bằng BACKUP_PASSPHRASE (scripts/backup-crypto.mjs); bản rõ tạm thời bị xóa ngay sau khi mã hóa.
 * Giữ lại 20 bản gần nhất trong data/backups.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { libpqUrl, loadEnv, pgTool, root } from "./pg-tools.mjs";
import { backupPassphrase, decryptFile, encryptFile } from "./backup-crypto.mjs";

loadEnv();
const pass = backupPassphrase(); // báo lỗi sớm nếu thiếu, trước khi dump
const dir = path.join(root, "data", "backups");
fs.mkdirSync(dir, { recursive: true });
const p = (n) => String(n).padStart(2, "0");
const d = new Date();
const target = process.argv[2] ?? path.join(dir, `nova-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.dump.enc`);
const tmp = `${target}.${process.pid}.plain.tmp`;

try {
  execFileSync(pgTool("pg_dump"), ["--format=custom", "--no-owner", "--no-privileges", `--file=${tmp}`, libpqUrl()], { stdio: "inherit" });
  encryptFile(tmp, target, pass);
  // Kiểm tra giải mã được và khớp từng byte trước khi xóa bản rõ
  if (!decryptFile(target, pass).equals(fs.readFileSync(tmp))) throw new Error("Kiểm tra giải mã thất bại");
} finally {
  fs.rmSync(tmp, { force: true });
}
console.log(`✔ Đã sao lưu (mã hóa): ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} KB)`);

const old = fs.readdirSync(dir).filter((f) => /^nova-\d.*\.dump\.enc$/.test(f)).sort().reverse().slice(20);
for (const f of old) for (const x of [f, `${f}.hmac`]) fs.rmSync(path.join(dir, x), { force: true });
