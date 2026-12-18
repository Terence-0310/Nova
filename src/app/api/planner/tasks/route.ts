import { getUser } from "@/features/user";
import { createTask, getPlanner } from "@/features/planner";
import { readJson, ok } from "@/lib/api-server";
import { plannerHandle, writer } from "../_handler";

export const GET = plannerHandle(async () => ok(await getPlanner((await getUser()).id)));

export const POST = plannerHandle(async (req: Request) => {
  const user = await writer();
  return ok({ tasks: await createTask(user.id, await readJson(req)) }, 201);
});
