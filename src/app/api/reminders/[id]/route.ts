import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  const b = await readJson<{ enabled?: boolean; time?: string; label?: string; days?: string }>(req);
  if (b.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time)) return fail("Giờ nhắc cần dạng HH:MM");
  const r = await prisma.reminder.findFirst({ where: { id, userId: user.id } });
  if (!r) return fail("Không tìm thấy lịch nhắc", 404);
  const reminder = await prisma.reminder.update({
    where: { id },
    // đổi giờ → cho phép nhắc lại trong hôm nay
    data: { enabled: b.enabled, time: b.time, label: b.label, days: b.days, lastFiredDate: b.time && b.time !== r.time ? null : undefined },
  });
  return ok({ reminder });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  await prisma.reminder.deleteMany({ where: { id, userId: user.id } });
  return ok();
});
