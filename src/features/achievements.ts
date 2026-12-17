import { prisma } from "@/lib/db";
import { ACHIEVEMENTS, type AchievementMetric } from "@/lib/achievements-def";
import { computeStreak } from "@/lib/streak";
import { shieldedDays } from "./streak-shield";
import { DONE_STATUSES } from "@/lib/progress-logic";

/** Tính các chỉ số dùng cho huy hiệu từ dữ liệu thật. */
export async function getAchievementMetrics(userId: number): Promise<Record<AchievementMetric, number>> {
  const [records, progress, lessonsByModule, attempts, perfect, cards, notes, resources, fixed, shielded] = await Promise.all([
    prisma.streakRecord.findMany({ where: { userId }, select: { date: true, minutes: true, sectionsDone: true, cardsReviewed: true, quizzesTaken: true } }),
    prisma.lessonProgress.findMany({ where: { userId }, select: { status: true, maxSection: true, lesson: { select: { chapter: { select: { moduleId: true } } } } } }),
    prisma.lesson.findMany({ select: { chapter: { select: { moduleId: true } } } }),
    prisma.quizAttempt.count({ where: { userId } }),
    prisma.quizAttempt.count({ where: { userId, score: 100 } }),
    prisma.flashcardReview.count({ where: { userId } }),
    prisma.note.count({ where: { userId } }),
    prisma.resource.count({ where: { userId } }),
    prisma.mistakeRecord.count({ where: { userId, resolved: true } }),
    shieldedDays(userId),
  ]);

  const active = records.filter((r) => r.minutes > 0 || r.sectionsDone > 0 || r.cardsReviewed > 0 || r.quizzesTaken > 0);
  const streak = computeStreak(active.map((r) => r.date), undefined, shielded);

  const totalPerModule = new Map<number, number>();
  lessonsByModule.forEach((l) => totalPerModule.set(l.chapter.moduleId, (totalPerModule.get(l.chapter.moduleId) ?? 0) + 1));
  const donePerModule = new Map<number, number>();
  progress
    .filter((p) => DONE_STATUSES.includes(p.status as never))
    .forEach((p) => donePerModule.set(p.lesson.chapter.moduleId, (donePerModule.get(p.lesson.chapter.moduleId) ?? 0) + 1));
  let modulesCompleted = 0;
  totalPerModule.forEach((total, id) => {
    if ((donePerModule.get(id) ?? 0) >= total) modulesCompleted++;
  });

  return {
    sectionsDone: progress.reduce((s, p) => s + (p.maxSection > 0 ? p.maxSection : 0), 0),
    lessonsPassed: progress.filter((p) => DONE_STATUSES.includes(p.status as never)).length,
    modulesCompleted,
    streak: streak.longest,
    perfectQuizzes: perfect,
    quizAttempts: attempts,
    cardsReviewed: cards,
    vaultItems: notes + resources,
    totalMinutes: records.reduce((s, r) => s + r.minutes, 0),
    mistakesFixed: fixed,
  };
}

/** Đảm bảo bảng Achievement có đủ định nghĩa (idempotent). */
export async function syncAchievementDefs() {
  for (const a of ACHIEVEMENTS) {
    await prisma.achievement.upsert({
      where: { code: a.code },
      create: { code: a.code, title: a.title, description: a.description, icon: a.icon, category: a.category, threshold: a.threshold },
      update: { title: a.title, description: a.description, icon: a.icon, category: a.category, threshold: a.threshold },
    });
  }
}

/** Kiểm tra & mở khóa huy hiệu mới. Trả về danh sách vừa mở khóa. */
export async function evaluateAchievements(userId: number, { notify = true } = {}) {
  const metrics = await getAchievementMetrics(userId);
  const all = await prisma.achievement.findMany({ include: { users: { where: { userId } } } });
  if (all.length < ACHIEVEMENTS.length) {
    await syncAchievementDefs();
    return evaluateAchievements(userId, { notify });
  }
  const unlocked: string[] = [];
  for (const def of ACHIEVEMENTS) {
    const row = all.find((a) => a.code === def.code);
    if (!row || row.users.length) continue;
    if (metrics[def.metric] >= def.threshold) {
      // Request song song có thể cùng mở một huy hiệu: chỉ request chèn được dòng mới mới
      // thông báo/ghi nhật ký; request còn lại bỏ qua thay vì lỗi unique (P2002 → 500).
      const { count } = await prisma.userAchievement.createMany({ data: [{ userId, achievementId: row.id }], skipDuplicates: true });
      if (count === 0) continue;
      unlocked.push(def.title);
      if (notify) {
        await prisma.notification.create({
          data: {
            userId,
            type: "ACHIEVEMENT",
            title: `Mở khóa: ${def.title}`,
            body: def.description + ". Thành quả này là của bạn — được lưu lại mãi mãi.",
            link: "/analytics#achievements",
            dedupeKey: `ach-${userId}-${def.code}`,
          },
        }).catch(() => undefined);
      }
      await prisma.activityLog.create({ data: { userId, type: "ACHIEVEMENT", message: `Mở khóa huy hiệu “${def.title}”` } });
    }
  }
  return unlocked;
}
