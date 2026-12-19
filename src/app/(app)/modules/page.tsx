import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { CourseCatalog } from "@/components/learning/course-catalog";
import { TRACKS } from "@/lib/tracks";
import { parseJson } from "@/lib/utils";

export const metadata = { title: "Khám phá khóa học" };

export default async function ModulesPage() {
  const user = await getUser();
  const [r, enrollments, lessonTags] = await Promise.all([
    getRoadmap(user.id),
    prisma.enrollment.findMany({ where: { userId: user.id }, select: { moduleId: true } }),
    prisma.lesson.findMany({ select: { slug: true, tags: true } }),
  ]);
  const tagsOf = new Map(lessonTags.map((l) => [l.slug, l.tags]));
  const enrolled = new Set(enrollments.map((e) => e.moduleId));
  const focus = parseJson<string[]>(user.focusAreas, []);
  // Thứ tự hiển thị trong từng lộ trình (Module 1, 2, …) — đúng với thứ tự học
  const counters: Record<string, number> = {};
  const modules = r.modules.map((m) => ({
    slug: m.slug,
    title: m.title,
    description: m.description,
    icon: m.icon,
    level: m.level,
    track: m.track,
    order: (counters[m.track] = (counters[m.track] ?? 0) + 1),
    total: m.total,
    done: m.done,
    percent: m.percent,
    minutes: m.minutes,
    inProgress: m.inProgress,
    prioritized: focus.includes(m.slug),
    enrolled: enrolled.has(m.id),
    lessons: m.chapters.flatMap((c) => c.lessons.map((l) => ({ title: l.title, tags: tagsOf.get(l.slug) ?? "" }))),
  }));
  return (
    <div>
      <PageHeader title="Khóa học" description={`${r.modules.length} khóa · ${r.totalLessons} bài`} />
      <CourseCatalog modules={modules} trackTitles={{ FOUNDATION: TRACKS.FOUNDATION.title, NOVA: TRACKS.NOVA.title }} />
    </div>
  );
}
