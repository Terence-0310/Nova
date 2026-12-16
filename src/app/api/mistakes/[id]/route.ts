import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { recomputeLessonStatus } from "@/features/progress";
import { evaluateAchievements } from "@/features/achievements";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Đánh dấu thủ công "đã hiểu" một lỗi sai (hoặc mở lại). */
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = Number((await ctx.params).id);
  const { resolved } = await readJson<{ resolved: boolean }>(req);
  const user = await getUser();
  const m = await prisma.mistakeRecord.findFirst({ where: { id, userId: user.id } });
  if (!m) return fail("Không tìm thấy", 404);
  await prisma.mistakeRecord.update({ where: { id }, data: { resolved: !!resolved, resolvedAt: resolved ? new Date() : null } });
  await recomputeLessonStatus(user.id, m.lessonId);
  await evaluateAchievements(user.id);
  return ok();
});
