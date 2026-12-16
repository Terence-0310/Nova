import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/features/user";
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
 * Quản trị viên đặt lại mật khẩu cho người dùng quên mật khẩu.
 * Trả về mật khẩu tạm đúng một lần; mọi phiên đăng nhập cũ của người đó bị thu hồi.
 */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const admin = await requireAdmin();
  const id = Number((await ctx.params).id);
  if (id === admin.id) return fail("Đổi mật khẩu của chính bạn trong Cài đặt.");
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!target) return fail("Không tìm thấy người dùng", 404);
  const password = tempPassword();
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } }),
    prisma.authSession.deleteMany({ where: { userId: id } }),
    prisma.notification.create({ data: { userId: id, type: "SYSTEM", title: "Mật khẩu đã được đặt lại", body: "Quản trị viên đã đặt lại mật khẩu của bạn. Hãy đổi sang mật khẩu riêng trong Cài đặt.", link: "/settings" } }),
    prisma.activityLog.create({ data: { userId: admin.id, type: "ADMIN", message: `Đặt lại mật khẩu cho ${target.email}` } }),
  ]);
  return ok({ email: target.email, password });
});
