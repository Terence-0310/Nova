import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { handle, ok, readJson } from "@/lib/api-server";

export const GET = handle(async (req: Request) => {
  const user = await getUser();
  const take = Math.min(100, Number(new URL(req.url).searchParams.get("take")) || 30);
  const items = await prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take });
  const unread = await prisma.notification.count({ where: { userId: user.id, read: false } });
  return ok({ items, unread });
});

export const PATCH = handle(async (req: Request) => {
  const b = await readJson<{ all?: boolean }>(req);
  const user = await getUser();
  if (b.all) await prisma.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
  return ok();
});

/** Xóa thông báo đã đọc */
export const DELETE = handle(async () => {
  const user = await getUser();
  const r = await prisma.notification.deleteMany({ where: { userId: user.id, read: true } });
  return ok({ deleted: r.count });
});
