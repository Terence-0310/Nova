import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { DONE_STATUSES } from "@/lib/progress-logic";
import { dailyQuests, earnedRewards, isTeachBack, levelFromXp, type RewardGrant } from "@/lib/rewards";
import { findPathItem } from "./path";
import { getStreakView, shieldedDays } from "./streak-shield";

const startOfToday = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

/** Dữ liệu nhiệm vụ hôm nay, đọc từ hoạt động thật. */
async function questInput(userId: number) {
  const [rec, reflections] = await Promise.all([
    prisma.streakRecord.findUnique({ where: { userId_date: { userId, date: dayKey() } }, select: { sectionsDone: true, cardsReviewed: true } }),
    prisma.note.findMany({ where: { userId, type: "REFLECTION", createdAt: { gte: startOfToday() } }, select: { content: true } }),
  ]);
  return { sectionsToday: rec?.sectionsDone ?? 0, cardsToday: rec?.cardsReviewed ?? 0, reflectedToday: reflections.some((n) => isTeachBack(n.content)) };
}

/**
 * Tính mọi phần thưởng đã đạt từ dữ liệu thật và ghi phần còn thiếu vào sổ cái.
 * An toàn khi gọi lặp lại hoặc song song: unique(userId, sourceKey) + ON CONFLICT DO NOTHING.
 * Trả về các phần thưởng thực sự vừa được ghi trong lần gọi này.
 */
export async function syncRewards(userId: number): Promise<RewardGrant[]> {
  const [lessons, pathDone, achievements, records, quests, existing, shielded] = await Promise.all([
    prisma.lessonProgress.findMany({
      where: { userId, status: { in: [...DONE_STATUSES] } },
      select: { status: true, lesson: { select: { id: true, title: true } } },
    }),
    prisma.pathProgress.findMany({ where: { userId, done: true }, select: { itemKey: true } }),
    prisma.userAchievement.findMany({ where: { userId }, select: { achievement: { select: { code: true, title: true } } } }),
    prisma.streakRecord.findMany({
      where: { userId, OR: [{ minutes: { gt: 0 } }, { sectionsDone: { gt: 0 } }, { cardsReviewed: { gt: 0 } }, { quizzesTaken: { gt: 0 } }] },
      select: { date: true },
    }),
    questInput(userId),
    prisma.rewardEvent.findMany({ where: { userId }, select: { sourceKey: true } }),
    shieldedDays(userId),
  ]);
  const have = new Set(existing.map((e) => e.sourceKey));

  // Chỉ tra cứu tên/XP cho mục lộ trình chưa được thưởng (thường 0–1 mục mỗi lần)
  const pathItems: { key: string; type: "lab" | "boss"; title: string; xp: number }[] = [];
  for (const { itemKey } of pathDone) {
    if (have.has(`path:${itemKey}`)) continue;
    const item = await findPathItem(itemKey);
    if (item?.type === "boss") pathItems.push({ key: itemKey, type: "boss", title: item.boss.title, xp: item.boss.xp });
    else if (item?.type === "lab") pathItems.push({ key: itemKey, type: "lab", title: item.lab.title, xp: item.lab.minutes });
  }

  const grants = earnedRewards({
    today: dayKey(),
    lessons: lessons.map((p) => ({ id: p.lesson.id, title: p.lesson.title, mastered: p.status === "MASTERED" })),
    pathItems,
    achievements: achievements.map((a) => a.achievement),
    activeDays: records.map((r) => r.date),
    shieldedDays: shielded,
    quests,
  }).filter((g) => !have.has(g.sourceKey));
  if (!grants.length) return [];

  // Request song song có thể đã ghi cùng khóa → ON CONFLICT bỏ qua; RETURNING chỉ trả dòng
  // do CHÍNH lần gọi này chèn, nên thông báo "vừa nhận" cũng không bị lặp.
  const written = await prisma.$queryRaw<{ sourceKey: string }[]>`
    INSERT INTO "RewardEvent" ("userId", "sourceKey", "kind", "xp", "stars", "label")
    SELECT ${userId}, k, kd, x, s, lb
    FROM unnest(${grants.map((g) => g.sourceKey)}::text[], ${grants.map((g) => g.kind)}::text[], ${grants.map((g) => g.xp)}::int[], ${grants.map((g) => g.stars)}::int[], ${grants.map((g) => g.label)}::text[]) AS t(k, kd, x, s, lb)
    ON CONFLICT ("userId", "sourceKey") DO NOTHING
    RETURNING "sourceKey"`;
  const writtenKeys = new Set(written.map((w) => w.sourceKey));
  return grants.filter((g) => writtenKeys.has(g.sourceKey));
}

/** Tổng XP, cấp, Nova Stars, nhiệm vụ hôm nay và lịch sử gần đây. Chỉ đọc. */
export async function getRewardSummary(userId: number) {
  const [totals, spent, recent, quests, view] = await Promise.all([
    prisma.rewardEvent.aggregate({ where: { userId }, _sum: { xp: true, stars: true }, _count: true }),
    prisma.rewardEvent.aggregate({ where: { userId, stars: { lt: 0 } }, _sum: { stars: true } }),
    prisma.rewardEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, kind: true, xp: true, stars: true, label: true, createdAt: true } }),
    questInput(userId),
    getStreakView(userId),
  ]);
  const xp = totals._sum.xp ?? 0;
  const stars = totals._sum.stars ?? 0; // số dư = đã nhận − đã tiêu
  const starsSpent = -(spent._sum.stars ?? 0);
  return {
    xp,
    stars,
    starsEarned: stars + starsSpent,
    starsSpent,
    level: levelFromXp(xp),
    quests: dailyQuests(quests),
    recent,
    events: totals._count,
    streak: view.streak,
    shields: view.shields,
  };
}
