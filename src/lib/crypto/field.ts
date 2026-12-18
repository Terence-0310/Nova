/**
 * Mã hóa dữ liệu nhạy cảm khi lưu (encryption at rest) bằng AES-256-GCM.
 *
 * Khóa: biến môi trường DATA_ENCRYPTION_KEY (32 byte, base64). Tạo: `npm run security:keygen`.
 * Xoay khóa: đặt khóa mới vào DATA_ENCRYPTION_KEY, chuyển khóa cũ sang DATA_ENCRYPTION_KEYS_OLD (phân cách bằng dấu phẩy)
 * rồi chạy `npm run security:encrypt` để mã hóa lại bằng khóa mới.
 * MẤT KHÓA = MẤT DỮ LIỆU ĐÃ MÃ HÓA. Lưu một bản sao khóa ngoài máy chủ (trình quản lý mật khẩu).
 *
 * Định dạng: "enc:v1:<kid>:<iv>:<ciphertext>:<tag>" (base64url). kid = 8 ký tự đầu sha256(khóa) để biết dùng khóa nào.
 * `aad` (ngữ cảnh, ví dụ "PushSubscription.auth") được gắn vào thẻ xác thực: bản mã của cột này chép sang cột khác sẽ không giải được.
 */
import crypto from "node:crypto";

const PREFIX = "enc:v1:";

type Key = { kid: string; key: Buffer };

function parseKey(b64: string): Key {
  const key = Buffer.from(b64.trim(), "base64");
  if (key.length !== 32) throw new Error("Khóa mã hóa phải là 32 byte dạng base64 (tạo bằng npm run security:keygen).");
  return { kid: crypto.createHash("sha256").update(key).digest("hex").slice(0, 8), key };
}

let cache: { raw: string; current: Key | null; all: Map<string, Key> } | null = null;

function keys() {
  const raw = `${process.env.DATA_ENCRYPTION_KEY ?? ""}|${process.env.DATA_ENCRYPTION_KEYS_OLD ?? ""}`;
  if (cache?.raw === raw) return cache;
  const current = process.env.DATA_ENCRYPTION_KEY ? parseKey(process.env.DATA_ENCRYPTION_KEY) : null;
  const all = new Map<string, Key>();
  if (current) all.set(current.kid, current);
  for (const k of (process.env.DATA_ENCRYPTION_KEYS_OLD ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
    const parsed = parseKey(k);
    if (!all.has(parsed.kid)) all.set(parsed.kid, parsed);
  }
  cache = { raw, current, all };
  return cache;
}

/** Có cấu hình khóa chưa (dùng để kiểm tra khi khởi động). */
export function encryptionConfigured() {
  return keys().current !== null;
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/** Mã hóa một chuỗi. Không có khóa → báo lỗi (không bao giờ lặng lẽ lưu bản rõ). */
export function encryptField(plain: string, aad: string): string {
  const k = keys().current;
  if (!k) throw new Error("Chưa cấu hình DATA_ENCRYPTION_KEY — không thể lưu dữ liệu nhạy cảm.");
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k.key, iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `${PREFIX}${k.kid}:${iv.toString("base64url")}:${ct.toString("base64url")}:${c.getAuthTag().toString("base64url")}`;
}

/**
 * Giải mã. Giá trị chưa mã hóa (dữ liệu cũ trước khi bật mã hóa) được trả nguyên — `npm run security:encrypt` sẽ mã hóa chúng.
 * Bản mã bị sửa / sai ngữ cảnh / không có khóa → báo lỗi.
 */
export function decryptField(value: string, aad: string): string {
  if (!isEncrypted(value)) return value;
  const [kid, ivB64, ctB64, tagB64] = value.slice(PREFIX.length).split(":");
  const k = keys().all.get(kid);
  if (!k) throw new Error(`Không có khóa giải mã cho dữ liệu (kid ${kid}). Kiểm tra DATA_ENCRYPTION_KEY / DATA_ENCRYPTION_KEYS_OLD.`);
  const d = crypto.createDecipheriv("aes-256-gcm", k.key, Buffer.from(ivB64, "base64url"));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ctB64, "base64url")), d.final()]).toString("utf8");
}

/** Bản mã này có cần mã hóa lại không (chưa mã hóa, hoặc mã hóa bằng khóa cũ). */
export function needsReencrypt(value: string): boolean {
  if (!isEncrypted(value)) return true;
  const kid = value.slice(PREFIX.length).split(":")[0];
  return kid !== keys().current?.kid;
}
