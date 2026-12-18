import { deleteTask, scopeOf, updateTask } from "@/features/planner";
import { readJson, ok } from "@/lib/api-server";
import { plannerHandle, plannerId, writer } from "../../_handler";

type Ctx = { params: Promise<{ id: string }> };

/** Sửa một phần: chỉ gửi khóa cần đổi + `version`. `scope: "future"` áp cho các lần lặp sau. */
export const PATCH = plannerHandle(async (req: Request, ctx: Ctx) => {
  const user = await writer();
  const body = await readJson<Record<string, unknown>>(req);
  return ok({ tasks: await updateTask(user.id, plannerId((await ctx.params).id), body, scopeOf(body?.scope)) });
});

export const DELETE = plannerHandle(async (req: Request, ctx: Ctx) => {
  const user = await writer();
  const scope = scopeOf(new URL(req.url).searchParams.get("scope"));
  return ok({ deleted: await deleteTask(user.id, plannerId((await ctx.params).id), scope) });
});
