import { prisma } from "@/lib/db";
import { schedule, type Rating } from "@/lib/srs";
import { recordActivity, logActivity } from "./activity";

/** Đưa flashcards của một bài vào lịch ôn (đến hạn ngay). Idempotent. */
export async function enrollLessonCards(userId: number, lessonId: number) {
  const cards = await prisma.flashcard.findMany({ where: { lessonId, userCreated: false }, select: { id: true } });
  const existing = await prisma.flashcardState.findMany({ where: { userId, flashcardId: { in: cards.map((c) => c.id) } }, select: { flashcardId: true } });
  const have = new Set(existing.map((e) => e.flashcardId));
  const toAdd = cards.filter((c) => !have.has(c.id));
  if (toAdd.length) {
    await prisma.flashcardState.createMany({ data: toAdd.map((c) => ({ userId, flashcardId: c.id, dueAt: new Date() })) });
  }
  return toAdd.length;
}

export async function reviewCard(userId: number, flashcardId: number, rating: Rating) {
  const state =
    (await prisma.flashcardState.findUnique({ where: { userId_flashcardId: { userId, flashcardId } } })) ??
    (await prisma.flashcardState.create({ data: { userId, flashcardId } }));
  const now = new Date();
  const next = schedule(state, rating, now);
  const updated = await prisma.flashcardState.update({
    where: { id: state.id },
    data: { ease: next.ease, intervalDays: next.intervalDays, repetitions: next.repetitions, lapses: next.lapses, dueAt: next.dueAt, lastReviewedAt: now },
  });
  await prisma.flashcardReview.create({ data: { userId, flashcardId, rating, prevInterval: state.intervalDays, newInterval: next.intervalDays, reviewedAt: now } });
  const { unlocked, record } = await recordActivity(userId, { cardsReviewed: 1 });
  if (record.cardsReviewed === 1 || record.cardsReviewed % 10 === 0) await logActivity(userId, "REVIEW", `Đã ôn ${record.cardsReviewed} flashcards hôm nay`);
  return { state: updated, unlocked };
}
