import { dayKey, shiftDayKey } from "./dates";

/**
 * Streak = số ngày liên tiếp có hoạt động học.
 * - Nếu hôm nay đã học → đếm từ hôm nay lùi lại.
 * - Nếu hôm nay CHƯA học nhưng hôm qua có học → streak vẫn "sống" (đếm từ hôm qua),
 *   trạng thái `atRisk = true` để nhắc giữ streak.
 * - Nếu cả hôm nay và hôm qua đều không học → streak = 0.
 */
export interface StreakInfo {
  current: number;
  longest: number;
  studiedToday: boolean;
  atRisk: boolean;
}

export function computeStreak(activeDays: Iterable<string>, today: string = dayKey()): StreakInfo {
  const set = new Set(activeDays);
  const studiedToday = set.has(today);

  let current = 0;
  let cursor = studiedToday ? today : shiftDayKey(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = shiftDayKey(cursor, -1);
  }

  // longest
  const sorted = [...set].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && shiftDayKey(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }

  return { current, longest: Math.max(longest, current), studiedToday, atRisk: !studiedToday && current > 0 };
}

/** Số ngày có học trong 7 ngày gần nhất (gồm hôm nay). */
export function weeklyConsistency(activeDays: Iterable<string>, today: string = dayKey()): number {
  const set = new Set(activeDays);
  let n = 0;
  for (let i = 0; i < 7; i++) if (set.has(shiftDayKey(today, -i))) n++;
  return n;
}
