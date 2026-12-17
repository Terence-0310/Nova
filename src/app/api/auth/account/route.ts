import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { destroySession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { decideSelfDelete, permissionsOf, toRole } from "@/lib/auth/permissions";

/** Thông tin tài khoản hiện tại. */
export const GET = handle(async () => {
  const u = await getUser();
  return ok({ id: u.id, email: u.email, name: u.name, role: toRole(u.role), permissions: permissionsOf(u.role), onboarded: u.onboarded });
});

/** Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học (cascade). */
export const DELETE = handle(async (req: Request) => {
  const user = await getUser();
  const b = await readJson<{ password?: string }>(req);
  if (!(await verifyPassword(b.password ?? "", user.passwordHash))) return fail("Mật khẩu chưa đúng.", 400);
  const [adminCount, userCount] = await Promise.all([prisma.user.count({ where: { role: "ADMIN" } }), prisma.user.count()]);
  const d = decideSelfDelete({ role: user.role, adminCount, userCount });
  if (!d.ok) return fail(d.message, d.status);
  await destroySession();
  await prisma.user.delete({ where: { id: user.id } });
  return ok();
});
