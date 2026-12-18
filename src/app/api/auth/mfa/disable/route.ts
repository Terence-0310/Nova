import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { checkSecondFactor, consumeSecondFactor } from "@/lib/auth/login-flow";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Tắt 2FA: cần một mã hợp lệ (6 số hoặc mã khôi phục) – cookie phiên bị đánh cắp không đủ để tắt. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  if (!user.totpEnabledAt) return fail("Xác thực hai lớp đang tắt.", 409);
  if (!rateLimit(`mfa-disable:${user.id}`, 6, 15 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const { code } = await readJson<{ code?: string }>(req);
  const check = await checkSecondFactor(user, String(code ?? ""));
  if (!check.ok || !(await consumeSecondFactor(user.id, check))) return fail("Mã chưa đúng hoặc đã được dùng.", 400);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: null, totpSecret: null, totpLastStep: null } }),
    prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.mfaChallenge.deleteMany({ where: { userId: user.id } }),
    prisma.activityLog.create({ data: { userId: user.id, type: "SECURITY", message: "Tắt xác thực hai lớp" } }),
    prisma.notification.create({ data: { userId: user.id, type: "SYSTEM", title: "Đã tắt xác thực hai lớp", body: "Nếu không phải bạn, hãy đổi mật khẩu và bật lại ngay.", link: "/settings/security" } }),
  ]);
  return ok({ ok: true });
});
