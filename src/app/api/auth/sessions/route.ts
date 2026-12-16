import { getUser } from "@/features/user";
import { destroyOtherSessions } from "@/lib/auth/session";
import { handle, ok } from "@/lib/api-server";

/** Đăng xuất khỏi mọi thiết bị khác. */
export const DELETE = handle(async () => {
  const user = await getUser();
  await destroyOtherSessions(user.id);
  return ok();
});
