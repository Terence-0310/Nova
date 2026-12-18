import { rateLimit } from "@/lib/auth/rate-limit";
import { confirmEmailToken } from "@/server/email-verify";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

/** Xác nhận email bằng mã trong thư. POST (người dùng bấm nút) – trình quét link của hộp thư không tự xác nhận được. */
export const POST = handle(async (req: Request) => {
  if (!rateLimit(`verify-email:${clientIp(req)}`, 30, 60 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const { token } = await readJson<{ token?: string }>(req);
  const r = await confirmEmailToken(String(token ?? ""));
  return r.ok ? ok({ ok: true }) : fail(r.error, r.status);
});
