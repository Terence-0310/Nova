import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { checkSecondFactor, consumeSecondFactor } from "@/lib/auth/login-flow";
import { newRecoveryCodes, recoveryCodeHash } from "@/lib/auth/totp";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Tạo bộ mã khôi phục mới (bộ cũ hết hiệu lực). Cần mã 6 số hiện tại. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  if (!user.totpEnabledAt) return fail("Bật xác thực hai lớp trước.", 409);
  if (!rateLimit(`mfa-recovery:${user.id}`, 6, 15 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const { code } = await readJson<{ code?: string }>(req);
  const check = await checkSecondFactor(user, String(code ?? ""));
  if (!check.ok || !(await consumeSecondFactor(user.id, check))) return fail("Mã chưa đúng hoặc đã được dùng.", 400);
  const codes = newRecoveryCodes();
  await prisma.$transaction([
    prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.mfaRecoveryCode.createMany({ data: codes.map((c) => ({ id: recoveryCodeHash(c)!, userId: user.id })) }),
    prisma.activityLog.create({ data: { userId: user.id, type: "SECURITY", message: "Tạo lại mã khôi phục 2FA" } }),
  ]);
  return ok({ ok: true, recoveryCodes: codes });
});
