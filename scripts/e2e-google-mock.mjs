/**
 * Máy chủ OpenID Connect GIẢ của Google cho E2E (cổng 3199) – để kiểm thử thật luồng đăng nhập Google của Nova
 * (state, PKCE, nonce, liên kết/tạo tài khoản, 2FA) mà không gọi Google thật.
 *   GET  /auth   → như trang chọn tài khoản: chuyển về redirect_uri kèm code và state
 *   POST /token  → đổi code lấy id_token; kiểm client_secret, redirect_uri và PKCE (S256) như Google
 *   POST /__identity {sub,email,name,email_verified} → danh tính sẽ "đăng nhập" ở lần /auth kế tiếp
 */
import crypto from "node:crypto";
import http from "node:http";

export const GOOGLE_MOCK = { port: 3199, clientId: "e2e-client.apps.googleusercontent.com", clientSecret: "e2e-secret" };

export function startGoogleMock() {
  let identity = { sub: "e2e-sub", email: "e2e@gmail.test", name: "E2E Google", email_verified: true };
  const codes = new Map();
  const body = (req) => new Promise((res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => res(b)); });
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${GOOGLE_MOCK.port}`);
    const json = (status, obj) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "POST" && url.pathname === "/__identity") {
      identity = JSON.parse(await body(req));
      return json(200, { ok: true });
    }
    if (req.method === "GET" && url.pathname === "/auth") {
      const q = Object.fromEntries(url.searchParams);
      if (q.client_id !== GOOGLE_MOCK.clientId || q.code_challenge_method !== "S256" || !q.state || !q.nonce) return json(400, { error: "invalid_request" });
      const back = new URL(q.redirect_uri);
      if (identity.cancel) {
        back.searchParams.set("error", "access_denied");
      } else {
        const code = crypto.randomBytes(16).toString("hex");
        codes.set(code, { ...q, identity });
        back.searchParams.set("code", code);
      }
      back.searchParams.set("state", identity.badState ? "sai-state" : q.state);
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (req.method === "POST" && url.pathname === "/token") {
      const f = Object.fromEntries(new URLSearchParams(await body(req)));
      const c = codes.get(f.code);
      codes.delete(f.code); // code dùng một lần
      if (!c || f.client_id !== GOOGLE_MOCK.clientId || f.client_secret !== GOOGLE_MOCK.clientSecret || f.redirect_uri !== c.redirect_uri || f.grant_type !== "authorization_code") return json(400, { error: "invalid_grant" });
      if (crypto.createHash("sha256").update(f.code_verifier ?? "").digest("base64url") !== c.code_challenge) return json(400, { error: "invalid_grant", error_description: "PKCE" });
      const { cancel, badState, ...id } = c.identity;
      const claims = { iss: "https://accounts.google.com", aud: GOOGLE_MOCK.clientId, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, nonce: c.nonce, ...id };
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      return json(200, { access_token: "x", token_type: "Bearer", expires_in: 3600, id_token: `${b64({ alg: "RS256" })}.${b64(claims)}.mock` });
    }
    json(404, { error: "not_found" });
  });
  server.listen(GOOGLE_MOCK.port);
  return server;
}
