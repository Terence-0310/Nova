import { destroySession } from "@/lib/auth/session";
import { handle, ok } from "@/lib/api-server";

export const POST = handle(async () => {
  await destroySession();
  return ok();
});
