import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { deliver } from "@/server/delivery";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok } from "@/lib/api-server";

/** Gửi một thông báo thử qua mọi kênh đang bật (trong app, thông báo đẩy, email). */
export const POST = handle(async () => {
  const user = await getUser();
  if (!rateLimit(`notify-test:${user.id}`, 5, 10 * 60 * 1000).ok) return fail("Gửi thử nhiều quá, đợi vài phút nhé.", 429);
  const n = await prisma.notification.create({
    data: { userId: user.id, type: "SYSTEM", title: "Thông báo thử ✅", body: "Nếu bạn thấy tin này thì Nova Academy đã nhắc bạn được rồi.", link: "/notifications" },
  });
  const r = await deliver(n, { email: true });
  return ok(r);
});
