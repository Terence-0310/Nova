import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { destroyOtherSessions } from "@/lib/auth/session";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { rateLimit } from "@/lib/auth/rate-limit";
import { fail, handle, ok, readJson } from "@/lib/api-server";

/** Đổi mật khẩu (cần mật khẩu hiện tại) → đăng xuất các thiết bị khác. */
export const POST = handle(async (req: Request) => {
  const user = await getUser();
  const rl = rateLimit(`pw:${user.id}`, 6, 15 * 60 * 1000);
  if (!rl.ok) return fail("Thử quá nhiều lần, đợi một lát nhé.", 429);
  const b = await readJson<{ current?: string; next?: string }>(req);
  if (!(await verifyPassword(b.current ?? "", user.passwordHash))) return fail("Mật khẩu hiện tại chưa đúng.", 400);
  const problem = passwordProblem(b.next ?? "");
  if (problem) return fail(problem);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(b.next!) } });
  await destroyOtherSessions(user.id);
  return ok();
});
