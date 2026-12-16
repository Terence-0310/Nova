import { prisma } from "@/lib/db";
import { addDays, dayKey } from "@/lib/dates";
import { evaluateHabits } from "@/lib/method";

/** Chỉ số tuân thủ phương pháp học của một người dùng. */
export async function getMethodReport(userId: number) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from28 = dayKey(addDays(today, -27));
  const [settings, records, quizzes7, overdueCards, totalCards, mistakesTotal, mistakesResolved, teachNotes14] = await Promise.all([
    prisma.userSettings.findUnique({ where: { userId }, select: { weeklyGoalDays: true, dailyGoalMinutes: true } }),
    prisma.streakRecord.findMany({ where: { userId, date: { gte: from28 } } }),
    prisma.quizAttempt.count({ where: { userId, createdAt: { gte: addDays(today, -6) } } }),
    prisma.flashcardState.count({ where: { userId, dueAt: { lt: today } } }),
    prisma.flashcardState.count({ where: { userId } }),
    prisma.mistakeRecord.count({ where: { userId } }),
    prisma.mistakeRecord.count({ where: { userId, resolved: true } }),
    prisma.note.count({ where: { userId, updatedAt: { gte: addDays(today, -13) }, type: { in: ["NOTE", "SUMMARY", "REFLECTION"] } } }),
  ]);
  const active = records.filter((r) => r.minutes > 0 || r.sectionsDone > 0 || r.cardsReviewed > 0 || r.quizzesTaken > 0);
  return evaluateHabits({
    activeDays28: active.length,
    weeklyGoalDays: settings?.weeklyGoalDays ?? 5,
    minutes28: active.reduce((s, r) => s + r.minutes, 0),
    dailyGoalMinutes: settings?.dailyGoalMinutes ?? 15,
    quizzes7,
    overdueCards,
    totalCards,
    mistakesTotal,
    mistakesResolved,
    teachNotes14,
  });
}
