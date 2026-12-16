import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle } from "@/lib/api-server";

/** Xuất toàn bộ dữ liệu cá nhân dạng JSON (đọc được, mang đi nơi khác được). */
export const GET = handle(async () => {
  const user = await getUser();
  const where = { userId: user.id };
  const [progress, sessions, attempts, flashcardStates, reviews, mistakes, notes, resources, bookmarks, streak, reminders, achievements, userCards] = await Promise.all([
    prisma.lessonProgress.findMany({ where, include: { lesson: { select: { slug: true, title: true } } } }),
    prisma.studySession.findMany({ where }),
    prisma.quizAttempt.findMany({ where, include: { answers: true } }),
    prisma.flashcardState.findMany({ where }),
    prisma.flashcardReview.findMany({ where }),
    prisma.mistakeRecord.findMany({ where }),
    prisma.note.findMany({ where }),
    prisma.resource.findMany({ where }),
    prisma.bookmark.findMany({ where }),
    prisma.streakRecord.findMany({ where }),
    prisma.reminder.findMany({ where }),
    prisma.userAchievement.findMany({ where, include: { achievement: { select: { code: true, title: true } } } }),
    prisma.flashcard.findMany({ where: { ownerId: user.id } }),
  ]);
  const { passwordHash: _pw, ...profile } = user;
  const body = JSON.stringify(
    { exportedAt: new Date(), app: "Nova Academy", version: 2, user: profile, progress, sessions, attempts, flashcardStates, reviews, mistakes, notes, resources, bookmarks, streak, reminders, achievements, userCards },
    null,
    2,
  );
  const date = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="nova-academy-export-${date}.json"` },
  });
});
