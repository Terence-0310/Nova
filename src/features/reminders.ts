import { prisma } from "@/lib/db";
import { dayKey } from "@/lib/dates";
import { decideReminders, reminderMessage, type ReminderContext } from "@/lib/reminder-logic";
import { getStreak } from "./activity";
import { fireTaskReminders } from "./planner";

/**
 * Được gọi định kỳ (mỗi 60s) bởi ReminderEngine phía client khi app đang mở.
 * Tạo Notification thật trong DB nếu tới giờ và điều kiện thỏa.
 */
export async function checkReminders(userId: number, now: Date = new Date()) {
  const today = dayKey(now);
  const [settings, reminders, record, dueCards, inProgress, streak, firedToday] = await Promise.all([
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.reminder.findMany({ where: { userId }, orderBy: { time: "asc" } }),
    prisma.streakRecord.findUnique({ where: { userId_date: { userId, date: today } } }),
    prisma.flashcardState.count({ where: { userId, dueAt: { lte: now } } }),
    prisma.lessonProgress.findFirst({
      where: { userId, status: "IN_PROGRESS" },
      orderBy: { lastVisitedAt: "desc" },
      include: { lesson: { select: { title: true } } },
    }),
    getStreak(userId),
    prisma.notification.count({ where: { userId, type: "REMINDER", dedupeKey: { startsWith: `rem-${today}-` } } }),
  ]);

  const ctx: ReminderContext = {
    now,
    today,
    remindersEnabled: settings?.remindersEnabled ?? true,
    firedToday,
    maxPerDay: settings?.maxRemindersPerDay ?? 3,
    minutesToday: record?.minutes ?? 0,
    goalMinutes: settings?.dailyGoalMinutes ?? 20,
    dueCards,
    inProgressLessonTitle: inProgress?.lesson.title ?? null,
    streak: streak.current,
    studiedToday: streak.studiedToday,
  };

  const decisions = decideReminders(reminders, ctx);
  const created = [];
  for (const d of decisions) {
    const r = reminders.find((x) => x.id === d.reminderId)!;
    if (d.consume) await prisma.reminder.update({ where: { id: r.id }, data: { lastFiredDate: today } });
    if (d.fire) {
      const msg = reminderMessage(r.type, ctx);
      const n = await prisma.notification
        .create({
          data: { userId, type: "REMINDER", title: msg.title, body: msg.body, link: msg.link, dedupeKey: `rem-${today}-${r.id}` },
        })
        .catch(() => null);
      if (n) created.push(n);
    }
  }
  // Nhắc theo giờ đã xếp trong Lịch & công việc: không tính vào giới hạn nhắc học/ngày (người dùng tự hẹn giờ).
  if (ctx.remindersEnabled) created.push(...(await fireTaskReminders(userId, now)));
  return { created, ctx: { dueCards, minutesToday: ctx.minutesToday, goalMinutes: ctx.goalMinutes, streak: streak.current, atRisk: streak.atRisk } };
}
