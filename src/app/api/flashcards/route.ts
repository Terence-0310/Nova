import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { evaluateAchievements } from "@/features/achievements";
import { fail, handle, ok, optionalLessonId, readJson } from "@/lib/api-server";
import { lessonExists } from "@/features/progress";


/** Tạo flashcard cá nhân – tự động vào lịch ôn. */
export const POST = handle(async (req: Request) => {
  const b = await readJson<{ front?: unknown; back?: unknown; lessonId?: unknown }>(req);
  if (typeof b.front !== "string" || typeof b.back !== "string" || !b.front.trim() || !b.back.trim()) return fail("Cần cả mặt trước và mặt sau nhé.");
  const user = await getUser();
  const lessonId = await optionalLessonId(b.lessonId, lessonExists);
  if (lessonId === false) return fail("Không tìm thấy bài học để gắn thẻ", 404);
  const card = await prisma.flashcard.create({
    data: { front: b.front.trim().slice(0, 500), back: b.back.trim().slice(0, 2000), lessonId: lessonId ?? null, userCreated: true, ownerId: user.id, states: { create: { userId: user.id } } },
  });
  await evaluateAchievements(user.id);
  return ok({ card }, 201);
});
