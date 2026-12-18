import { prisma } from "@/lib/db";
import { encryptField } from "@/lib/crypto/field";
import { getUser } from "@/features/user";
import { fail, handle, ok, readJson } from "@/lib/api-server";

interface Sub { endpoint?: string; keys?: { p256dh?: string; auth?: string } }

const validEndpoint = (u: unknown): u is string => {
  if (typeof u !== "string" || u.length > 1000) return false;
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
};

/** Đăng ký thiết bị hiện tại nhận thông báo đẩy. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const { subscription: s } = await readJson<{ subscription?: Sub }>(req);
  const p256dh = s?.keys?.p256dh, auth = s?.keys?.auth;
  if (!s || !validEndpoint(s.endpoint) || typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) {
    return fail("Thông tin đăng ký thông báo không hợp lệ.");
  }
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 300);
  // Khóa của thiết bị và tên trình duyệt được mã hóa khi lưu (AES-256-GCM)
  const secret = {
    p256dh: encryptField(p256dh, "PushSubscription.p256dh"),
    auth: encryptField(auth, "PushSubscription.auth"),
    userAgent: userAgent ? encryptField(userAgent, "PushSubscription.userAgent") : "",
  };
  // Một trình duyệt chỉ thuộc về người đang đăng nhập trên nó
  await prisma.pushSubscription.upsert({
    where: { endpoint: s.endpoint },
    create: { userId: user.id, endpoint: s.endpoint, ...secret },
    update: { userId: user.id, ...secret },
  });
  const devices = await prisma.pushSubscription.count({ where: { userId: user.id } });
  return ok({ devices });
});

/** Tắt thông báo đẩy trên thiết bị hiện tại (hoặc mọi thiết bị khi all=true). */
export const DELETE = handle(async (req: Request) => {
  const user = await getUser();
  const { endpoint, all } = await readJson<{ endpoint?: string; all?: boolean }>(req);
  if (all) await prisma.pushSubscription.deleteMany({ where: { userId: user.id } });
  else if (typeof endpoint === "string") await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpoint } });
  const devices = await prisma.pushSubscription.count({ where: { userId: user.id } });
  return ok({ devices });
});
