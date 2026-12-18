import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { authorizationUrl, decodeJwtPayload, googleConfig, newOAuthState, pkceChallenge, validateIdToken } from "@/lib/auth/google";

const cfg = { clientId: "client-123.apps.googleusercontent.com", clientSecret: "s", authUrl: "https://accounts.google.com/o/oauth2/v2/auth", tokenUrl: "https://oauth2.googleapis.com/token" };
const now = 1_700_000_000_000;
const jwt = (claims: object) => `${Buffer.from('{"alg":"RS256"}').toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
const good = { iss: "https://accounts.google.com", aud: cfg.clientId, exp: now / 1000 + 300, nonce: "n".repeat(43), sub: "1234567890", email: "Ban@Gmail.com", email_verified: true, name: "Bạn Học" };

describe("đăng nhập Google (OIDC)", () => {
  it("chỉ bật khi có đủ client id và secret", () => {
    expect(googleConfig({})).toBeNull();
    expect(googleConfig({ GOOGLE_CLIENT_ID: "x" })).toBeNull();
    expect(googleConfig({ GOOGLE_CLIENT_ID: " x ", GOOGLE_CLIENT_SECRET: "y\r" })).toMatchObject({ clientId: "x", clientSecret: "y", authUrl: cfg.authUrl, tokenUrl: cfg.tokenUrl });
  });

  it("URL ủy quyền có state, nonce, PKCE S256 và scope openid", () => {
    const s = newOAuthState("/lessons", false, now);
    const u = new URL(authorizationUrl(cfg, s, "https://nova.example/api/auth/google/callback"));
    const q = Object.fromEntries(u.searchParams);
    expect(q).toMatchObject({ client_id: cfg.clientId, response_type: "code", scope: "openid email profile", state: s.state, nonce: s.nonce, code_challenge_method: "S256" });
    expect(q.code_challenge).toBe(crypto.createHash("sha256").update(s.verifier).digest("base64url"));
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"); // RFC 7636 phụ lục B
    expect(s.exp).toBe(now + 600_000);
    expect(new Set([s.state, s.verifier, s.nonce]).size).toBe(3);
  });

  it("id_token hợp lệ → danh tính (email chữ thường)", () => {
    expect(validateIdToken(decodeJwtPayload(jwt(good)), { clientId: cfg.clientId, nonce: good.nonce, now })).toEqual({ sub: "1234567890", email: "ban@gmail.com", name: "Bạn Học" });
    expect(validateIdToken({ ...good, iss: "accounts.google.com", aud: ["other", cfg.clientId], email_verified: "true" }, { clientId: cfg.clientId, nonce: good.nonce, now })).toHaveProperty("sub");
  });

  it("từ chối id_token sai nhà phát hành, sai ứng dụng, hết hạn, sai nonce, email chưa xác minh", () => {
    const check = (c: object) => validateIdToken(c as Record<string, unknown>, { clientId: cfg.clientId, nonce: good.nonce, now });
    expect(check({ ...good, iss: "https://evil.example" })).toHaveProperty("error");
    expect(check({ ...good, aud: "other-client" })).toHaveProperty("error");
    expect(check({ ...good, exp: now / 1000 - 120 })).toHaveProperty("error");
    expect(check({ ...good, nonce: "m".repeat(43) })).toHaveProperty("error");
    expect(check({ ...good, nonce: undefined })).toHaveProperty("error");
    expect(check({ ...good, email_verified: false })).toHaveProperty("error");
    expect(check({ ...good, sub: "" })).toHaveProperty("error");
    expect(check({ ...good, email: undefined })).toHaveProperty("error");
    expect(validateIdToken(null, { clientId: cfg.clientId, nonce: good.nonce, now })).toHaveProperty("error");
  });

  it("JWT hỏng → null", () => {
    expect(decodeJwtPayload("abc")).toBeNull();
    expect(decodeJwtPayload("a.!!!.c")).toBeNull();
    expect(decodeJwtPayload(`a.${Buffer.from("42").toString("base64url")}.c`)).toBeNull();
  });
});
