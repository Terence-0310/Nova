import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { decryptField, encryptField, encryptionConfigured, isEncrypted, needsReencrypt } from "@/lib/crypto/field";

const k1 = crypto.randomBytes(32).toString("base64");
const k2 = crypto.randomBytes(32).toString("base64");
const saved = { key: process.env.DATA_ENCRYPTION_KEY, old: process.env.DATA_ENCRYPTION_KEYS_OLD };

function useKeys(current?: string, old?: string) {
  if (current === undefined) delete process.env.DATA_ENCRYPTION_KEY;
  else process.env.DATA_ENCRYPTION_KEY = current;
  if (old === undefined) delete process.env.DATA_ENCRYPTION_KEYS_OLD;
  else process.env.DATA_ENCRYPTION_KEYS_OLD = old;
}

afterEach(() => useKeys(saved.key, saved.old));

describe("mã hóa trường dữ liệu (AES-256-GCM)", () => {
  it("mã hóa rồi giải mã ra đúng bản rõ; mỗi lần mã hóa cho bản mã khác nhau", () => {
    useKeys(k1);
    const a = encryptField("203.0.113.7", "AuthSession.ip");
    const b = encryptField("203.0.113.7", "AuthSession.ip");
    expect(isEncrypted(a)).toBe(true);
    expect(a).not.toContain("203.0.113.7");
    expect(a).not.toBe(b);
    expect(decryptField(a, "AuthSession.ip")).toBe("203.0.113.7");
  });

  it("bản mã chép sang cột khác (sai ngữ cảnh) hoặc bị sửa thì không giải mã được", () => {
    useKeys(k1);
    const a = encryptField("bí mật", "PushSubscription.auth");
    expect(() => decryptField(a, "PushSubscription.p256dh")).toThrow();
    const parts = a.split(":");
    parts[4] = Buffer.from("x" + Buffer.from(parts[4], "base64url").toString("latin1"), "latin1").toString("base64url");
    expect(() => decryptField(parts.join(":"), "PushSubscription.auth")).toThrow();
  });

  it("dữ liệu cũ chưa mã hóa được trả nguyên và được đánh dấu cần mã hóa", () => {
    useKeys(k1);
    expect(decryptField("Mozilla/5.0", "AuthSession.userAgent")).toBe("Mozilla/5.0");
    expect(needsReencrypt("Mozilla/5.0")).toBe(true);
    expect(needsReencrypt(encryptField("x", "a"))).toBe(false);
  });

  it("xoay khóa: dữ liệu của khóa cũ vẫn đọc được qua DATA_ENCRYPTION_KEYS_OLD và cần mã hóa lại", () => {
    useKeys(k1);
    const old = encryptField("khóa VAPID", "AppConfig.vapid");
    useKeys(k2, k1);
    expect(decryptField(old, "AppConfig.vapid")).toBe("khóa VAPID");
    expect(needsReencrypt(old)).toBe(true);
    useKeys(k2);
    expect(() => decryptField(old, "AppConfig.vapid")).toThrow(/kid/);
  });

  it("không có khóa thì từ chối lưu (không bao giờ lặng lẽ ghi bản rõ); khóa sai độ dài bị từ chối", () => {
    useKeys(undefined);
    expect(encryptionConfigured()).toBe(false);
    expect(() => encryptField("x", "a")).toThrow(/DATA_ENCRYPTION_KEY/);
    useKeys(Buffer.from("ngắn").toString("base64"));
    expect(() => encryptField("x", "a")).toThrow(/32 byte/);
  });
});
