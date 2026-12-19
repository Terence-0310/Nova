import { prisma } from "@/lib/db";
import { LISTED_MODULE } from "@/lib/tracks";
import { getUser } from "@/features/user";
import { OnboardingFlow } from "./onboarding-flow";

export const metadata = { title: "Bắt đầu" };

export default async function OnboardingPage() {
  const user = await getUser();
  const modules = await prisma.module.findMany({
    where: LISTED_MODULE,
    orderBy: { order: "asc" },
    include: { chapters: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" }, select: { estMinutes: true } } } } },
  });
  return (
    <OnboardingFlow
      initialName={user.name === "Bạn" ? "" : user.name}
      firstLessonMinutes={Object.fromEntries(["FOUNDATION", "NOVA"].map((t) => [t, modules.find((m) => m.track === t)?.chapters[0]?.lessons[0]?.estMinutes ?? 10]))}
      modules={modules.map((m) => ({
        slug: m.slug,
        title: m.title,
        icon: m.icon,
        track: m.track,
        description: m.description,
        minutes: m.chapters.flatMap((c) => c.lessons).reduce((s, l) => s + l.estMinutes, 0),
        lessons: m.chapters.flatMap((c) => c.lessons).length,
      }))}
    />
  );
}
