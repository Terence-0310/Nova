import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { computeStreak } from "@/lib/streak";
import { evaluateAchievements } from "./achievements";
import { syncRewards } from "./rewards";

export interface ActivityDelta {
  seconds?: number;
  lessonsCompleted?: number;
  sectionsDone?: number;
  cardsReviewed?: number;
  quizzesTaken?: number;
}

/**
 * Ghi nhận hoạt động học vào StreakRecord của hôm nay (1 bản ghi/ngày).
 * Mọi hoạt động thật (đọc bài, làm quiz, ôn thẻ, focus) đều đi qua đây →
 * streak, mục tiêu ngày, biểu đồ đều tính từ dữ liệu này.
 */
export async function recordActivity(userId: number, delta: ActivityDelta) {
  const date = dayKey();
  const rec = await prisma.streakRecord.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date },
    update: {},
  });

  const totalSec = rec.secondsBuffer + Math.max(0, Math.round(delta.seconds ?? 0));
  const addMinutes = Math.floor(totalSec / 60);
  const updated = await prisma.streakRecord.update({
    where: { id: rec.id },
    data: {
      minutes: { increment: addMinutes },
      secondsBuffer: totalSec % 60,
      lessonsCompleted: { increment: delta.lessonsCompleted ?? 0 },
      sectionsDone: { increment: delta.sectionsDone ?? 0 },
      cardsReviewed: { increment: delta.cardsReviewed ?? 0 },
      quizzesTaken: { increment: delta.quizzesTaken ?? 0 },
    },
  });

  await checkDailyGoal(userId, updated.minutes, updated.cardsReviewed);
  const unlocked = await evaluateAchievements(userId);
  // Sau huy hiệu: huy hiệu mới mở cũng là nguồn thưởng sao
  const rewards = await syncRewards(userId);
  return { record: updated, unlocked, rewards };
}

export async function ensureDailyGoal(userId: number) {
  const date = dayKey();
  const settings = await prisma.userSettings.findUnique({ where: { userId } });
  return prisma.dailyGoal.upsert({
    where: { userId_date: { userId, date } },
    create: {
      userId,
      date,
      targetMinutes: settings?.dailyGoalMinutes ?? 20,
      targetCards: settings?.dailyGoalCards ?? 10,
    },
    update: {},
  });
}

async function checkDailyGoal(userId: number, minutes: number, cards: number) {
  const goal = await ensureDailyGoal(userId);
  if (goal.completedAt) return;
  if (minutes >= goal.targetMinutes) {
    await prisma.dailyGoal.update({ where: { id: goal.id }, data: { completedAt: new Date() } });
    await prisma.notification.upsert({
      where: { dedupeKey: `goal-${userId}-${goal.date}` },
      create: {
        userId,
        type: "GOAL",
        title: "Hoàn thành mục tiêu hôm nay 🎉",
        body: `Bạn đã học ${minutes} phút${cards ? ` và ôn ${cards} thẻ` : ""}. Nghỉ ngơi xứng đáng — hoặc học thêm nếu đang hứng!`,
        link: "/analytics",
        dedupeKey: `goal-${userId}-${goal.date}`,
      },
      update: {},
    });
    await logActivity(userId, "GOAL", `Hoàn thành mục tiêu ${goal.targetMinutes} phút hôm nay`);
  }
}

export async function logActivity(userId: number, type: string, message: string, meta: object = {}) {
  return prisma.activityLog.create({ data: { userId, type, message, meta: JSON.stringify(meta) } });
}

export async function getStreak(userId: number) {
  const rows = await prisma.streakRecord.findMany({
    where: { userId, OR: [{ minutes: { gt: 0 } }, { sectionsDone: { gt: 0 } }, { cardsReviewed: { gt: 0 } }, { quizzesTaken: { gt: 0 } }] },
    select: { date: true },
  });
  return computeStreak(rows.map((r) => r.date));
}
