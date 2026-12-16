import { prisma } from "@/lib/db";
import { createAccount } from "@/features/user";
import { createSession } from "@/lib/auth/session";
import { normalizeEmail, passwordProblem } from "@/lib/auth/password";
import { rateLimit } from "@/lib/auth/rate-limit";
import { clientIp, fail, handle, ok, readJson } from "@/lib/api-server";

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

  // Người đăng ký đầu tiên (khi chưa có quản trị viên) hoặc trùng ADMIN_EMAIL → quản trị viên
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL);
  const hasAdmin = (await prisma.user.count({ where: { role: "ADMIN" } })) > 0;
  const role = email === adminEmail || !hasAdmin ? "ADMIN" : "USER";

  const user = await createAccount({ email, password: b.password!, name, role });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);
  return ok({ ok: true, next: "/onboarding" }, 201);
});
