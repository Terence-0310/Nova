import { prisma } from "@/lib/db";
import { createSession } from "@/lib/auth/session";
import { normalizeEmail, verifyPassword } from "@/lib/auth/password";
import { rateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

// Hash giả để thời gian phản hồi như nhau khi email không tồn tại (chống dò email)
const DUMMY_HASH = "scrypt$131072$8$1$AAAAAAAAAAAAAAAAAAAAAA$" + "A".repeat(86);

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ email?: string; password?: string }>(req);
  const email = normalizeEmail(b.email);
  if (!email || !b.password) return fail("Nhập email và mật khẩu nhé.");

  const key = `login:${clientIp(req)}:${email}`;
  const rl = rateLimit(key, 8, 15 * 60 * 1000);
  if (!rl.ok) return fail(`Sai quá nhiều lần. Thử lại sau ${Math.ceil(rl.retryAfterSec / 60)} phút.`, 429);

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await verifyPassword(b.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) return fail("Email hoặc mật khẩu chưa đúng.", 401);

  resetRateLimit(key);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  return ok({ ok: true, next: user.onboarded ? "/" : "/onboarding" });
});
