import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { destroySession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Thông tin tài khoản hiện tại. */
export const GET = handle(async () => {
  const u = await getUser();
  return ok({ id: u.id, email: u.email, name: u.name, role: u.role, onboarded: u.onboarded });
});

/** Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học (cascade). */
export const DELETE = handle(async (req: Request) => {
  const user = await getUser();
  const b = await readJson<{ password?: string }>(req);
  if (!(await verifyPassword(b.password ?? "", user.passwordHash))) return fail("Mật khẩu chưa đúng.", 400);
  if (user.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN" } })) === 1 && (await prisma.user.count()) > 1) {
    return fail("Bạn là quản trị viên duy nhất. Hãy cấp quyền quản trị cho người khác trước khi xóa tài khoản.", 409);
  }
  await destroySession();
  await prisma.user.delete({ where: { id: user.id } });
  return ok();
});
