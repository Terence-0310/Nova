import crypto from "node:crypto";

/**
 * Xác thực hai lớp bằng mã TOTP (RFC 6238, HMAC-SHA1, 6 chữ số, bước 30 giây) – tương thích Google Authenticator,
 * Microsoft Authenticator, 1Password, Bitwarden… Logic thuần, có unit test với bộ vector chuẩn của RFC.
 */

export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;
/** Chấp nhận lệch ±1 bước (±30 giây) vì đồng hồ điện thoại và máy chủ không khớp tuyệt đối. */
const WINDOW = 1;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("Bí mật base32 không hợp lệ.");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Bí mật mới: 20 byte ngẫu nhiên (160 bit, như RFC 4226 khuyến nghị) dạng base32. */
export function newTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export const stepAt = (timeMs: number) => Math.floor(timeMs / 1000 / TOTP_PERIOD);

/** Mã HOTP (RFC 4226) cho một bộ đếm. `algo` để chạy vector thử của RFC 6238 (SHA-256/512). */
export function hotp(secret: Buffer, counter: number, digits = TOTP_DIGITS, algo: "sha1" | "sha256" | "sha512" = "sha1"): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac(algo, secret).update(msg).digest();
  const off = h[h.length - 1] & 0x0f;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export function totp(secretB32: string, timeMs = Date.now()): string {
  return hotp(base32Decode(secretB32), stepAt(timeMs));
}

/**
 * Kiểm tra mã người dùng nhập. Trả về bước thời gian khớp (để lưu, chặn dùng lại), hoặc null.
 * `lastStep`: bước đã dùng gần nhất – mã thuộc bước đó hoặc cũ hơn bị từ chối (chống phát lại mã bị nhìn trộm).
 */
export function verifyTotp(secretB32: string, code: string, opts: { now?: number; lastStep?: number | null } = {}): number | null {
  const c = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const secret = base32Decode(secretB32);
  const cur = stepAt(opts.now ?? Date.now());
  for (let d = -WINDOW; d <= WINDOW; d++) {
    const step = cur + d;
    if (opts.lastStep != null && step <= opts.lastStep) continue;
    const expected = hotp(secret, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(c))) return step;
  }
  return null;
}

/** URI để ứng dụng Authenticator quét (QR) – định dạng Key Uri của Google Authenticator. */
export function otpauthUri(secretB32: string, account: string, issuer = "Nova Academy"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const q = new URLSearchParams({ secret: secretB32, issuer, algorithm: "SHA1", digits: String(TOTP_DIGITS), period: String(TOTP_PERIOD) });
  return `otpauth://totp/${label}?${q.toString()}`;
}

// ───────────── Mã khôi phục ─────────────

const RC_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // bỏ ký tự dễ nhầm (0/o, 1/l/i)

/** 10 mã khôi phục dạng "xxxxx-xxxxx" (~49 bit mỗi mã), mỗi mã dùng một lần. */
export function newRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from(crypto.randomBytes(10), (b) => RC_ALPHABET[b % RC_ALPHABET.length]);
    return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
  });
}

/** Chuẩn hóa mã khôi phục người dùng gõ (bỏ khoảng trắng/gạch, chữ thường) rồi băm SHA-256 để lưu/so. */
export function recoveryCodeHash(code: string): string | null {
  const c = String(code ?? "").toLowerCase().replace(/[\s-]/g, "");
  if (c.length !== 10 || [...c].some((ch) => !RC_ALPHABET.includes(ch))) return null;
  return crypto.createHash("sha256").update(c).digest("hex");
}

export const looksLikeTotp = (code: string) => /^\d{6}$/.test(String(code ?? "").replace(/\s/g, ""));
