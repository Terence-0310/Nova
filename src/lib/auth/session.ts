import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";
import { isHttpsRequest } from "@/lib/request-origin";
import { encryptField } from "@/lib/crypto/field";

export const SESSION_COOKIE = "nova_session";
export const SESSION_DAYS = 30;
const RENEW_AFTER_MS = 24 * 3600 * 1000; // gia hạn trượt tối đa 1 lần/ngày

export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/**
 * Cờ Secure của cookie: COOKIE_SECURE="true"/"false" để ép; mặc định ("auto") bật khi trang được mở qua HTTPS
 * – nhờ vậy cùng một bản cài chạy được cả qua http://localhost lẫn qua tunnel HTTPS.
 */
export async function cookieOptions(expires: Date) {
  const mode = process.env.COOKIE_SECURE ?? "auto";
  const secure = mode === "true" ? true : mode === "false" ? false : await isHttpsRequest();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    expires,
  };
}

/** Tạo phiên mới cho người dùng và đặt cookie (gọi trong Route Handler / Server Action). */
export async function createSession(userId: number) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000);
  const h = await headers();
  // IP và trình duyệt là dữ liệu cá nhân → mã hóa khi lưu (AES-256-GCM)
  const userAgent = (h.get("user-agent") ?? "").slice(0, 300);
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
  await prisma.authSession.create({
    data: {
      id: hashToken(token),
      userId,
      expiresAt,
      userAgent: userAgent ? encryptField(userAgent, "AuthSession.userAgent") : "",
      ip: ip ? encryptField(ip, "AuthSession.ip") : "",
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, await cookieOptions(expiresAt));
  // Dọn phiên hết hạn (rẻ, có index)
  await prisma.authSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}

/** Người dùng của phiên hiện tại (kèm settings), hoặc null. */
export async function readSessionUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const session = await prisma.authSession.findUnique({
    where: { id: hashToken(token) },
    include: { user: { include: { settings: true } } },
  });
  if (!session) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() < now) {
    await prisma.authSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (now - session.lastSeenAt.getTime() > RENEW_AFTER_MS) {
    const expiresAt = new Date(now + SESSION_DAYS * 86400 * 1000);
    await prisma.authSession.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now), expiresAt } }).catch(() => undefined);
    // Server Component không được ghi cookie → bỏ qua lỗi; cookie sẽ được gia hạn ở lần gọi API kế tiếp
    try {
      (await cookies()).set(SESSION_COOKIE, token, await cookieOptions(expiresAt));
    } catch {
      /* đang render Server Component */
    }
  }
  return session.user;
}

/** Đăng xuất phiên hiện tại. */
export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.authSession.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Đăng xuất mọi thiết bị khác (giữ phiên hiện tại). */
export async function destroyOtherSessions(userId: number) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  await prisma.authSession.deleteMany({ where: { userId, ...(token ? { id: { not: hashToken(token) } } : {}) } });
}
