import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";
import { validDays } from "@/lib/reminder-logic";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const b = await readJson<{ enabled?: unknown; time?: unknown; label?: unknown; days?: unknown }>(req);
  if (b.time !== undefined && (typeof b.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time))) return fail("Giờ nhắc cần dạng HH:MM");
  if (b.enabled !== undefined && typeof b.enabled !== "boolean") return fail("Dữ liệu lịch nhắc không hợp lệ");
  if (b.label !== undefined && (typeof b.label !== "string" || !b.label.trim())) return fail("Tên lịch nhắc không được trống");
  if (b.days !== undefined && !validDays(b.days)) return fail("Ngày nhắc không hợp lệ");
  const r = await prisma.reminder.findFirst({ where: { id, userId: user.id } });
  if (!r) return fail("Không tìm thấy lịch nhắc", 404);
  const reminder = await prisma.reminder.update({
    where: { id },
    // đổi giờ → cho phép nhắc lại trong hôm nay
    data: {
      enabled: b.enabled as boolean | undefined,
      time: b.time as string | undefined,
      label: typeof b.label === "string" ? b.label.trim().slice(0, 60) : undefined,
      days: b.days as string | undefined,
      lastFiredDate: b.time && b.time !== r.time ? null : undefined,
    },
  });
  return ok({ reminder });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  await prisma.reminder.deleteMany({ where: { id, userId: user.id } });
  return ok();
});
