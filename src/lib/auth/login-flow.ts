import crypto from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { cookieOptions, createSession, hashToken } from "@/lib/auth/session";
import { decryptField } from "@/lib/crypto/field";
import { looksLikeTotp, recoveryCodeHash, verifyTotp } from "@/lib/auth/totp";

/**
 * Điểm DUY NHẤT tạo phiên sau khi đã chứng minh danh tính bước 1 (mật khẩu, Google, liên kết đặt lại mật khẩu).
 * Tài khoản bật xác thực hai lớp → chưa có phiên, chỉ có "thử thách" ngắn hạn (cookie nova_mfa) chờ mã 6 số.
 * Không route nào được gọi createSession() trực tiếp cho người dùng đã có tài khoản – nếu không 2FA bị vượt qua.
 */

export const MFA_COOKIE = "nova_mfa";
const CHALLENGE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
export const TOTP_AAD = "User.totpSecret";

export type LoginResult = { mfa: true; next: string } | { mfa: false; next: string };

export async function beginLogin(user: { id: number; onboarded: boolean; totpEnabledAt: Date | null }): Promise<LoginResult> {
  const next = user.onboarded ? "/" : "/onboarding";
  if (user.totpEnabledAt) {
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + CHALLENGE_MINUTES * 60 * 1000);
    await prisma.mfaChallenge.deleteMany({ where: { OR: [{ userId: user.id }, { expiresAt: { lt: new Date() } }] } });
    await prisma.mfaChallenge.create({ data: { id: hashToken(token), userId: user.id, next, expiresAt } });
    (await cookies()).set(MFA_COOKIE, token, await cookieOptions(expiresAt));
    return { mfa: true, next: "/login/2fa" };
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  return { mfa: false, next };
}

/** Thử thách 2FA đang chờ (từ cookie), hoặc null nếu không có / hết hạn / quá số lần thử. */
export async function pendingChallenge() {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const ch = await prisma.mfaChallenge.findUnique({ where: { id: hashToken(token) }, include: { user: { select: { id: true, email: true, totpSecret: true, totpEnabledAt: true, totpLastStep: true } } } });
  if (!ch || ch.expiresAt < new Date() || ch.attempts >= MAX_ATTEMPTS || !ch.user.totpEnabledAt) return null;
  return ch;
}

export type CodeCheck = { ok: true; step?: number; recoveryId?: string } | { ok: false };

/** Kiểm mã 6 số (TOTP, không cho dùng lại) hoặc mã khôi phục (dùng một lần). Không ghi gì – người gọi tự đánh dấu đã dùng. */
export async function checkSecondFactor(
  user: { id: number; totpSecret: string | null; totpLastStep: number | null },
  code: string,
  secretOverride?: string,
): Promise<CodeCheck> {
  if (looksLikeTotp(code)) {
    const secret = secretOverride ?? (user.totpSecret ? decryptField(user.totpSecret, TOTP_AAD) : null);
    if (!secret) return { ok: false };
    const step = verifyTotp(secret, code, { lastStep: user.totpLastStep });
    return step == null ? { ok: false } : { ok: true, step };
  }
  const id = recoveryCodeHash(code);
  if (!id) return { ok: false };
  const rc = await prisma.mfaRecoveryCode.findUnique({ where: { id } });
  return rc && rc.userId === user.id && !rc.usedAt ? { ok: true, recoveryId: id } : { ok: false };
}

/** Ghi nhận mã vừa dùng (chặn phát lại). Với TOTP dùng điều kiện so sánh trong UPDATE để hai request song song không cùng lọt. */
export async function consumeSecondFactor(userId: number, check: Extract<CodeCheck, { ok: true }>): Promise<boolean> {
  if (check.step != null) {
    const n = await prisma.$executeRaw`UPDATE "User" SET "totpLastStep" = ${check.step} WHERE id = ${userId} AND ("totpLastStep" IS NULL OR "totpLastStep" < ${check.step})`;
    return n === 1;
  }
  if (check.recoveryId) {
    const r = await prisma.mfaRecoveryCode.updateMany({ where: { id: check.recoveryId, userId, usedAt: null }, data: { usedAt: new Date() } });
    return r.count === 1;
  }
  return false;
}

/** Bước 2: mã đúng → xóa thử thách, tạo phiên. Sai → tăng số lần thử (quá 5 lần phải đăng nhập lại từ đầu). */
export async function completeMfa(code: string): Promise<{ ok: true; next: string; usedRecovery: boolean; recoveryLeft: number } | { ok: false; error: string; status: number }> {
  const ch = await pendingChallenge();
  if (!ch) return { ok: false, error: "Phiên xác thực đã hết hạn. Hãy đăng nhập lại.", status: 410 };
  const check = await checkSecondFactor(ch.user, code);
  if (!check.ok || !(await consumeSecondFactor(ch.user.id, check))) {
    const updated = await prisma.mfaChallenge.update({ where: { id: ch.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS - updated.attempts;
    return left > 0
      ? { ok: false, error: `Mã chưa đúng hoặc đã được dùng. Còn ${left} lần thử.`, status: 401 }
      : { ok: false, error: "Sai quá nhiều lần. Hãy đăng nhập lại từ đầu.", status: 429 };
  }
  await prisma.mfaChallenge.delete({ where: { id: ch.id } });
  (await cookies()).delete(MFA_COOKIE);
  await prisma.user.update({ where: { id: ch.user.id }, data: { lastLoginAt: new Date() } });
  await createSession(ch.user.id);
  const recoveryLeft = check.recoveryId ? await prisma.mfaRecoveryCode.count({ where: { userId: ch.user.id, usedAt: null } }) : -1;
  if (check.recoveryId) {
    await prisma.notification.create({
      data: { userId: ch.user.id, type: "SYSTEM", title: "Đã dùng mã khôi phục để đăng nhập", body: `Còn ${recoveryLeft} mã khôi phục. Nếu không phải bạn, hãy đổi mật khẩu và tạo lại mã ngay.`, link: "/settings/security" },
    });
  }
  return { ok: true, next: ch.next, usedRecovery: !!check.recoveryId, recoveryLeft };
}
