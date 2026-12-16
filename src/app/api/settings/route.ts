import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { dayKey } from "@/lib/dates";
import { normalizeTrack } from "@/lib/tracks";
import { fail, handle, ok, readJson } from "@/lib/api-server";

const clamp = (v: unknown, min: number, max: number) => (v === undefined ? undefined : Math.max(min, Math.min(max, Math.round(Number(v)) || min)));

export const PATCH = handle(async (req: Request) => {
  const b = await readJson<Record<string, unknown>>(req);
  const user = await getUser();
  if (b.theme !== undefined && !["light", "dark"].includes(String(b.theme))) return fail("Giao diện không hợp lệ");
  if (b.readingFontSize !== undefined && !["sm", "md", "lg"].includes(String(b.readingFontSize))) return fail("Cỡ chữ không hợp lệ");

  const settings = await prisma.userSettings.update({
    where: { userId: user.id },
    data: {
      theme: b.theme as string | undefined,
      readingFontSize: b.readingFontSize as string | undefined,
      dailyGoalMinutes: clamp(b.dailyGoalMinutes, 5, 240),
      dailyGoalCards: clamp(b.dailyGoalCards, 0, 200),
      weeklyGoalLessons: clamp(b.weeklyGoalLessons, 1, 50),
      weeklyGoalDays: clamp(b.weeklyGoalDays, 1, 7),
      remindersEnabled: typeof b.remindersEnabled === "boolean" ? b.remindersEnabled : undefined,
      browserNotifications: typeof b.browserNotifications === "boolean" ? b.browserNotifications : undefined,
      emailReminders: typeof b.emailReminders === "boolean" ? b.emailReminders : undefined,
      maxRemindersPerDay: clamp(b.maxRemindersPerDay, 0, 10),
      pomodoroMinutes: clamp(b.pomodoroMinutes, 5, 90),
      breakMinutes: clamp(b.breakMinutes, 1, 30),
      passScore: clamp(b.passScore, 50, 100),
      activeTrack: b.activeTrack !== undefined ? normalizeTrack(b.activeTrack) : undefined,
    },
  });
  // Mục tiêu hôm nay theo cài đặt mới (nếu chưa hoàn thành)
  if (b.dailyGoalMinutes !== undefined || b.dailyGoalCards !== undefined) {
    await prisma.dailyGoal.updateMany({
      where: { userId: user.id, date: dayKey(), completedAt: null },
      data: { targetMinutes: settings.dailyGoalMinutes, targetCards: settings.dailyGoalCards },
    });
  }
  if (typeof b.name === "string" || typeof b.goal === "string") {
    await prisma.user.update({
      where: { id: user.id },
      data: { name: typeof b.name === "string" ? b.name.trim().slice(0, 40) || "Bạn" : undefined, goal: typeof b.goal === "string" ? b.goal.slice(0, 200) : undefined },
    });
  }
  return ok({ settings });
});
