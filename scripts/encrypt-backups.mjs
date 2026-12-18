#!/usr/bin/env node
/**
 * Mã hóa các bản sao lưu cũ còn ở dạng rõ (*.dump) trong data/backups → *.dump.enc + .hmac,
 * kiểm tra giải mã khớp từng byte rồi mới xóa bản rõ.
 *   npm run backup:encrypt-old
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnv, root } from "./pg-tools.mjs";
import { backupPassphrase, decryptFile, encryptFile } from "./backup-crypto.mjs";

loadEnv();
const pass = backupPassphrase();
const dir = path.join(root, "data", "backups");
const plain = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".dump")) : [];
let done = 0;
for (const f of plain) {
  const src = path.join(dir, f);
  const out = `${src}.enc`;
  if (fs.existsSync(out)) throw new Error(`${out} đã tồn tại — kiểm tra thủ công trước.`);
  encryptFile(src, out, pass);
  if (!decryptFile(out, pass).equals(fs.readFileSync(src))) throw new Error(`Kiểm tra giải mã ${f} thất bại — giữ nguyên bản rõ.`);
  fs.utimesSync(out, fs.statSync(src).atime, fs.statSync(src).mtime); // giữ thời điểm sao lưu gốc
  fs.rmSync(src);
  done++;
}
console.log(`✔ Đã mã hóa ${done} bản sao lưu cũ trong data/backups${done ? " (bản rõ đã xóa sau khi kiểm tra)" : ""}.`);
