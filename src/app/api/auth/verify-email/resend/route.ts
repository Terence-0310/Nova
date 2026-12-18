import { getUser } from "@/features/user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { mailEnabled } from "@/server/mail";
import { sendVerificationEmail } from "@/server/email-verify";
import { fail, handle, ok } from "@/lib/api-server";

/** Gửi lại thư xác nhận email cho tài khoản đang đăng nhập. */
export const POST = handle(async () => {
  const user = await getUser();
  if (user.emailVerifiedAt) return fail("Email của bạn đã được xác nhận.", 409);
  if (!mailEnabled()) return fail("Máy chủ chưa cấu hình gửi email.", 503);
  if (!rateLimit(`verify-resend:${user.id}`, 3, 60 * 60 * 1000).ok) return fail("Bạn vừa gửi nhiều lần. Kiểm tra cả hộp thư Spam, hoặc thử lại sau 1 giờ.", 429);
  try {
    await sendVerificationEmail(user);
  } catch (e) {
    console.warn("[verify-email] gửi email lỗi:", (e as Error).message);
    return fail("Chưa gửi được email, thử lại sau ít phút nhé.", 502);
  }
  return ok({ ok: true, message: `Đã gửi thư xác nhận tới ${user.email}. Kiểm tra cả hộp thư Spam nhé.` });
});
