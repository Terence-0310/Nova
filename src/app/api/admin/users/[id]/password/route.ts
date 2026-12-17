import crypto from "node:crypto";
import { requirePermission } from "@/features/user";
import { runUserAction } from "@/features/user-admin";
import { hashPassword } from "@/lib/auth/password";
import { fail, handle, ok } from "@/lib/api-server";

type Ctx = { params: Promise<{ id: string }> };

/** Mật khẩu tạm dễ đọc: bỏ ký tự dễ nhầm (0/O, 1/l/I), luôn có chữ và số. */
function tempPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  const body = Array.from({ length: 10 }, (_, i) => (i % 4 === 3 ? pick(digits) : pick(letters))).join("");
  return `${body.slice(0, 5)}-${body.slice(5)}${pick(digits)}`;
}

/**
 * Quản trị viên đặt lại mật khẩu cho học viên quên mật khẩu.
 * Trả về mật khẩu tạm đúng một lần; mọi phiên đăng nhập cũ của người đó bị thu hồi.
 * Tài khoản quản trị không đặt lại được ở đây (phải thu quyền trước) – tránh chiếm tài khoản quản trị khác.
 */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const admin = await requirePermission("users.password");
  const id = Number((await ctx.params).id);
  const password = tempPassword();
  const passwordHash = await hashPassword(password);
  const r = await runUserAction(
    admin,
    id,
    "reset-password",
    async (tx, target) => {
      await tx.user.update({ where: { id: target.id }, data: { passwordHash } });
      await tx.authSession.deleteMany({ where: { userId: target.id } });
      await tx.notification.create({
        data: { userId: target.id, type: "SYSTEM", title: "Mật khẩu đã được đặt lại", body: "Quản trị viên đã đặt lại mật khẩu của bạn. Hãy đổi sang mật khẩu riêng trong Cài đặt.", link: "/settings" },
      });
      return target.email;
    },
    (t) => `Đặt lại mật khẩu cho ${t.email}`,
  );
  if (!r.ok) return fail(r.message, r.status);
  return ok({ email: r.result, password });
});
