import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle, ok } from "@/lib/api-server";

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = Number((await ctx.params).id);
  const user = await getUser();
  await prisma.resource.deleteMany({ where: { id, userId: user.id } });
  return ok();
});
