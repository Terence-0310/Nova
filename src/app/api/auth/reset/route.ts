import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { beginLogin } from "@/lib/auth/login-flow";
import { rateLimit } from "@/lib/auth/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

/** Đặt mật khẩu mới bằng mã trong email: thu hồi mọi phiên cũ rồi đăng nhập luôn. */
export const POST = handle(async (req: Request) => {
  if (!rateLimit(`reset:${clientIp(req)}`, 20, 60 * 60 * 1000).ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const { token, password } = await readJson<{ token?: string; password?: string }>(req);
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return fail("Liên kết không hợp lệ.");
  const problem = passwordProblem(password ?? "");
  if (problem) return fail(problem);
  const id = crypto.createHash("sha256").update(token).digest("hex");
  const row = await prisma.passwordResetToken.findUnique({ where: { id } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return fail("Liên kết đã hết hạn hoặc đã được dùng. Hãy yêu cầu liên kết mới.", 410);
  const passwordHash = await hashPassword(password!);
  await prisma.$transaction([
    prisma.passwordResetToken.update({ where: { id }, data: { usedAt: new Date() } }),
    // Bấm được liên kết trong thư = sở hữu hộp thư → email coi như đã xác nhận
    prisma.user.update({ where: { id: row.userId }, data: { passwordHash } }),
    prisma.mfaChallenge.deleteMany({ where: { userId: row.userId } }),
    prisma.authSession.deleteMany({ where: { userId: row.userId } }),
    prisma.notification.create({ data: { userId: row.userId, type: "SYSTEM", title: "Mật khẩu đã được đổi", body: "Bạn vừa đặt lại mật khẩu qua email. Các thiết bị khác đã bị đăng xuất.", link: "/settings" } }),
  ]);
  // Đặt lại mật khẩu KHÔNG bỏ qua xác thực hai lớp: tài khoản bật 2FA vẫn phải nhập mã
  const user = await prisma.user.findUniqueOrThrow({ where: { id: row.userId }, select: { id: true, onboarded: true, totpEnabledAt: true, emailVerifiedAt: true } });
  if (!user.emailVerifiedAt) await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  return ok(await beginLogin(user));
});
