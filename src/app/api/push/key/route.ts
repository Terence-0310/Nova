import { getUser } from "@/features/user";
import { vapidKeys } from "@/server/push";
import { mailEnabled } from "@/server/mail";
import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api-server";

/** Khóa công khai VAPID để trình duyệt đăng ký nhận thông báo đẩy + trạng thái các kênh gửi. */
export const GET = handle(async () => {
  const user = await getUser();
  const [{ publicKey }, devices] = await Promise.all([vapidKeys(), prisma.pushSubscription.count({ where: { userId: user.id } })]);
  return ok({ publicKey, devices, mail: mailEnabled() });
});
