import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle, ok, readJson } from "@/lib/api-server";

/** Bật/tắt đánh dấu bài học. */
export const POST = handle(async (req: Request) => {
  const { lessonId } = await readJson<{ lessonId: number }>(req);
  const user = await getUser();
  const where = { userId_lessonId: { userId: user.id, lessonId: Number(lessonId) } };
  const existing = await prisma.bookmark.findUnique({ where });
  if (existing) {
    await prisma.bookmark.delete({ where });
    return ok({ bookmarked: false });
  }
  await prisma.bookmark.create({ data: { userId: user.id, lessonId: Number(lessonId) } });
  return ok({ bookmarked: true });
});
