import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { normalizeTrack } from "@/lib/tracks";
import { getResumeTarget } from "@/features/progress";

interface Body {
  name?: string;
  goal?: string;
  level?: "ZERO" | "BEGINNER" | "REFRESH";
  dailyMinutes?: number;
  focusAreas?: string[];
  reminderTime?: string;
  track?: string;
}

export const POST = handle(async (req: Request) => {
  const b = await readJson<Body>(req);
  const user = await getUser();
  const minutes = Math.min(180, Math.max(5, Number(b.dailyMinutes) || 15));
  const time = /^\d{2}:\d{2}$/.test(b.reminderTime ?? "") ? b.reminderTime! : "20:00";
  if (b.name !== undefined && b.name.trim().length > 40) return fail("Tên hơi dài, tối đa 40 ký tự nhé.");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: b.name?.trim() || "Bạn",
      goal: b.goal?.slice(0, 200) ?? "",
      level: b.level ?? "BEGINNER",
      focusAreas: JSON.stringify(b.focusAreas ?? []),
      onboarded: true,
    },
  });
  await prisma.userSettings.update({
    where: { userId: user.id },
    data: { dailyGoalMinutes: minutes, dailyGoalCards: minutes <= 15 ? 5 : 10, weeklyGoalLessons: minutes <= 15 ? 3 : 5, activeTrack: normalizeTrack(b.track) },
  });
  // Nhắc học chính theo giờ người dùng chọn; nhắc giữ streak 90 phút sau đó
  const [h, m] = time.split(":").map(Number);
  const later = (h * 60 + m + 90) % 1440;
  const streakTime = `${String(Math.floor(later / 60)).padStart(2, "0")}:${String(later % 60).padStart(2, "0")}`;
  await prisma.reminder.updateMany({ where: { userId: user.id, type: "STUDY_TIME" }, data: { time } });
  await prisma.reminder.updateMany({ where: { userId: user.id, type: "STREAK_KEEPER" }, data: { time: streakTime } });
  // Thời lượng bài đầu lấy từ dữ liệu bài học thật (không ghi cứng)
  const first = await getResumeTarget(user.id);
  await prisma.notification.create({
    data: { userId: user.id, type: "SYSTEM", title: "Chào mừng đến Nova Academy 🎉", body: `Mục tiêu của bạn: ${minutes} phút/ngày. Hôm nay chỉ cần học bài “${first?.lesson.title ?? "đầu tiên"}” — khoảng ${first?.lesson.estMinutes ?? 10} phút.`, link: "/resume" },
  });
  await prisma.activityLog.create({ data: { userId: user.id, type: "ONBOARDING", message: "Thiết lập lộ trình học cá nhân" } });
  return ok();
});
