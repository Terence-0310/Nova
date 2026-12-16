import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

const TYPES = ["STUDY_TIME", "FLASHCARD_DUE", "RESUME_LESSON", "STREAK_KEEPER"];

export const POST = handle(async (req: Request) => {
  const b = await readJson<{ type: string; label?: string; time: string; days?: string }>(req);
  if (!TYPES.includes(b.type)) return fail("Loại nhắc nhở không hợp lệ");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) return fail("Giờ nhắc cần dạng HH:MM");
  const user = await getUser();
  const count = await prisma.reminder.count({ where: { userId: user.id } });
  if (count >= 12) return fail("Tối đa 12 lịch nhắc — ít mà đều sẽ hiệu quả hơn.");
  const reminder = await prisma.reminder.create({
    data: { userId: user.id, type: b.type, label: b.label?.trim() || "Nhắc học", time: b.time, days: b.days || "0,1,2,3,4,5,6" },
  });
  return ok({ reminder }, 201);
});
