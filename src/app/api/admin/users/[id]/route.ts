import { prisma } from "@/lib/db";
import { requireAdmin } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

type Ctx = { params: Promise<{ id: string }> };

/** Quản trị viên đổi vai trò người dùng (USER ↔ ADMIN). */
export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const admin = await requireAdmin();
  const id = Number((await ctx.params).id);
  const { role } = await readJson<{ role?: string }>(req);
  if (role !== "USER" && role !== "ADMIN") return fail("Vai trò không hợp lệ");
  if (id === admin.id && role === "USER") return fail("Không thể tự bỏ quyền quản trị của chính mình.");
  const user = await prisma.user.update({ where: { id }, data: { role } }).catch(() => null);
  if (!user) return fail("Không tìm thấy người dùng", 404);
  return ok({ id: user.id, role: user.role });
});

/** Quản trị viên xóa tài khoản người dùng khác (kèm toàn bộ dữ liệu). */
export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const admin = await requireAdmin();
  const id = Number((await ctx.params).id);
  if (id === admin.id) return fail("Muốn xóa tài khoản của mình, hãy vào Cài đặt.");
  await prisma.user.deleteMany({ where: { id } });
  return ok();
});
