import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { getResumeTarget } from "@/features/progress";
import { stepLabel, stepProgress } from "@/lib/lesson-steps";
import { dayKey } from "@/lib/dates";
import { FocusRoom } from "./focus-room";

export const metadata = { title: "Phòng tập trung" };

export default async function FocusPage({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  const { lesson: slug } = await searchParams;
  const user = await getUser();
  const target = await getResumeTarget(user.id);
  let lesson = target ? { slug: target.lesson.slug, title: target.lesson.title, module: target.lesson.moduleTitle, section: target.section, maxSection: target.lesson.maxSection, estMinutes: target.lesson.estMinutes } : null;
  if (slug) {
    const l = await prisma.lesson.findUnique({ where: { slug }, include: { chapter: { include: { module: true } }, progress: { where: { userId: user.id } } } });
    if (l) lesson = { slug: l.slug, title: l.title, module: l.chapter.module.title, section: l.progress[0]?.currentSection ?? 0, maxSection: l.progress[0]?.maxSection ?? 0, estMinutes: l.estMinutes };
  }
  const today = await prisma.streakRecord.findUnique({ where: { userId_date: { userId: user.id, date: dayKey() } } });
  return (
    <FocusRoom
      lesson={lesson ? { ...lesson, sectionLabel: stepLabel(lesson.section), progress: stepProgress(lesson.maxSection) } : null}
      pomodoro={user.settings.pomodoroMinutes}
      breakMin={user.settings.breakMinutes}
      todayMinutes={today?.minutes ?? 0}
      goal={user.settings.dailyGoalMinutes}
    />
  );
}
