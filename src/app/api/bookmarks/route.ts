import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { lessonExists } from "@/features/progress";


/** Bật/tắt đánh dấu bài học. */
export const POST = handle(async (req: Request) => {
  const { lessonId: raw } = await readJson<{ lessonId?: unknown }>(req);
  const user = await getUser();
  const lessonId = Number(raw);
  if (!Number.isInteger(lessonId) || lessonId <= 0 || !(await lessonExists(lessonId))) return fail("Không tìm thấy bài học", 404);
  const where = { userId_lessonId: { userId: user.id, lessonId } };
  const existing = await prisma.bookmark.findUnique({ where });
  if (existing) {
    await prisma.bookmark.delete({ where });
    return ok({ bookmarked: false });
  }
  await prisma.bookmark.create({ data: { userId: user.id, lessonId } });
  return ok({ bookmarked: true });
});
