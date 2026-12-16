/**
 * Kế hoạch 7 ngày tới – logic thuần.
 * Nguyên tắc: học đều (chỉ xếp vào số ngày/tuần đã chọn), mỗi ngày không vượt quá quỹ phút,
 * luôn chừa ~1/3 thời gian để ôn flashcards đến hạn, bài đang dở/cần ôn được ưu tiên trước bài mới.
 */
export interface PlanLesson {
  slug: string;
  title: string;
  minutes: number;
  status: string;
}

export interface PlanDay {
  date: string; // YYYY-MM-DD
  study: boolean;
  lessons: { slug: string; title: string; minutes: number; kind: "continue" | "review" | "new" }[];
  reviewCards: number;
  minutes: number;
}

/** Chọn ngày học trong tuần: rải đều `daysPerWeek` ngày trên 7 ngày, ngày đầu tiên (hôm nay) luôn là ngày học. */
export function studyDayMask(daysPerWeek: number): boolean[] {
  const n = Math.max(1, Math.min(7, Math.round(daysPerWeek)));
  const mask = Array(7).fill(false);
  for (let i = 0; i < n; i++) mask[Math.floor((i * 7) / n)] = true;
  return mask;
}

export function buildWeekPlan(input: {
  dates: string[]; // 7 ngày, bắt đầu từ hôm nay
  queue: PlanLesson[]; // bài theo thứ tự lộ trình
  dailyMinutes: number;
  daysPerWeek: number;
  dueByDay: number[]; // số thẻ đến hạn mỗi ngày (ngày 0 gồm cả thẻ quá hạn)
  cardsPerDay: number;
}): PlanDay[] {
  const mask = studyDayMask(input.daysPerWeek);
  const ordered = [
    ...input.queue.filter((l) => l.status === "IN_PROGRESS"),
    ...input.queue.filter((l) => l.status === "NEEDS_REVIEW"),
    ...input.queue.filter((l) => l.status === "NOT_STARTED"),
  ];
  let i = 0;
  let carryCards = 0;
  return input.dates.map((date, d) => {
    const due = (input.dueByDay[d] ?? 0) + carryCards;
    if (!mask[d]) {
      carryCards = due;
      return { date, study: false, lessons: [], reviewCards: 0, minutes: 0 };
    }
    const reviewCards = Math.min(due, Math.max(input.cardsPerDay, 5));
    carryCards = due - reviewCards;
    const reviewMinutes = Math.ceil(reviewCards * 0.5);
    let budget = Math.max(5, input.dailyMinutes - reviewMinutes);
    const lessons: PlanDay["lessons"] = [];
    // Luôn có ít nhất 1 bài mỗi ngày học (bài dài thì cứ chia nhiều buổi – tiến độ được lưu từng bước)
    while (i < ordered.length && (lessons.length === 0 || ordered[i].minutes <= budget)) {
      const l = ordered[i++];
      lessons.push({ slug: l.slug, title: l.title, minutes: l.minutes, kind: l.status === "IN_PROGRESS" ? "continue" : l.status === "NEEDS_REVIEW" ? "review" : "new" });
      budget -= l.minutes;
      if (budget <= 0) break;
    }
    return { date, study: true, lessons, reviewCards, minutes: lessons.reduce((a, l) => a + l.minutes, 0) + reviewMinutes };
  });
}

/** Ước tính ngày hoàn thành lộ trình theo nhịp hiện tại. */
export function estimateFinish(remainingMinutes: number, dailyMinutes: number, daysPerWeek: number) {
  const perWeek = Math.max(1, dailyMinutes * 0.67 * Math.max(1, Math.min(7, daysPerWeek))); // ~1/3 thời gian dành cho ôn tập
  const weeks = remainingMinutes / perWeek;
  return { weeks: Math.ceil(weeks * 10) / 10, days: Math.ceil(weeks * 7) };
}
