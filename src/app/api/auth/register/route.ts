import { prisma } from "@/lib/db";
import { createAccount } from "@/features/user";
import { createSession } from "@/lib/auth/session";
import { hashPassword, normalizeEmail, passwordProblem } from "@/lib/auth/password";
import { roleForSignup } from "@/lib/auth/permissions";
import { rateLimit } from "@/lib/auth/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";
import { trySendVerificationEmail } from "@/server/email-verify";

export const POST = handle(async (req: Request) => {
  if (process.env.ALLOW_SIGNUP === "false") return fail("Hiện chưa mở đăng ký tài khoản mới.", 403);
  const rl = rateLimit(`register:${clientIp(req)}`, 5, 60 * 60 * 1000);
  if (!rl.ok) return fail(`Bạn đã tạo quá nhiều tài khoản. Thử lại sau ${Math.ceil(rl.retryAfterSec / 60)} phút.`, 429);

  const b = await readJson<{ email?: string; password?: string; name?: string }>(req);
  const email = normalizeEmail(b.email);
  if (!email) return fail("Email chưa đúng định dạng.");
  const problem = passwordProblem(b.password ?? "");
  if (problem) return fail(problem);
  const name = (b.name ?? "").trim();
  if (name.length > 40) return fail("Tên tối đa 40 ký tự.");

  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return fail("Email này đã có tài khoản. Hãy đăng nhập.", 409);

  // Vai trò: chỉ tài khoản ĐẦU TIÊN của một bản cài mới là quản trị viên (roleForSignup).
  // Không cấp ADMIN theo ADMIN_EMAIL ở đây: đăng ký không xác minh email, nên ai gõ đúng địa chỉ đó cũng chiếm được quyền.
  // Quản trị viên khác: cấp ở /admin, qua seed (ADMIN_EMAIL + ADMIN_PASSWORD) hoặc `npm run role -- <email> ADMIN`.
  const passwordHash = await hashPassword(b.password!);
  const user = await prisma
    .$transaction(async (tx) => {
      // Khóa để hai người đăng ký cùng lúc trên bản cài trống không cùng thành quản trị viên
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7202)`;
      const role = roleForSignup(await tx.user.count());
      return createAccount({ email, passwordHash, name, role }, tx);
    })
    .catch((e: { code?: string }) => {
      if (e?.code === "P2002") return null; // trùng email do gửi đồng thời
      throw e;
    });
  if (!user) return fail("Email này đã có tài khoản. Hãy đăng nhập.", 409);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id); // tài khoản mới chưa có 2FA
  // Thư xác nhận email (không chặn đăng ký nếu SMTP lỗi – gửi lại được trong Cài đặt → Bảo mật)
  const verificationSent = await trySendVerificationEmail(user);
  return ok({ ok: true, next: "/onboarding", verificationSent }, 201);
});
