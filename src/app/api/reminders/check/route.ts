import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { checkReminders } from "@/features/reminders";
import { deliver, rememberOrigin } from "@/server/delivery";
import { requestOrigin } from "@/lib/request-origin";
import { handle, ok, readJson } from "@/lib/api-server";

/**
 * Trình duyệt gọi mỗi phút khi app đang mở: xét lời nhắc (máy chủ cũng tự xét mỗi phút),
 * gửi qua thông báo đẩy/email, và trả về các thông báo mới kể từ afterId để hiện toast.
 */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const { afterId } = await readJson<{ afterId?: number }>(req);
  void rememberOrigin(await requestOrigin());
  const r = await checkReminders(user.id);
  for (const n of r.created) await deliver(n);
  const latest = await prisma.notification.findFirst({ where: { userId: user.id }, orderBy: { id: "desc" }, select: { id: true } });
  const fresh =
    typeof afterId === "number"
      ? await prisma.notification.findMany({ where: { userId: user.id, id: { gt: afterId } }, orderBy: { id: "asc" }, take: 5, select: { id: true, title: true, body: true, link: true } })
      : [];
  return ok({ created: fresh, latestId: latest?.id ?? 0, ctx: r.ctx });
});
