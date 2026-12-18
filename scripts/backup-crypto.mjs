/**
 * Mã hóa bản sao lưu — tương thích với lệnh OpenSSL mà dịch vụ backup trong Docker dùng:
 *   openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -salt -pass env:BACKUP_PASSPHRASE
 * File <x>.dump.enc = "Salted__" + salt(8) + bản mã. Kèm <x>.dump.enc.hmac = HMAC-SHA256(passphrase, file .enc) dạng hex
 * (encrypt-then-MAC: phát hiện file bị sửa hoặc sai mật khẩu TRƯỚC khi giải mã).
 *
 * Giải mã thủ công không cần Node:
 *   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass env:BACKUP_PASSPHRASE -in x.dump.enc -out x.dump
 */
import crypto from "node:crypto";
import fs from "node:fs";

export const ITER = 600_000;

export function backupPassphrase() {
  const p = process.env.BACKUP_PASSPHRASE;
  if (!p || p.length < 16) throw new Error("Chưa có BACKUP_PASSPHRASE (≥ 16 ký tự) trong .env — tạo bằng: npm run security:keygen -- --write");
  return p;
}

const derive = (pass, salt) => {
  const kiv = crypto.pbkdf2Sync(pass, salt, ITER, 48, "sha256");
  return { key: kiv.subarray(0, 32), iv: kiv.subarray(32, 48) };
};

export const hmacOf = (pass, buf) => crypto.createHmac("sha256", pass).update(buf).digest("hex");

/** Mã hóa file plain → out (.enc) và ghi out.hmac. */
export function encryptFile(plainPath, outPath, pass = backupPassphrase()) {
  const salt = crypto.randomBytes(8);
  const { key, iv } = derive(pass, salt);
  const c = crypto.createCipheriv("aes-256-cbc", key, iv);
  const enc = Buffer.concat([Buffer.from("Salted__"), salt, c.update(fs.readFileSync(plainPath)), c.final()]);
  fs.writeFileSync(outPath, enc);
  fs.writeFileSync(`${outPath}.hmac`, hmacOf(pass, enc) + "\n");
}

/** Kiểm tra HMAC rồi giải mã .enc → trả Buffer bản rõ. */
export function decryptFile(encPath, pass = backupPassphrase()) {
  const enc = fs.readFileSync(encPath);
  const macFile = `${encPath}.hmac`;
  if (!fs.existsSync(macFile)) throw new Error(`Thiếu ${macFile} — không xác minh được bản sao lưu.`);
  const expected = Buffer.from(fs.readFileSync(macFile, "utf8").trim().split(/\s/)[0], "hex");
  const actual = Buffer.from(hmacOf(pass, enc), "hex");
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new Error("HMAC không khớp: sai BACKUP_PASSPHRASE hoặc file sao lưu đã bị sửa/hỏng.");
  }
  if (enc.subarray(0, 8).toString() !== "Salted__") throw new Error("File không đúng định dạng mã hóa của Nova.");
  const { key, iv } = derive(pass, enc.subarray(8, 16));
  const d = crypto.createDecipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([d.update(enc.subarray(16)), d.final()]);
}
