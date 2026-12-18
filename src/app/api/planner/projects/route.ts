import { saveProject } from "@/features/planner";
import { readJson, ok } from "@/lib/api-server";
import { plannerHandle, writer } from "../_handler";

export const POST = plannerHandle(async (req: Request) => ok({ project: await saveProject((await writer()).id, await readJson(req)) }, 201));
