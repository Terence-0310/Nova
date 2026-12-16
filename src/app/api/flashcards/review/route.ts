import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { reviewCard } from "@/features/flashcards";
import { RATINGS, type Rating } from "@/lib/srs";
import { fail, handle, ok, readJson } from "@/lib/api-server";

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ flashcardId: number; rating: Rating }>(req);
  if (!RATINGS.includes(b.rating)) return fail("Đánh giá không hợp lệ");
  const user = await getUser();
  const card = await prisma.flashcard.findUnique({ where: { id: Number(b.flashcardId) } });
  if (!card || (card.userCreated && card.ownerId !== user.id)) return fail("Không tìm thấy thẻ", 404);
  const r = await reviewCard(user.id, card.id, b.rating);
  const due = await prisma.flashcardState.count({ where: { userId: user.id, dueAt: { lte: new Date() } } });
  return ok({ state: r.state, unlocked: r.unlocked, due });
});
