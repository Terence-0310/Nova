import crypto from "node:crypto";

/**
 * Đăng nhập bằng Google (OpenID Connect, luồng authorization code + PKCE). Logic thuần, có unit test.
 *
 * Chống tấn công:
 *  - state ngẫu nhiên (lưu trong cookie mã hóa) → chặn CSRF đăng nhập
 *  - PKCE S256 → mã code bị lộ cũng không đổi được lấy token
 *  - nonce trong id_token → chặn phát lại id_token cũ
 *  - id_token lấy TRỰC TIẾP từ token endpoint của Google qua TLS (OIDC Core 3.1.3.7) → không cần tự kiểm chữ ký,
 *    nhưng vẫn kiểm iss, aud, exp, nonce và email_verified.
 */

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE = "nova_oauth";
export const OAUTH_AAD = "oauth.state";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export interface GoogleConfig { clientId: string; clientSecret: string; authUrl: string; tokenUrl: string }

/** Cấu hình từ biến môi trường, hoặc null nếu chưa bật. Endpoint đổi được (GOOGLE_OAUTH_*_URL) để E2E dùng máy chủ giả. */
export function googleConfig(env: Record<string, string | undefined> = process.env): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, authUrl: env.GOOGLE_OAUTH_AUTH_URL || GOOGLE_AUTH_URL, tokenUrl: env.GOOGLE_OAUTH_TOKEN_URL || GOOGLE_TOKEN_URL };
}

export interface OAuthState { state: string; verifier: string; nonce: string; next: string; link: boolean; exp: number }

const rnd = () => crypto.randomBytes(32).toString("base64url");

export function newOAuthState(next: string, link: boolean, now = Date.now()): OAuthState {
  return { state: rnd(), verifier: rnd(), nonce: rnd(), next, link, exp: now + 10 * 60 * 1000 };
}

export const pkceChallenge = (verifier: string) => crypto.createHash("sha256").update(verifier).digest("base64url");

export function authorizationUrl(cfg: GoogleConfig, s: OAuthState, redirectUri: string): string {
  const q = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: s.state,
    nonce: s.nonce,
    code_challenge: pkceChallenge(s.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${cfg.authUrl}?${q.toString()}`;
}

export interface GoogleIdentity { sub: string; email: string; name: string }

/** Giải mã phần payload của JWT (không kiểm chữ ký – xem chú thích đầu file). */
export function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = String(jwt ?? "").split(".");
  if (parts.length !== 3) return null;
  try {
    const v = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

/** Kiểm các claim của id_token. Trả về danh tính hoặc thông báo lỗi. */
export function validateIdToken(claims: Record<string, unknown> | null, opts: { clientId: string; nonce: string; now?: number }): GoogleIdentity | { error: string } {
  if (!claims) return { error: "Phản hồi từ Google không hợp lệ." };
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (!ISSUERS.includes(String(claims.iss))) return { error: "id_token không do Google phát hành." };
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(opts.clientId)) return { error: "id_token không dành cho ứng dụng này." };
  if (typeof claims.exp !== "number" || claims.exp < now - 60) return { error: "Phiên đăng nhập Google đã hết hạn, thử lại nhé." };
  if (typeof claims.nonce !== "string" || claims.nonce.length !== opts.nonce.length || !crypto.timingSafeEqual(Buffer.from(claims.nonce), Buffer.from(opts.nonce))) {
    return { error: "Phiên đăng nhập Google không khớp, thử lại nhé." };
  }
  if (typeof claims.sub !== "string" || !claims.sub) return { error: "Thiếu định danh tài khoản Google." };
  if (typeof claims.email !== "string" || !claims.email) return { error: "Tài khoản Google không cung cấp email." };
  if (claims.email_verified !== true && claims.email_verified !== "true") return { error: "Email của tài khoản Google này chưa được Google xác minh." };
  const name = typeof claims.name === "string" ? claims.name.trim().slice(0, 40) : "";
  return { sub: claims.sub, email: claims.email.trim().toLowerCase(), name };
}
