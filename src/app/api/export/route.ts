import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle } from "@/lib/api-server";

/** Xuất toàn bộ dữ liệu cá nhân dạng JSON (đọc được, mang đi nơi khác được). */
export const GET = handle(async () => {
  const user = await getUser();
  const where = { userId: user.id };
  const [progress, sessions, attempts, flashcardStates, reviews, mistakes, notes, resources, bookmarks, streak, reminders, achievements, userCards, enrollments, rewards, shieldUses, pathProgress, plannerProjects, plannerTasks] = await Promise.all([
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
    prisma.enrollment.findMany({ where, include: { module: { select: { slug: true, title: true } } } }),
    prisma.rewardEvent.findMany({ where, orderBy: { createdAt: "asc" } }),
    prisma.streakShieldUse.findMany({ where }),
    prisma.pathProgress.findMany({ where }),
    prisma.plannerProject.findMany({ where }),
    prisma.plannerTask.findMany({ where, include: { checklist: true } }),
  ]);
  const profile = { id: user.id, email: user.email, name: user.name, role: user.role, goal: user.goal, level: user.level, focusAreas: user.focusAreas, onboarded: user.onboarded, createdAt: user.createdAt, updatedAt: user.updatedAt, settings: user.settings };
  const body = JSON.stringify(
    { exportedAt: new Date(), app: "Nova Academy", version: 4, user: profile, progress, sessions, attempts, flashcardStates, reviews, mistakes, notes, resources, bookmarks, streak, reminders, achievements, userCards, enrollments, rewards, shieldUses, pathProgress, plannerProjects, plannerTasks },
    null,
    2,
  );
  const date = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="nova-academy-export-${date}.json"` },
  });
});
