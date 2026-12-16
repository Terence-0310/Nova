import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { evaluateAchievements } from "@/features/achievements";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Tạo flashcard cá nhân – tự động vào lịch ôn. */
export const POST = handle(async (req: Request) => {
  const b = await readJson<{ front: string; back: string; lessonId?: number | null }>(req);
  if (!b.front?.trim() || !b.back?.trim()) return fail("Cần cả mặt trước và mặt sau nhé.");
  const user = await getUser();
  const card = await prisma.flashcard.create({
    data: { front: b.front.trim().slice(0, 500), back: b.back.trim().slice(0, 2000), lessonId: b.lessonId || null, userCreated: true, ownerId: user.id, states: { create: { userId: user.id } } },
  });
  await evaluateAchievements(user.id);
  return ok({ card }, 201);
});
