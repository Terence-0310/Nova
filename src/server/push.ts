import * as webpush from "web-push";
import { prisma } from "@/lib/db";
import { decryptField, encryptField } from "@/lib/crypto/field";

/**
 * Web Push: khóa VAPID lấy từ biến môi trường, nếu không có thì tự sinh một lần và lưu vào DB
 * (đổi khóa sẽ làm mọi thiết bị phải bật lại thông báo). Bản lưu trong DB được mã hóa (AES-256-GCM).
 */
const VAPID_AAD = "AppConfig.vapid";
let keysPromise: Promise<{ publicKey: string; privateKey: string }> | null = null;

export function vapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return Promise.resolve({ publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY });
  }
  keysPromise ??= (async () => {
    const row = await prisma.appConfig.findUnique({ where: { key: "vapid" } });
    if (row) return JSON.parse(decryptField(row.value, VAPID_AAD));
    const keys = webpush.generateVAPIDKeys();
    // upsert phòng trường hợp 2 tiến trình cùng sinh khóa: bản ghi đầu tiên thắng
    await prisma.appConfig.upsert({ where: { key: "vapid" }, create: { key: "vapid", value: encryptField(JSON.stringify(keys), VAPID_AAD) }, update: {} });
    const saved = await prisma.appConfig.findUnique({ where: { key: "vapid" } });
    return JSON.parse(decryptField(saved!.value, VAPID_AAD));
  })().catch((e) => {
    keysPromise = null;
    throw e;
  });
  return keysPromise;
}

function subject() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const mail = process.env.MAIL_FROM?.match(/<([^>]+)>/)?.[1] ?? process.env.MAIL_FROM ?? process.env.SMTP_USER;
  if (mail && mail.includes("@")) return `mailto:${mail}`;
  return process.env.PUBLIC_URL?.startsWith("https://") ? process.env.PUBLIC_URL : "mailto:nova-academy@localhost.localdomain";
}

export interface PushPayload {
  title: string;
  body: string;
  link?: string | null;
  tag?: string;
}

/** Gửi tới mọi thiết bị của người dùng. Thiết bị đã hủy đăng ký (404/410) bị xóa. Trả về số thiết bị nhận thành công. */
export async function sendPush(userId: number, payload: PushPayload) {
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  if (!subs.length) return 0;
  const { publicKey, privateKey } = await vapidKeys();
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: decryptField(s.p256dh, "PushSubscription.p256dh"), auth: decryptField(s.auth, "PushSubscription.auth") } },
          JSON.stringify({ title: payload.title, body: payload.body, link: payload.link ?? "/", tag: payload.tag }),
          { vapidDetails: { subject: subject(), publicKey, privateKey }, TTL: 6 * 3600, urgency: "normal" },
        );
        ok++;
        await prisma.pushSubscription.update({ where: { id: s.id }, data: { lastOkAt: new Date() } }).catch(() => undefined);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
        else console.warn(`[push] gửi tới thiết bị #${s.id} thất bại (${code ?? (e as Error).message})`);
      }
    }),
  );
  return ok;
}
