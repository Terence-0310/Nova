import { prisma } from "@/lib/db";
import { dayKey, vnParts } from "@/lib/dates";
import { checkReminders } from "@/features/reminders";
import { deliver } from "./delivery";

/**
 * Bộ hẹn giờ phía máy chủ: mỗi phút xét lời nhắc của mọi người dùng (kể cả khi không ai mở app),
 * tạo thông báo và gửi thông báo đẩy/email. Trùng lặp được chặn bởi Notification.dedupeKey (unique),
 * nên chạy song song với lượt kiểm tra từ trình duyệt vẫn an toàn.
 */
const g = globalThis as unknown as { __novaSchedulerStarted?: boolean; __novaMaintDay?: string };

export async function sweepReminders(now = new Date()) {
  const users = await prisma.user.findMany({
    where: { onboarded: true, settings: { remindersEnabled: true } },
    select: { id: true },
  });
  let fired = 0;
  for (const u of users) {
    try {
      const { created } = await checkReminders(u.id, now);
      for (const n of created) {
        fired++;
        await deliver(n);
      }
    } catch (e) {
      console.warn(`[scheduler] người dùng #${u.id}:`, (e as Error).message);
    }
  }
  return { users: users.length, fired };
}

/** Dọn dẹp mỗi ngày một lần: phiên hết hạn, mã đặt lại mật khẩu cũ, thông báo đã đọc quá 90 ngày. */
async function maintenance(now: Date) {
  const day = dayKey(now);
  if (g.__novaMaintDay === day || vnParts(now).hour < 3) return;
  g.__novaMaintDay = day;
  await prisma.authSession.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.passwordResetToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } });
  await prisma.notification.deleteMany({ where: { read: true, createdAt: { lt: new Date(now.getTime() - 90 * 86400_000) } } });
}

export function startScheduler() {
  if (g.__novaSchedulerStarted || process.env.SCHEDULER === "off") return;
  g.__novaSchedulerStarted = true;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    const now = new Date();
    try {
      const r = await sweepReminders(now);
      if (r.fired) console.log(`[scheduler] ${now.toTimeString().slice(0, 5)} đã gửi ${r.fired} lời nhắc`);
      await maintenance(now);
    } catch (e) {
      console.warn("[scheduler] lỗi:", (e as Error).message);
    } finally {
      running = false;
    }
  };
  // chạy ở giây thứ 5 của mỗi phút để khớp giờ nhắc "HH:MM"
  const delay = ((65 - new Date().getSeconds()) % 60) * 1000;
  setTimeout(() => {
    void tick();
    setInterval(tick, 60_000);
  }, delay);
  console.log("[scheduler] đã bật nhắc học phía máy chủ (mỗi phút)");
}
