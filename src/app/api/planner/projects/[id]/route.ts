import { deleteProject, saveProject } from "@/features/planner";
import { readJson, ok } from "@/lib/api-server";
import { plannerHandle, plannerId, writer } from "../../_handler";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = plannerHandle(async (req: Request, ctx: Ctx) => ok({ project: await saveProject((await writer()).id, await readJson(req), plannerId((await ctx.params).id)) }));

export const DELETE = plannerHandle(async (_req: Request, ctx: Ctx) => {
  await deleteProject((await writer()).id, plannerId((await ctx.params).id));
  return ok();
});
