import { getUser } from "@/features/user";
import { getPlannerActivity } from "@/features/planner";
import { ok } from "@/lib/api-server";
import { plannerHandle } from "../_handler";

export const GET = plannerHandle(async () => ok({ activity: await getPlannerActivity((await getUser()).id) }));
