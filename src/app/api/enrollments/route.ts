import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { logActivity } from "@/features/activity";
import { enroll, unenroll } from "@/features/enrollment";
import { fail, handle, ok, readJson } from "@/lib/api-server";

async function findModule(slug: unknown) {
  if (typeof slug !== "string" || !slug) return null;
  return prisma.module.findUnique({ where: { slug }, select: { id: true, title: true } });
}

/** Ghi danh một khóa (module) theo slug. Idempotent. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const b = await readJson<{ module?: string }>(req);
  const mod = await findModule(b.module);
  if (!mod) return fail("Không tìm thấy khóa học", 404);
  const created = await enroll(user.id, mod.id);
  if (created) await logActivity(user.id, "ENROLL", `Ghi danh khóa “${mod.title}”`, { moduleId: mod.id });
  return ok({ enrolled: true }, created ? 201 : 200);
});

/** Rời khóa: tiến độ và phần thưởng đã có được giữ nguyên. */
export const DELETE = handle(async (req: Request) => {
  const user = await getUser();
  const mod = await findModule(new URL(req.url).searchParams.get("module"));
  if (!mod) return fail("Không tìm thấy khóa học", 404);
  await unenroll(user.id, mod.id);
  return ok({ enrolled: false });
});
