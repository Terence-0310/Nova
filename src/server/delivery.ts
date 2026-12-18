import { prisma } from "@/lib/db";
import { sendPush } from "./push";
import { emailLayout, mailEnabled, sendMail } from "./mail";

type Note = { id: number; userId: number; type: string; title: string; body: string; link: string | null };

/** Địa chỉ công khai để chèn vào link trong email: PUBLIC_URL, hoặc địa chỉ HTTPS gần nhất người dùng đã truy cập. */
export async function publicOrigin(): Promise<string | null> {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const row = await prisma.appConfig.findUnique({ where: { key: "origin" } });
  return row?.value ?? null;
}

let lastOrigin = "";
/** Ghi nhớ địa chỉ HTTPS mà người dùng đang dùng (hữu ích với tunnel có địa chỉ thay đổi). */
export async function rememberOrigin(origin: string) {
  if (!origin.startsWith("https://") || origin === lastOrigin) return;
  lastOrigin = origin;
  await prisma.appConfig.upsert({ where: { key: "origin" }, create: { key: "origin", value: origin }, update: { value: origin } }).catch(() => undefined);
}

/**
 * Đưa thông báo tới người dùng ngoài app: thông báo đẩy tới mọi thiết bị đã bật,
 * và email (chỉ với lời nhắc học, khi có SMTP và người dùng bật nhắc qua email).
 */
export async function deliver(n: Note, opts: { email?: boolean } = {}) {
  const result = { push: 0, email: false };
  try {
    result.push = await sendPush(n.userId, { title: n.title, body: n.body, link: n.link, tag: `nova-${n.type}-${n.id}` });
  } catch (e) {
    console.warn("[delivery] push lỗi:", (e as Error).message);
  }
  const wantEmail = opts.email ?? n.type === "REMINDER";
  if (wantEmail && mailEnabled()) {
    const user = await prisma.user.findUnique({ where: { id: n.userId }, select: { email: true, emailVerifiedAt: true, settings: { select: { emailReminders: true } } } });
    // Chỉ gửi tới email đã xác nhận – không gửi thư vào hộp thư của người khác khi ai đó đăng ký nhầm/giả email
    if (user?.email && user.emailVerifiedAt && user.settings?.emailReminders) {
      const origin = await publicOrigin();
      try {
        result.email = await sendMail(
          user.email,
          n.title,
          emailLayout({ title: n.title, body: n.body, button: origin ? { label: "Mở Nova Academy", url: `${origin}${n.link ?? "/"}` } : undefined }),
        );
      } catch (e) {
        console.warn("[delivery] email lỗi:", (e as Error).message);
      }
    }
  }
  if (result.push || result.email) {
    await prisma.notification
      .update({ where: { id: n.id }, data: { pushedAt: result.push ? new Date() : undefined, emailedAt: result.email ? new Date() : undefined } })
      .catch(() => undefined);
  }
  return result;
}
