import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { computeStreak } from "@/lib/streak";
import { canBuyShield, planShieldCover, shieldsOwned, SHIELD_MAX_OWNED, SHIELD_PRICE_STARS } from "@/lib/streak-shield";

type Db = Prisma.TransactionClient | typeof prisma;

/** Khóa theo người dùng trong transaction: mua khiên và dùng khiên không chạy chồng lên nhau. */
const LOCK_NS = 7201;
const lockUser = (tx: Prisma.TransactionClient, userId: number) => tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NS}::int, ${userId}::int)`;

const ACTIVE = { OR: [{ minutes: { gt: 0 } }, { sectionsDone: { gt: 0 } }, { cardsReviewed: { gt: 0 } }, { quizzesTaken: { gt: 0 } }] };

async function load(db: Db, userId: number) {
  const [records, uses, purchases] = await Promise.all([
    db.streakRecord.findMany({ where: { userId, ...ACTIVE }, select: { date: true } }),
    db.streakShieldUse.findMany({ where: { userId }, select: { date: true }, orderBy: { date: "asc" } }),
    db.rewardEvent.count({ where: { userId, kind: "SHIELD_PURCHASE" } }),
  ]);
  const usedDays = uses.map((u) => u.date);
  return { activeDays: records.map((r) => r.date), usedDays, owned: shieldsOwned(purchases, usedDays.length) };
}

/** Ngày đã được khiên che (đã ghi) — dùng cho huy hiệu và mốc streak (chỉ dữ liệu đã ghi). */
export async function shieldedDays(userId: number) {
  return (await prisma.streakShieldUse.findMany({ where: { userId }, select: { date: true } })).map((u) => u.date);
}

/**
 * Streak để HIỂN THỊ. Chỉ đọc, không ghi gì.
 * Gồm cả ngày lỡ sẽ được che nếu người dùng học hôm nay (`pending`) — khiên chỉ thực sự bị trừ khi họ học.
 */
export async function getStreakView(userId: number) {
  const today = dayKey();
  const s = await load(prisma, userId);
  const pending = planShieldCover({ ...s, today });
  return {
    streak: computeStreak(s.activeDays, today, [...s.usedDays, ...pending]),
    shields: { owned: s.owned, max: SHIELD_MAX_OWNED, price: SHIELD_PRICE_STARS, pending, used: s.usedDays },
  };
}

/**
 * Gọi khi có hoạt động học thật hôm nay: dùng khiên che các ngày lỡ (nếu đủ khiên).
 * Idempotent: unique(userId, date) + khóa theo người dùng. Trả về các ngày vừa được che.
 */
export async function applyShields(userId: number): Promise<string[]> {
  const today = dayKey();
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const plan = planShieldCover({ ...(await load(tx, userId)), today });
    if (!plan.length) return [];
    await tx.streakShieldUse.createMany({ data: plan.map((date) => ({ userId, date })), skipDuplicates: true });
    return plan;
  });
}

export type BuyResult = { ok: true; created: boolean; owned: number; stars: number } | { ok: false; reason: "max" | "stars"; message: string };

/**
 * Mua một khiên bằng Nova Stars. `requestId` do client tạo cho MỖI lần bấm mua:
 * gửi lại cùng requestId (mạng chập chờn, bấm hai lần) không bị trừ sao lần nữa.
 */
export async function buyShield(userId: number, requestId: string): Promise<BuyResult> {
  const sourceKey = `shield:${requestId}`;
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const [sum, s, dup] = await Promise.all([
      tx.rewardEvent.aggregate({ where: { userId }, _sum: { stars: true } }),
      load(tx, userId),
      tx.rewardEvent.findUnique({ where: { userId_sourceKey: { userId, sourceKey } }, select: { id: true } }),
    ]);
    const stars = sum._sum.stars ?? 0;
    if (dup) return { ok: true, created: false, owned: s.owned, stars };
    const check = canBuyShield(stars, s.owned);
    if (!check.ok) return check;
    await tx.rewardEvent.create({ data: { userId, sourceKey, kind: "SHIELD_PURCHASE", xp: 0, stars: -SHIELD_PRICE_STARS, label: "Mua Khiên chuỗi" } });
    return { ok: true, created: true, owned: s.owned + 1, stars: stars - SHIELD_PRICE_STARS };
  });
}
