/**
 * Lưới lịch tháng (tuần bắt đầu Thứ Hai, theo cách đọc lịch ở Việt Nam). Logic thuần, có unit test.
 * Ô trống trước ngày 1 và sau ngày cuối là `null` để lưới luôn đủ tuần (7 cột).
 */
const pad = (n: number) => String(n).padStart(2, "0");

export interface YearMonth {
  year: number;
  /** 0–11 */
  month: number;
}

export function monthOf(key: string): YearMonth {
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) - 1 };
}

export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const m = year * 12 + month + delta;
  return { year: Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
}

export function monthCells({ year, month }: YearMonth): (string | null)[] {
  // Phép tính lịch thuần trên UTC: không phụ thuộc múi giờ máy
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // CN=0 → 6, T2=1 → 0
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const WEEK_HEAD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
