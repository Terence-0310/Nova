import { prisma } from "@/lib/db";
import { addDays, dayKey, lastNDays, shiftDayKey, startOfWeek, weekdayLabel } from "@/lib/dates";
import { computeStreak, weeklyConsistency } from "@/lib/streak";
import { isMature } from "@/lib/srs";
import { ACHIEVEMENTS } from "@/lib/achievements-def";
import { getRoadmap } from "./progress";
import { getAchievementMetrics } from "./achievements";
import { ensureDailyGoal } from "./activity";
import { getWeekPlan } from "./plan";

function isActive(r: { minutes: number; sectionsDone: number; cardsReviewed: number; quizzesTaken: number }) {
  return r.minutes > 0 || r.sectionsDone > 0 || r.cardsReviewed > 0 || r.quizzesTaken > 0;
}

export async function getWeekComparison(userId: number) {
  const thisWeekStart = dayKey(startOfWeek());
  const lastWeekStart = shiftDayKey(thisWeekStart, -7);
  const today = dayKey();
  const daysIntoWeek = Math.round((new Date().getTime() - startOfWeek().getTime()) / 86400000); // 0..6
  const sameDayLastWeek = shiftDayKey(lastWeekStart, daysIntoWeek);
  const recs = await prisma.streakRecord.findMany({ where: { userId, date: { gte: lastWeekStart } } });
  const thisWeek = recs.filter((r) => r.date >= thisWeekStart && r.date <= today);
  const lastWeekToDate = recs.filter((r) => r.date >= lastWeekStart && r.date <= sameDayLastWeek);
  const lastWeekFull = recs.filter((r) => r.date >= lastWeekStart && r.date < thisWeekStart);
  const sum = (a: typeof recs, k: "minutes" | "lessonsCompleted" | "cardsReviewed") => a.reduce((s, r) => s + r[k], 0);
  return {
    thisWeekMinutes: sum(thisWeek, "minutes"),
    lastWeekMinutesToDate: sum(lastWeekToDate, "minutes"),
    lastWeekMinutes: sum(lastWeekFull, "minutes"),
    thisWeekLessons: sum(thisWeek, "lessonsCompleted"),
    thisWeekCards: sum(thisWeek, "cardsReviewed"),
    thisWeekDays: thisWeek.filter(isActive).length,
  };
}

export async function getDashboardData(userId: number) {
  const now = new Date();
  const today = dayKey(now);
  const fourteen = lastNDays(14, now);

  const [roadmap, records, settings, goal, dueCards, lastAttempt, mistakes, notes, resourceCount, noteCount, bookmarkCount, cardsCount, activity, achievementsUnlocked, reflection, unreadCount, week] =
    await Promise.all([
      getRoadmap(userId),
      prisma.streakRecord.findMany({ where: { userId }, orderBy: { date: "asc" } }),
      prisma.userSettings.findUnique({ where: { userId } }),
      ensureDailyGoal(userId),
      prisma.flashcardState.count({ where: { userId, dueAt: { lte: now } } }),
      prisma.quizAttempt.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, include: { quiz: { include: { lesson: { select: { title: true, slug: true } } } } } }),
      prisma.mistakeRecord.findMany({ where: { userId, resolved: false }, include: { lesson: { select: { title: true, slug: true } } } }),
      prisma.note.findMany({ where: { userId, type: { not: "REFLECTION" } }, orderBy: { updatedAt: "desc" }, take: 4, include: { lesson: { select: { title: true, slug: true } } } }),
      prisma.resource.count({ where: { userId } }),
      prisma.note.count({ where: { userId } }),
      prisma.bookmark.count({ where: { userId } }),
      prisma.flashcardState.count({ where: { userId } }),
      prisma.activityLog.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 6 }),
      prisma.userAchievement.count({ where: { userId } }),
      prisma.note.findFirst({ where: { userId, type: "REFLECTION", createdAt: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) } } }),
      prisma.notification.count({ where: { userId, read: false } }),
      getWeekComparison(userId),
    ]);

  const activeDays = records.filter(isActive).map((r) => r.date);
  const streak = computeStreak(activeDays, today);
  const plan = await getWeekPlan(userId, roadmap, settings);
  const todayRec = records.find((r) => r.date === today);
  const recMap = new Map(records.map((r) => [r.date, r]));

  // Chủ đề còn yếu: gom lỗi chưa khắc phục theo bài + bài NEEDS_REVIEW
  const weakMap = new Map<string, { slug: string; title: string; mistakes: number; status?: string; score?: number | null }>();
  for (const m of mistakes) {
    const w = weakMap.get(m.lesson.slug) ?? { slug: m.lesson.slug, title: m.lesson.title, mistakes: 0 };
    w.mistakes++;
    weakMap.set(m.lesson.slug, w);
  }
  for (const l of roadmap.lessons.filter((l) => l.status === "NEEDS_REVIEW")) {
    const w = weakMap.get(l.slug) ?? { slug: l.slug, title: l.title, mistakes: 0 };
    w.status = l.status;
    w.score = l.lastScore;
    weakMap.set(l.slug, w);
  }
  const weakTopics = [...weakMap.values()].sort((a, b) => (b.status ? 1 : 0) - (a.status ? 1 : 0) || b.mistakes - a.mistakes).slice(0, 4);

  return {
    roadmap,
    plan,
    streak,
    weekly: weeklyConsistency(activeDays, today),
    week,
    settings,
    goal,
    today: {
      minutes: todayRec?.minutes ?? 0,
      cards: todayRec?.cardsReviewed ?? 0,
      sections: todayRec?.sectionsDone ?? 0,
      lessons: todayRec?.lessonsCompleted ?? 0,
      quizzes: todayRec?.quizzesTaken ?? 0,
    },
    chart: fourteen.map((d) => ({ date: d, label: `${weekdayLabel(d)} ${d.slice(8)}/${d.slice(5, 7)}`, minutes: recMap.get(d)?.minutes ?? 0, isToday: d === today })),
    dueCards,
    lastAttempt: lastAttempt
      ? { score: lastAttempt.score, lesson: lastAttempt.quiz?.lesson ?? null, kind: lastAttempt.kind, createdAt: lastAttempt.createdAt }
      : null,
    weakTopics,
    reviewLessons: roadmap.lessons.filter((l) => l.status === "NEEDS_REVIEW").slice(0, 3),
    recentNotes: notes,
    vault: { notes: noteCount, resources: resourceCount, bookmarks: bookmarkCount, cards: cardsCount },
    activity,
    achievementsUnlocked,
    achievementsTotal: ACHIEVEMENTS.length,
    reflection,
    unreadCount,
  };
}

