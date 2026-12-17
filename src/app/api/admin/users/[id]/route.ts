import { requirePermission } from "@/features/user";
import { runUserAction } from "@/features/user-admin";
import { ROLE_INFO, isRole } from "@/lib/auth/permissions";
import { fail, handle, ok, readJson } from "@/lib/api-server";

type Ctx = { params: Promise<{ id: string }> };

/** Cấp / thu quyền quản trị. Body: { role: "ADMIN" | "USER" }. */
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const admin = await requirePermission("users.role");
  const id = Number((await ctx.params).id);
  const { role } = await readJson<{ role?: unknown }>(req);
  if (!isRole(role)) return fail("Vai trò không hợp lệ");
  const r = await runUserAction(
    admin,
    id,
    role === "ADMIN" ? "promote" : "demote",
    async (tx, target) => {
      await tx.user.update({ where: { id: target.id }, data: { role } });
      await tx.notification.create({
        data: {
          userId: target.id,
          type: "SYSTEM",
          title: role === "ADMIN" ? "Bạn được cấp quyền quản trị" : "Quyền quản trị của bạn đã được thu lại",
          body: `Vai trò hiện tại: ${ROLE_INFO[role].label}.`,
          link: role === "ADMIN" ? "/admin" : "/",
        },
      });
    },
    (t) => `${role === "ADMIN" ? "Cấp" : "Thu"} quyền quản trị: ${t.email}`,
  );
  if (!r.ok) return fail(r.message, r.status);
  return ok({ id, role });
});

/** Xóa tài khoản học viên khác (kèm toàn bộ dữ liệu). Tài khoản quản trị phải được thu quyền trước. */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const admin = await requirePermission("users.delete");
  const id = Number((await ctx.params).id);
  const r = await runUserAction(
    admin,
    id,
    "delete",
    (tx, target) => tx.user.delete({ where: { id: target.id } }),
    (t) => `Xóa tài khoản ${t.email}`,
  );
  if (!r.ok) return fail(r.message, r.status);
  return ok();
});
