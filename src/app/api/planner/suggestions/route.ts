import { getUser } from "@/features/user";
import { getSuggestions } from "@/features/planner";
import { ok } from "@/lib/api-server";
import { plannerDay } from "@/lib/planner";
import { plannerHandle } from "../_handler";

/** Gợi ý giờ học (chỉ đọc, không lưu gì). ?day=YYYY-MM-DD&from=HH:mm&to=HH:mm */
export const GET = plannerHandle(async (req: Request) => {
  const user = await getUser();
  const q = new URL(req.url).searchParams;
  return ok({ suggestions: await getSuggestions(user.id, q.get("day") ?? plannerDay(), q.get("from") ?? "07:00", q.get("to") ?? "22:30") });
});
