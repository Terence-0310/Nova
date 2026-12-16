/** Logic thuần của lộ trình đồ án Nova (XP, cấp độ, lịch học) – giữ đúng quy tắc của trang lo-trinh-hoc-nova.html cũ. */

export const PATH_LEVELS: [number, string][] = [
  [0, "Thực tập sinh"],
  [600, "Junior"],
  [1400, "Middle"],
  [2200, "Senior"],
  [3000, "Kiến trúc sư"],
];
/** Cần tick ≥ 80% tiêu chí mới được đánh dấu qua boss. */
export const BOSS_PASS = 0.8;

export interface PathItemLike {
  key: string;
  type: "lesson" | "lab" | "boss";
  minutes: number;
  xp: number;
  done: boolean;
}

export function levelOf(xp: number) {
  const current = [...PATH_LEVELS].reverse().find(([min]) => xp >= min) ?? PATH_LEVELS[0];
  const next = PATH_LEVELS.find(([min]) => min > xp) ?? null;
  return { name: current[1], min: current[0], next: next ? { name: next[1], min: next[0] } : null };
}

export function pathStats(items: PathItemLike[]) {
  let xp = 0;
  let max = 0;
  let done = 0;
  for (const it of items) {
    max += it.xp;
    if (it.done) {
      xp += it.xp;
      done++;
    }
  }
  return { xp, max, done, total: items.length, percent: max ? Math.round((xp / max) * 100) : 0, level: levelOf(xp) };
}

/** Chia đều các mục vào `days` ngày theo số phút: trả về ngày (1-based) của từng mục. */
export function schedule(items: { key: string; minutes: number }[], days: number) {
  const total = items.reduce((a, x) => a + x.minutes, 0);
  const budget = Math.max(1, Math.ceil(total / Math.max(1, days)));
  const day: Record<string, number> = {};
  let cum = 0;
  for (const it of items) {
    day[it.key] = Math.min(days, Math.floor(cum / budget) + 1);
    cum += it.minutes;
  }
  return { day, budget, total };
}

/** Ngày thứ mấy của lộ trình (1-based) tính từ ngày bắt đầu YYYY-MM-DD. */
export function dayIndex(start: string, today: string) {
  const a = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  const b = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  return Math.floor((b - a) / 86400000) + 1;
}

export function bossPassed(crit: boolean[], total: number) {
  return total > 0 && crit.filter(Boolean).length / total >= BOSS_PASS;
}
