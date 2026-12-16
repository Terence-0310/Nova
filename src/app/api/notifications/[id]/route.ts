import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle, ok, readJson } from "@/lib/api-server";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = Number((await ctx.params).id);
  const b = await readJson<{ read?: boolean }>(req);
  const user = await getUser();
  await prisma.notification.updateMany({ where: { id, userId: user.id }, data: { read: b.read ?? true } });
  return ok();
});
