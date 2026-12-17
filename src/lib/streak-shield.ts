/**
 * Khiên chuỗi (Streak Shield) — logic thuần, có unit test.
 *
 * Quy tắc:
 * - Mua bằng Nova Stars, giữ tối đa SHIELD_MAX_OWNED khiên. Mỗi khiên che đúng 1 ngày lỡ học.
 * - Khiên chỉ được DÙNG khi người dùng quay lại học, và chỉ khi đủ khiên cho MỌI ngày lỡ kể từ
 *   ngày học gần nhất. Không đủ → chuỗi đứt, khiên được giữ nguyên (không mất oan).
 * - Ngày được che giữ chuỗi nhưng không cộng vào số ngày học.
 * - Chỉ che khi phía trước có một chuỗi thật (ít nhất một ngày học), không tiêu khiên vô ích.
 */
import { shiftDayKey } from "./dates";

export const SHIELD_PRICE_STARS = 5;
export const SHIELD_MAX_OWNED = 2;

export interface ShieldState {
  /** Ngày có hoạt động học thật. */
  activeDays: Iterable<string>;
  /** Ngày đã được khiên che (đã ghi). */
  usedDays: Iterable<string>;
  /** Số khiên đang có. */
  owned: number;
  today: string;
}

/**
 * Các ngày lỡ học sẽ được che nếu người dùng học vào `today`. Rỗng khi: không lỡ ngày nào,
 * không có chuỗi phía trước, hoặc số ngày lỡ vượt số khiên đang có.
 */
export function planShieldCover(s: ShieldState): string[] {
  if (s.owned <= 0) return [];
  const active = new Set(s.activeDays);
  const used = new Set(s.usedDays);
  const alive = (d: string) => active.has(d) || used.has(d);

  // Ngày "còn sống" gần nhất trước hôm nay
  const before = [...active, ...used].filter((d) => d < s.today).sort();
  const last = before[before.length - 1];
  if (!last) return [];

  const missed: string[] = [];
  for (let d = shiftDayKey(last, 1); d < s.today; d = shiftDayKey(d, 1)) missed.push(d);
  if (missed.length === 0 || missed.length > s.owned) return [];

  // Phải có ít nhất một ngày học thật trong chuỗi đang được giữ
  let cursor = last;
  let hasStudy = false;
  while (alive(cursor)) {
    if (active.has(cursor)) {
      hasStudy = true;
      break;
    }
    cursor = shiftDayKey(cursor, -1);
  }
  return hasStudy ? missed : [];
}

/** Số khiên đang có = đã mua − đã dùng (không âm). */
export function shieldsOwned(purchased: number, used: number): number {
  return Math.max(0, purchased - used);
}

export type BuyCheck = { ok: true } | { ok: false; reason: "max" | "stars"; message: string };

/** Kiểm tra mua một khiên (server gọi lại trong transaction có khóa). */
export function canBuyShield(stars: number, owned: number): BuyCheck {
  if (owned >= SHIELD_MAX_OWNED) return { ok: false, reason: "max", message: `Bạn đang giữ tối đa ${SHIELD_MAX_OWNED} khiên.` };
  if (stars < SHIELD_PRICE_STARS) return { ok: false, reason: "stars", message: `Cần ${SHIELD_PRICE_STARS} Nova Stars, bạn đang có ${stars}.` };
  return { ok: true };
}
