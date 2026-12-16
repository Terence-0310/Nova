import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth/password";
import { rateLimit } from "@/lib/auth/rate-limit";
import { requestOrigin } from "@/lib/request-origin";
import { emailLayout, mailEnabled, sendMail } from "@/server/mail";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

const TOKEN_TTL_MS = 60 * 60 * 1000;
const GENERIC = "Nếu email này có tài khoản, liên kết đặt lại mật khẩu đã được gửi. Kiểm tra cả hộp thư Spam nhé.";

/** Gửi email chứa liên kết đặt lại mật khẩu. Luôn trả cùng một thông báo để không lộ email nào có tài khoản. */
export const POST = handle(async (req: Request) => {
  if (!mailEnabled()) return fail("Máy chủ chưa cấu hình gửi email. Hãy nhờ quản trị viên đặt lại mật khẩu.", 503);
  const { email: raw } = await readJson<{ email?: string }>(req);
  const email = normalizeEmail(raw);
  if (!email) return fail("Email chưa hợp lệ.");
  if (!rateLimit(`forgot:${clientIp(req)}`, 10, 60 * 60 * 1000).ok || !rateLimit(`forgot:${email}`, 3, 60 * 60 * 1000).ok) {
    return fail("Bạn đã yêu cầu nhiều lần, đợi một lát rồi thử lại nhé.", 429);
  }
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true } });
  if (user) {
    const token = crypto.randomBytes(32).toString("base64url");
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await prisma.passwordResetToken.create({
      data: { id: crypto.createHash("sha256").update(token).digest("hex"), userId: user.id, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) },
    });
    const url = `${await requestOrigin()}/reset-password?token=${token}`;
    try {
      await sendMail(
        email,
        "Đặt lại mật khẩu Nova Academy",
        emailLayout({
          title: "Đặt lại mật khẩu",
          body: `Chào ${user.name}, ai đó (hy vọng là bạn) vừa yêu cầu đặt lại mật khẩu Nova Academy.\nLiên kết dùng được một lần trong 60 phút. Nếu không phải bạn, cứ bỏ qua email này – mật khẩu vẫn giữ nguyên.`,
          button: { label: "Đặt mật khẩu mới", url },
          footer: "Email tự động từ Nova Academy, vui lòng không trả lời.",
        }),
      );
    } catch (e) {
      console.warn("[forgot] gửi email lỗi:", (e as Error).message);
      return fail("Chưa gửi được email, thử lại sau ít phút nhé.", 502);
    }
  }
  return ok({ message: GENERIC });
});
