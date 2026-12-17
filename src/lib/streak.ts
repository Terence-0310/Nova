import { dayKey, shiftDayKey } from "./dates";

/**
 * Streak = số ngày liên tiếp có hoạt động học.
 * - Nếu hôm nay đã học → đếm từ hôm nay lùi lại.
 * - Nếu hôm nay CHƯA học nhưng hôm qua có học → streak vẫn "sống" (đếm từ hôm qua),
 *   trạng thái `atRisk = true` để nhắc giữ streak.
 * - Nếu cả hôm nay và hôm qua đều không học → streak = 0.
 *
 * Ngày được bảo vệ (Khiên chuỗi): không làm đứt chuỗi nhưng KHÔNG được đếm là ngày học.
 */
export interface StreakInfo {
  current: number;
  longest: number;
  studiedToday: boolean;
  atRisk: boolean;
}

export function computeStreak(activeDays: Iterable<string>, today: string = dayKey(), protectedDays: Iterable<string> = []): StreakInfo {
  const active = new Set([...activeDays].filter((d) => d <= today));
  const bridge = new Set([...protectedDays].filter((d) => d < today && !active.has(d)));
  const alive = (d: string) => active.has(d) || bridge.has(d);
  const studiedToday = active.has(today);

  let current = 0;
  let cursor = studiedToday ? today : shiftDayKey(today, -1);
  while (alive(cursor)) {
    if (active.has(cursor)) current++;
    cursor = shiftDayKey(cursor, -1);
  }

  // longest: chạy theo ngày (ngày học + ngày được bảo vệ), chỉ cộng ngày học
  const sorted = [...active, ...bridge].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    if (!(prev && shiftDayKey(prev, 1) === d)) run = 0;
    if (active.has(d)) run++;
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
