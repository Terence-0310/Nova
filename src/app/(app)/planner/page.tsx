import { getUser } from "@/features/user";
import { getPlanner, studiedMinutes } from "@/features/planner";
import { getRoadmap } from "@/features/progress";
import { isDay, plannerDay, shiftDay } from "@/lib/planner";
import { Planner, type View } from "./planner";

export const metadata = { title: "Lịch & công việc" };
const VIEWS: View[] = ["day", "week", "month", "board", "list", "stats"];
const id = (v?: string) => (v && /^\d{1,10}$/.test(v) ? Number(v) : null);

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ day?: string; view?: string; task?: string; lesson?: string; new?: string }> }) {
  const [user, q] = await Promise.all([getUser(), searchParams]);
  const today = plannerDay();
  const last = Array.from({ length: 42 }, (_, i) => shiftDay(today, i - 35));
  const [data, roadmap, studied] = await Promise.all([getPlanner(user.id), getRoadmap(user.id), studiedMinutes(user.id, last)]);
  return (
    <Planner
      initial={data}
      today={today}
      initialDay={isDay(q.day) ? q.day : today}
      initialView={VIEWS.includes(q.view as View) ? (q.view as View) : "day"}
      openTaskId={id(q.task)}
      newLessonId={id(q.lesson)}
      openNew={q.new === "1"}
      lessons={roadmap.lessons.map((l) => ({ id: l.id, title: l.title, slug: l.slug, minutes: l.estMinutes, ready: l.ready, done: l.status === "PASSED" || l.status === "MASTERED" }))}
      studied={studied}
    />
  );
}
