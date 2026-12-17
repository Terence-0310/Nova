/**
 * Đặt vai trò cho một tài khoản từ dòng lệnh (người vận hành máy chủ – không cần giao diện).
 *   npm run role -- <email>            → xem vai trò hiện tại
 *   npm run role -- <email> ADMIN      → cấp quyền quản trị
 *   npm run role -- <email> USER       → thu quyền quản trị (từ chối nếu là quản trị viên cuối cùng)
 * Dùng khi bản cài chưa có quản trị viên nào, hoặc khi mất quyền truy cập tài khoản quản trị.
 */
import { prisma } from "../src/lib/db";
import { normalizeEmail } from "../src/lib/auth/password";
import { ROLES, ROLE_INFO, isRole } from "../src/lib/auth/permissions";

async function main() {
  const [rawEmail, rawRole] = process.argv.slice(2);
  const email = normalizeEmail(rawEmail);
  if (!email) throw new Error("Cách dùng: npm run role -- <email> [" + ROLES.join("|") + "]");
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!user) throw new Error(`Không có tài khoản ${email}.`);
  if (!rawRole) {
    console.log(`${email}: ${user.role} (${isRole(user.role) ? ROLE_INFO[user.role].label : "không hợp lệ"})`);
    return;
  }
  const role = rawRole.toUpperCase();
  if (!isRole(role)) throw new Error(`Vai trò phải là một trong: ${ROLES.join(", ")}.`);
  if (user.role === role) {
    console.log(`${email} đã là ${role}.`);
    return;
  }
  if (user.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
    throw new Error("Đây là quản trị viên cuối cùng – hãy cấp quyền cho người khác trước.");
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { role } }),
    prisma.activityLog.create({ data: { userId: user.id, type: "ADMIN", message: `Vai trò đổi thành ${role} từ dòng lệnh` } }),
  ]);
  console.log(`✔ ${email}: ${user.role} → ${role}`);
}

main()
  .catch((e) => {
    console.error("✖", (e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
