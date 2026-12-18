import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { evaluateAchievements } from "./achievements";
import { syncRewards } from "./rewards";
import { applyShields, getStreakView } from "./streak-shield";

/**
 * `upsert` với `update: {}` của Prisma đọc trước rồi mới chèn: hai request đồng thời (hai tab, hai lần gọi API
 * cùng lúc) có thể cùng chèn và một bên dính lỗi unique P2002. Khi đó bản ghi đã có → đọc lại là đủ.
 */
async function upsertOnce<T>(upsert: () => Promise<T>, find: () => Promise<T | null>): Promise<T> {
  try {
    return await upsert();
  } catch (e) {
    if ((e as { code?: string })?.code !== "P2002") throw e;
    const found = await find();
    if (!found) throw e;
    return found;
  }
}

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
  const rec = await upsertOnce(
    () => prisma.streakRecord.upsert({ where: { userId_date: { userId, date } }, create: { userId, date }, update: {} }),
    () => prisma.streakRecord.findUnique({ where: { userId_date: { userId, date } } }),
  );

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
  // Có học thật hôm nay → khiên che các ngày lỡ (nếu đủ khiên) TRƯỚC khi tính huy hiệu và mốc streak
  const studied = updated.minutes > 0 || updated.sectionsDone > 0 || updated.cardsReviewed > 0 || updated.quizzesTaken > 0;
  const shielded = studied ? await applyShields(userId) : [];
  if (shielded.length) {
    const list = shielded.map((d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`).join(", ");
    await logActivity(userId, "SHIELD_USED", `Khiên chuỗi đã giữ chuỗi cho ngày ${list}`, { dates: shielded });
  }
  const unlocked = await evaluateAchievements(userId);
  // Sau huy hiệu: huy hiệu mới mở cũng là nguồn thưởng sao
  const rewards = await syncRewards(userId);
  return { record: updated, unlocked, rewards, shielded };
}

export async function ensureDailyGoal(userId: number) {
  const date = dayKey();
  const settings = await prisma.userSettings.findUnique({ where: { userId } });
  return upsertOnce(
    () =>
      prisma.dailyGoal.upsert({
        where: { userId_date: { userId, date } },
        create: {
          userId,
          date,
          targetMinutes: settings?.dailyGoalMinutes ?? 20,
          targetCards: settings?.dailyGoalCards ?? 10,
        },
        update: {},
      }),
    () => prisma.dailyGoal.findUnique({ where: { userId_date: { userId, date } } }),
  );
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

/** Streak hiển thị (gồm khiên đang bảo vệ). Chỉ đọc. */
export async function getStreak(userId: number) {
  return (await getStreakView(userId)).streak;
}
