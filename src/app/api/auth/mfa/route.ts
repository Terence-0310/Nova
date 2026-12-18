import { completeMfa } from "@/lib/auth/login-flow";
import { rateLimit } from "@/lib/auth/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

/** Bước 2 của đăng nhập: nhập mã 6 số từ ứng dụng Authenticator (hoặc mã khôi phục). */
export const POST = handle(async (req: Request) => {
  if (!rateLimit(`mfa:${clientIp(req)}`, 20, 15 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const { code } = await readJson<{ code?: string }>(req);
  if (typeof code !== "string" || !code.trim() || code.length > 32) return fail("Nhập mã 6 số trong ứng dụng xác thực.");
  const r = await completeMfa(code);
  if (!r.ok) return fail(r.error, r.status);
  return ok({ ok: true, next: r.next, usedRecovery: r.usedRecovery, recoveryLeft: r.recoveryLeft });
});
