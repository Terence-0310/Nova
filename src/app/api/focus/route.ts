import { getUser } from "@/features/user";
import { logActivity } from "@/features/activity";
import { handle, ok, readJson } from "@/lib/api-server";

/** Ghi nhận hoàn thành một phiên Pomodoro (thời gian đã được tính qua heartbeat). */
export const POST = handle(async (req: Request) => {
  const { minutes } = await readJson<{ minutes: number }>(req);
  const user = await getUser();
  await logActivity(user.id, "FOCUS", `Hoàn thành 1 phiên Pomodoro ${Math.round(Number(minutes) || 25)} phút`);
  return ok();
});
