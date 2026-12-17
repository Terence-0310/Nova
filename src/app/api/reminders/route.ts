import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { validDays } from "@/lib/reminder-logic";

const TYPES = ["STUDY_TIME", "FLASHCARD_DUE", "RESUME_LESSON", "STREAK_KEEPER"];

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ type: string; label?: unknown; time: string; days?: unknown }>(req);
  if (!TYPES.includes(b.type)) return fail("Loại nhắc nhở không hợp lệ");
  if (typeof b.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) return fail("Giờ nhắc cần dạng HH:MM");
  if (b.days !== undefined && b.days !== "" && !validDays(b.days)) return fail("Ngày nhắc không hợp lệ");
  const user = await getUser();
  const count = await prisma.reminder.count({ where: { userId: user.id } });
  if (count >= 12) return fail("Tối đa 12 lịch nhắc — ít mà đều sẽ hiệu quả hơn.");
  const reminder = await prisma.reminder.create({
    data: { userId: user.id, type: b.type, label: (typeof b.label === "string" && b.label.trim().slice(0, 60)) || "Nhắc học", time: b.time, days: (b.days as string) || "0,1,2,3,4,5,6" },
  });
  return ok({ reminder }, 201);
});
