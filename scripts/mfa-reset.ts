/**
 * Tắt xác thực hai lớp của một tài khoản từ dòng lệnh – dành cho người vận hành máy chủ khi chủ tài khoản
 * mất cả điện thoại lẫn mã khôi phục. Chỉ ai có quyền chạy lệnh trên máy chủ mới dùng được.
 *   npm run mfa:reset -- <email>
 * Kèm theo: đăng xuất mọi thiết bị của tài khoản đó, ghi nhật ký và thông báo cho người dùng.
 */
import { prisma } from "../src/lib/db";
import { normalizeEmail } from "../src/lib/auth/password";

async function main() {
  const email = normalizeEmail(process.argv[2]);
  if (!email) throw new Error("Cách dùng: npm run mfa:reset -- <email>");
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, totpEnabledAt: true } });
  if (!user) throw new Error(`Không có tài khoản ${email}.`);
  if (!user.totpEnabledAt) {
    console.log(`${email}: xác thực hai lớp đang tắt – không cần làm gì.`);
    return;
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: null, totpSecret: null, totpLastStep: null } }),
    prisma.mfaRecoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.mfaChallenge.deleteMany({ where: { userId: user.id } }),
    prisma.authSession.deleteMany({ where: { userId: user.id } }),
    prisma.activityLog.create({ data: { userId: user.id, type: "SECURITY", message: "Tắt xác thực hai lớp từ dòng lệnh (mfa:reset)" } }),
    prisma.notification.create({ data: { userId: user.id, type: "SYSTEM", title: "Xác thực hai lớp đã được tắt bởi người vận hành", body: "Hãy bật lại ngay trong Cài đặt → Bảo mật đăng nhập.", link: "/settings/security" } }),
  ]);
  console.log(`✔ ${email}: đã tắt xác thực hai lớp và đăng xuất mọi thiết bị. Đăng nhập lại rồi bật 2FA với thiết bị mới.`);
}

main()
  .catch((e) => {
    console.error("✖", (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
