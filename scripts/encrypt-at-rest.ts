/**
 * Mã hóa (hoặc mã hóa lại sau khi xoay khóa) dữ liệu nhạy cảm đang lưu dạng rõ trong database.
 *   npm run security:encrypt            → mã hóa
 *   npm run security:encrypt -- --check → chỉ đếm, không ghi
 * Chạy lại nhiều lần an toàn (idempotent). Container production tự chạy lệnh này mỗi lần khởi động.
 */
import fs from "node:fs";
import { prisma } from "../src/lib/db";
import { decryptField, encryptField, encryptionConfigured, isEncrypted, needsReencrypt } from "../src/lib/crypto/field";

// Chạy ngoài Next.js (máy dev): nạp .env nếu có; trong Docker biến môi trường đến từ docker compose
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const CHECK = process.argv.includes("--check");

/** Giá trị cần ghi lại: rỗng thì giữ rỗng; bản rõ hoặc mã hóa bằng khóa cũ thì mã hóa (lại) bằng khóa hiện tại. */
function reseal(value: string, aad: string): string | null {
  if (!value || !needsReencrypt(value)) return null;
  return encryptField(decryptField(value, aad), aad);
}

async function main() {
  if (!encryptionConfigured()) {
    console.error("✘ Chưa có DATA_ENCRYPTION_KEY. Tạo khóa: npm run security:keygen");
    process.exit(1);
  }
  const n = { vapid: 0, push: 0, sessions: 0, mfa: 0, plainLeft: 0 };

  const vapid = await prisma.appConfig.findUnique({ where: { key: "vapid" } });
  if (vapid) {
    const v = reseal(vapid.value, "AppConfig.vapid");
    if (v) { n.vapid++; if (!CHECK) await prisma.appConfig.update({ where: { key: "vapid" }, data: { value: v } }); }
  }

  for (const s of await prisma.pushSubscription.findMany({ select: { id: true, p256dh: true, auth: true, userAgent: true } })) {
    const data: Record<string, string> = {};
    for (const f of ["p256dh", "auth", "userAgent"] as const) {
      const v = reseal(s[f], `PushSubscription.${f}`);
      if (v) data[f] = v;
    }
    if (Object.keys(data).length) { n.push++; if (!CHECK) await prisma.pushSubscription.update({ where: { id: s.id }, data }); }
  }

  for (const s of await prisma.authSession.findMany({ select: { id: true, ip: true, userAgent: true } })) {
    const data: Record<string, string> = {};
    for (const f of ["ip", "userAgent"] as const) {
      const v = reseal(s[f], `AuthSession.${f}`);
      if (v) data[f] = v;
    }
    if (Object.keys(data).length) { n.sessions++; if (!CHECK) await prisma.authSession.update({ where: { id: s.id }, data }); }
  }

  // Bí mật 2FA: chỉ cần mã hóa lại khi xoay khóa
  for (const u of await prisma.user.findMany({ where: { totpSecret: { not: null } }, select: { id: true, totpSecret: true } })) {
    const v = reseal(u.totpSecret!, "User.totpSecret");
    if (v) { n.mfa++; if (!CHECK) await prisma.user.update({ where: { id: u.id }, data: { totpSecret: v } }); }
  }

  // Kiểm tra lại: không còn bản rõ nào
  if (!CHECK) {
    const v = await prisma.appConfig.findUnique({ where: { key: "vapid" } });
    if (v && !isEncrypted(v.value)) n.plainLeft++;
    for (const s of await prisma.pushSubscription.findMany({ select: { p256dh: true, auth: true } })) if (!isEncrypted(s.p256dh) || !isEncrypted(s.auth)) n.plainLeft++;
    for (const s of await prisma.authSession.findMany({ select: { ip: true } })) if (s.ip && !isEncrypted(s.ip)) n.plainLeft++;
    // Bí mật 2FA luôn được ghi ở dạng mã hóa (src/app/api/auth/mfa/setup) – ở đây chỉ xác nhận lại
    for (const u of await prisma.user.findMany({ where: { totpSecret: { not: null } }, select: { totpSecret: true } })) if (!isEncrypted(u.totpSecret!)) n.plainLeft++;
  }
  console.log(`${CHECK ? "Cần mã hóa" : "✔ Đã mã hóa"}: khóa VAPID ${n.vapid}, thiết bị nhận thông báo ${n.push}, phiên đăng nhập ${n.sessions}, bí mật 2FA ${n.mfa}${CHECK ? "" : ` · còn bản rõ: ${n.plainLeft}`}`);
  if (n.plainLeft) process.exit(1);
}

main().finally(() => prisma.$disconnect());