export async function getAnalytics(userId: number) {
  const now = new Date();
  const today = dayKey(now);
  const [records, attempts, states, roadmap, metrics, unlocked, sessions] = await Promise.all([
    prisma.streakRecord.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.quizAttempt.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { quiz: { include: { lesson: { select: { title: true } } } } } }),
    prisma.flashcardState.findMany({ where: { userId } }),
    getRoadmap(userId),
    getAchievementMetrics(userId),
    prisma.userAchievement.findMany({ where: { userId }, include: { achievement: true } }),
    prisma.studySession.findMany({ where: { userId }, select: { type: true, durationSec: true } }),
  ]);
  const recMap = new Map(records.map((r) => [r.date, r]));
  const activeDays = records.filter(isActive).map((r) => r.date);

  // Heatmap 12 tuần, cột = tuần (T2..CN)
  const start = addDays(startOfWeek(now), -7 * 11);
  const heatmap: { date: string; minutes: number; future: boolean }[][] = [];
  for (let w = 0; w < 12; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const key = dayKey(addDays(start, w * 7 + d));
      col.push({ date: key, minutes: recMap.get(key)?.minutes ?? 0, future: key > today });
    }
    heatmap.push(col);
  }

  const thirty = lastNDays(30, now).map((d) => ({
    date: d,
    label: `${d.slice(8)}/${d.slice(5, 7)}`,
    minutes: recMap.get(d)?.minutes ?? 0,
    cards: recMap.get(d)?.cardsReviewed ?? 0,
  }));

  const byType = new Map<string, number>();
  sessions.forEach((s) => byType.set(s.type, (byType.get(s.type) ?? 0) + s.durationSec));

  const unlockedMap = new Map(unlocked.map((u) => [u.achievement.code, u.unlockedAt]));
  return {
    streak: computeStreak(activeDays, today),
    weekly: weeklyConsistency(activeDays, today),
    week: await getWeekComparison(userId),
    heatmap,
    thirty,
    totalMinutes: records.reduce((s, r) => s + r.minutes, 0),
    activeDaysCount: activeDays.length,
    quizScores: attempts.map((a, i) => ({
      n: i + 1,
      score: a.score,
      label: a.kind === "MISTAKE_REVIEW" ? "Ôn lỗi sai" : a.quiz?.lesson.title ?? "Quiz",
      date: a.createdAt.toLocaleDateString("vi-VN"),
    })),
    avgScore: attempts.length ? Math.round(attempts.reduce((s, a) => s + a.score, 0) / attempts.length) : null,
    cards: {
      total: states.length,
      mature: states.filter((s) => isMature(s)).length,
      learning: states.filter((s) => s.repetitions > 0 && !isMature(s)).length,
      fresh: states.filter((s) => s.repetitions === 0).length,
      due: states.filter((s) => s.dueAt <= now).length,
    },
    roadmap,
    timeByType: [...byType.entries()].map(([type, sec]) => ({ type, minutes: Math.round(sec / 60) })),
    achievements: ACHIEVEMENTS.map((a) => ({
      ...a,
      current: Math.min(metrics[a.metric], a.threshold),
      unlockedAt: unlockedMap.get(a.code) ?? null,
    })),
  };
}
