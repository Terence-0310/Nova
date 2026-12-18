import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { decryptField } from "@/lib/crypto/field";
import { TOTP_AAD } from "@/lib/auth/login-flow";
import { destroyOtherSessions } from "@/lib/auth/session";
import { newRecoveryCodes, recoveryCodeHash, verifyTotp } from "@/lib/auth/totp";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Xác nhận bật 2FA bằng một mã đúng từ ứng dụng → bật, cấp 10 mã khôi phục (hiện MỘT lần), đăng xuất thiết bị khác. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  if (user.totpEnabledAt) return fail("Xác thực hai lớp đã bật rồi.", 409);
  if (!rateLimit(`mfa-enable:${user.id}`, 10, 15 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  if (!user.totpSecret) return fail("Hãy bấm \"Bật xác thực hai lớp\" để lấy mã QR trước.");
  const { code } = await readJson<{ code?: string }>(req);
  const step = verifyTotp(decryptField(user.totpSecret, TOTP_AAD)!, String(code ?? ""));
  if (step == null) return fail("Mã chưa đúng. Kiểm tra giờ trên điện thoại đã tự động chưa rồi nhập mã mới nhất.", 400);
  const codes = newRecoveryCodes();
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: new Date(), totpLastStep: step } }),
    prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.mfaRecoveryCode.createMany({ data: codes.map((c) => ({ id: recoveryCodeHash(c)!, userId: user.id })) }),
    prisma.activityLog.create({ data: { userId: user.id, type: "SECURITY", message: "Bật xác thực hai lớp" } }),
    prisma.notification.create({ data: { userId: user.id, type: "SYSTEM", title: "Đã bật xác thực hai lớp", body: "Từ giờ đăng nhập cần thêm mã 6 số từ ứng dụng xác thực. Các thiết bị khác đã được đăng xuất.", link: "/settings/security" } }),
  ]);
  // Phiên cũ trên thiết bị khác được tạo khi chưa có 2FA → thu hồi
  await destroyOtherSessions(user.id);
  return ok({ ok: true, recoveryCodes: codes });
});
