import { prisma } from "@/lib/db";
import { addDays, dayKey } from "@/lib/dates";
import { isDone } from "@/lib/progress-logic";
import { buildWeekPlan, estimateFinish } from "@/lib/plan-logic";
import type { Roadmap } from "./progress";

/** Kế hoạch học 7 ngày tới, xếp từ lộ trình đang chọn + lịch flashcards đến hạn. */
export async function getWeekPlan(userId: number, roadmap: Roadmap, settings: { dailyGoalMinutes: number; dailyGoalCards: number; weeklyGoalDays: number } | null) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = addDays(startOfToday, 7);
  const upcoming = await prisma.flashcardState.findMany({ where: { userId, dueAt: { lt: end } }, select: { dueAt: true } });
  const dates = Array.from({ length: 7 }, (_, i) => dayKey(addDays(startOfToday, i)));
  const dueByDay = Array(7).fill(0) as number[];
  for (const c of upcoming) {
    const idx = c.dueAt < startOfToday ? 0 : dates.indexOf(dayKey(c.dueAt));
    if (idx >= 0) dueByDay[idx]++;
  }

  const scope = roadmap.activeLessons.length ? roadmap.activeLessons : roadmap.lessons;
  const queue = scope.filter((l) => !isDone(l.status)).map((l) => ({ slug: l.slug, title: l.title, minutes: l.estMinutes, status: l.status }));
  const dailyMinutes = settings?.dailyGoalMinutes ?? 15;
  const daysPerWeek = settings?.weeklyGoalDays ?? 5;
  const days = buildWeekPlan({ dates, queue, dailyMinutes, daysPerWeek, dueByDay, cardsPerDay: settings?.dailyGoalCards ?? 10 });
  const remainingMinutes = queue.reduce((s, l) => s + l.minutes, 0);
  return { days, remainingLessons: queue.length, remainingMinutes, finish: estimateFinish(remainingMinutes, dailyMinutes, daysPerWeek), dailyMinutes, daysPerWeek };
}

export type WeekPlan = Awaited<ReturnType<typeof getWeekPlan>>;
