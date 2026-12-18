import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, newRecoveryCodes, newTotpSecret, otpauthUri, recoveryCodeHash, stepAt, totp, verifyTotp } from "@/lib/auth/totp";

const RFC_SECRET = Buffer.from("12345678901234567890");

describe("TOTP / HOTP theo chuẩn", () => {
  it("HOTP khớp vector của RFC 4226 (phụ lục D)", () => {
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    expected.forEach((code, counter) => expect(hotp(RFC_SECRET, counter)).toBe(code));
  });

  it("TOTP khớp vector của RFC 6238 (phụ lục B, 8 chữ số, SHA-1/256/512)", () => {
    const sha256 = Buffer.from("12345678901234567890123456789012");
    const sha512 = Buffer.from("1234567890123456789012345678901234567890123456789012345678901234");
    const rows: [number, string, string, string][] = [
      [59, "94287082", "46119246", "90693936"],
      [1111111109, "07081804", "68084774", "25091201"],
      [1111111111, "14050471", "67062674", "99943326"],
      [1234567890, "89005924", "91819424", "93441116"],
      [2000000000, "69279037", "90698825", "38618901"],
      [20000000000, "65353130", "77737706", "47863826"],
    ];
    for (const [t, s1, s256, s512] of rows) {
      const step = stepAt(t * 1000);
      expect(hotp(RFC_SECRET, step, 8, "sha1")).toBe(s1);
      expect(hotp(sha256, step, 8, "sha256")).toBe(s256);
      expect(hotp(sha512, step, 8, "sha512")).toBe(s512);
    }
  });

  it("base32 theo RFC 4648 và chiều ngược lại", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Encode(Buffer.from("f"))).toBe("MY");
    expect(base32Decode("mzxw 6ytb-oi======").toString()).toBe("foobar");
    expect(() => base32Decode("0189")).toThrow();
    const s = newTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(s)).toHaveLength(20);
  });
});

describe("verifyTotp", () => {
  const secret = base32Encode(RFC_SECRET);
  const now = 1_700_000_000_000;

  it("chấp nhận mã hiện tại và lệch ±30 giây, từ chối lệch 60 giây", () => {
    const cur = stepAt(now);
    expect(verifyTotp(secret, totp(secret, now), { now })).toBe(cur);
    expect(verifyTotp(secret, totp(secret, now - 30_000), { now })).toBe(cur - 1);
    expect(verifyTotp(secret, totp(secret, now + 30_000), { now })).toBe(cur + 1);
    expect(verifyTotp(secret, totp(secret, now - 60_000), { now })).toBeNull();
  });

  it("chặn dùng lại: mã của bước đã dùng (hoặc cũ hơn) bị từ chối", () => {
    const cur = stepAt(now);
    const code = totp(secret, now);
    expect(verifyTotp(secret, code, { now, lastStep: cur })).toBeNull();
    expect(verifyTotp(secret, totp(secret, now - 30_000), { now, lastStep: cur - 1 })).toBeNull();
    expect(verifyTotp(secret, code, { now, lastStep: cur - 1 })).toBe(cur);
  });

  it("từ chối đầu vào sai định dạng, chấp nhận khoảng trắng", () => {
    const code = totp(secret, now);
    expect(verifyTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, { now })).toBe(stepAt(now));
    for (const bad of ["", "12345", "1234567", "abcdef", "12345a"]) expect(verifyTotp(secret, bad, { now })).toBeNull();
  });

  it("URI otpauth đúng định dạng Key Uri", () => {
    const uri = otpauthUri("JBSWY3DPEHPK3PXP", "ban@vidu.com");
    const [head, query] = uri.split("?");
    expect(head).toBe("otpauth://totp/Nova%20Academy%3Aban%40vidu.com");
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({ secret: "JBSWY3DPEHPK3PXP", issuer: "Nova Academy", algorithm: "SHA1", digits: "6", period: "30" });
  });
});

describe("mã khôi phục", () => {
  it("10 mã khác nhau, dạng xxxxx-xxxxx, không có ký tự dễ nhầm", () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/);
  });

  it("băm sau khi chuẩn hóa (hoa/thường, gạch, khoảng trắng như nhau); mã sai định dạng → null", () => {
    const [c] = newRecoveryCodes(1);
    const h = recoveryCodeHash(c)!;
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(recoveryCodeHash(c.toUpperCase().replace("-", " "))).toBe(h);
    expect(recoveryCodeHash("123456")).toBeNull();
    expect(recoveryCodeHash("abcde-fghi0")).toBeNull(); // có số 0
  });
});
