import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { hashToken } from "@/lib/auth/session";
import { requestOrigin } from "@/lib/request-origin";
import { emailLayout, mailEnabled, sendMail } from "./mail";

const TTL_MS = 24 * 3600 * 1000;

/**
 * Gửi thư xác nhận email (liên kết dùng một lần trong 24 giờ; DB chỉ lưu SHA-256 của mã).
 * Trả về false khi máy chủ chưa cấu hình SMTP. Lỗi gửi được ném ra để người gọi quyết định.
 */
export async function sendVerificationEmail(user: { id: number; email: string; name: string }): Promise<boolean> {
  if (!mailEnabled()) return false;
  const token = crypto.randomBytes(32).toString("base64url");
  await prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } });
  await prisma.emailVerificationToken.create({ data: { id: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + TTL_MS) } });
  const url = `${await requestOrigin()}/verify-email?token=${token}`;
  return sendMail(
    user.email,
    "Xác nhận email cho Nova Academy",
    emailLayout({
      title: "Xác nhận địa chỉ email",
      body: `Chào ${user.name}, cảm ơn bạn đã tạo tài khoản Nova Academy!\nBấm nút bên dưới để xác nhận đây đúng là email của bạn. Liên kết dùng được một lần trong 24 giờ.\nNếu bạn không đăng ký, cứ bỏ qua email này.`,
      button: { label: "Xác nhận email", url },
      footer: "Email tự động từ Nova Academy, vui lòng không trả lời.",
    }),
  );
}

/** Gửi thư xác nhận nhưng không làm hỏng luồng chính (đăng ký) khi SMTP lỗi. */
export async function trySendVerificationEmail(user: { id: number; email: string; name: string }) {
  try {
    return await sendVerificationEmail(user);
  } catch (e) {
    console.warn("[verify-email] gửi email lỗi:", (e as Error).message);
    return false;
  }
}

/** Dùng mã trong thư: hợp lệ → đánh dấu email đã xác nhận. */
export async function confirmEmailToken(token: string): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return { ok: false, error: "Liên kết không hợp lệ.", status: 400 };
  const id = hashToken(token);
  const row = await prisma.emailVerificationToken.findUnique({ where: { id } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { ok: false, error: "Liên kết đã hết hạn hoặc đã được dùng. Đăng nhập rồi gửi lại thư xác nhận trong Cài đặt → Bảo mật.", status: 410 };
  await prisma.$transaction([
    prisma.emailVerificationToken.update({ where: { id }, data: { usedAt: new Date() } }),
    prisma.user.updateMany({ where: { id: row.userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } }),
  ]);
  return { ok: true };
}
