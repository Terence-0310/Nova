import { prisma } from "@/lib/db";
import { addDays, dayKey, formatDate, lastNDays, shiftDayKey, startOfDay, startOfWeek } from "@/lib/dates";
import { weeklyConsistency } from "@/lib/streak";
import { isMature } from "@/lib/srs";
import { ACHIEVEMENTS } from "@/lib/achievements-def";
import { getRoadmap } from "./progress";
import { getAchievementMetrics } from "./achievements";
import { ensureDailyGoal } from "./activity";
import { getPlannerOverview } from "./planner";
import { plannerDay, shiftDay } from "@/lib/planner";
import { getStreakView } from "./streak-shield";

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
  const plannerToday = plannerDay(now);

  const [roadmap, records, settings, goal, dueCards, mistakes, activity, achievementsUnlocked, reflection, enrollments, view, planner] = await Promise.all([
    getRoadmap(userId),
    prisma.streakRecord.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.userSettings.findUnique({ where: { userId } }),
    ensureDailyGoal(userId),
    prisma.flashcardState.count({ where: { userId, dueAt: { lte: now } } }),
    prisma.mistakeRecord.findMany({ where: { userId, resolved: false, question: { retiredAt: null } }, include: { lesson: { select: { title: true, slug: true } } } }),
    prisma.activityLog.findMany({ where: { userId, NOT: { type: { startsWith: "PLANNER" } } }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.userAchievement.count({ where: { userId } }),
    prisma.note.findFirst({ where: { userId, type: "REFLECTION", createdAt: { gte: startOfDay(now) } } }),
    prisma.enrollment.findMany({ where: { userId }, select: { moduleId: true, createdAt: true } }),
    getStreakView(userId),
    // Lịch thật (PlannerTask) cho khối "Hôm nay" và lịch tháng: 6 tuần trước → ~2 tháng tới
    getPlannerOverview(userId, shiftDay(plannerToday, -42), shiftDay(plannerToday, 62)),
  ]);

  const active = records.filter(isActive);
  const { streak, shields } = view;
  const todayRec = records.find((r) => r.date === today);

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

  // Khóa đã ghi danh, khóa vừa học gần nhất lên trước (lần mở bài cuối, rồi tới lúc ghi danh)
  const enrolledAt = new Map(enrollments.map((e) => [e.moduleId, e.createdAt.getTime()]));
  const lastSeen = (m: (typeof roadmap.modules)[number]) =>
    Math.max(0, ...m.chapters.flatMap((c) => c.lessons.map((l) => l.lastVisitedAt?.getTime() ?? 0)));
  const courses = roadmap.modules
    .filter((m) => enrolledAt.has(m.id))
    .map((m) => ({
      slug: m.slug,
      title: m.title,
      icon: m.icon,
      done: m.done,
      total: m.total,
      percent: m.percent,
      mastered: m.chapters.reduce((s, c) => s + c.lessons.filter((l) => l.status === "MASTERED").length, 0),
      seen: Math.max(lastSeen(m), enrolledAt.get(m.id)!),
    }))
    .sort((a, b) => b.seen - a.seen);

  return {
    roadmap,
    planner,
    plannerToday,
    streak,
    shields,
    settings,
    goal,
    today: {
      minutes: todayRec?.minutes ?? 0,
      cards: todayRec?.cardsReviewed ?? 0,
      sections: todayRec?.sectionsDone ?? 0,
    },
    /** Ngày có hoạt động học thật → lịch học. */
    days: Object.fromEntries(active.map((r) => [r.date, { minutes: r.minutes, cards: r.cardsReviewed, sections: r.sectionsDone }])),
    dueCards,
    weakTopics,
    courses,
    activity,
    achievementsUnlocked,
    achievementsTotal: ACHIEVEMENTS.length,
    reflection,
  };
}

export async function getAnalytics(userId: number) {
  const now = new Date();
  const today = dayKey(now);
  const [records, attempts, states, roadmap, metrics, unlocked, sessions, view] = await Promise.all([
    prisma.streakRecord.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.quizAttempt.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, include: { quiz: { include: { lesson: { select: { title: true } } } } } }),
    prisma.flashcardState.findMany({ where: { userId } }),
    getRoadmap(userId),
    getAchievementMetrics(userId),
    prisma.userAchievement.findMany({ where: { userId }, include: { achievement: true } }),
    prisma.studySession.findMany({ where: { userId }, select: { type: true, durationSec: true } }),
    getStreakView(userId),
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
    streak: view.streak,
    weekly: weeklyConsistency(activeDays, today),
    week: await getWeekComparison(userId),
    heatmap,
    thirty,
    totalMinutes: records.reduce((s, r) => s + r.minutes, 0),
    activeDaysCount: activeDays.length,
    quizScores: attempts.map((a, i) => ({
      n: i + 1,
      score: a.score,
      label: a.kind === "MISTAKE_REVIEW" ? "Ôn lỗi sai" : a.kind === "REVIEW_PRACTICE" ? "Ôn tập luyện câu hỏi" : a.kind === "KNOWLEDGE_PRACTICE" ? `Kiểm chứng · ${a.quiz?.lesson.title ?? ""}` : a.quiz?.lesson.title ?? "Quiz",
      date: formatDate(a.createdAt),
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
