import type { RoadmapLesson } from "@/features/progress";
import type { JourneyModuleData } from "./types";

interface ModuleLike {
  slug: string;
  title: string;
  icon: string;
  done: number;
  total: number;
  percent: number;
  chapters: { id: number; title: string; lessons: RoadmapLesson[] }[];
}

/** Rút gọn module của getRoadmap thành dữ liệu serializable cho JourneyMap (bỏ Date, nội dung thừa). */
export function toJourneyModule(m: ModuleLike): JourneyModuleData {
  return {
    slug: m.slug,
    title: m.title,
    icon: m.icon,
    done: m.done,
    total: m.total,
    percent: m.percent,
    chapters: m.chapters.map((c) => ({
      id: c.id,
      title: c.title,
      lessons: c.lessons.map((l) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        status: l.status,
        ready: l.ready,
        estMinutes: l.estMinutes,
        difficulty: l.difficulty,
        bestScore: l.bestScore,
        currentSection: l.currentSection,
        maxSection: l.maxSection,
        objectives: l.objectives,
        hasQuiz: l.hasQuiz,
        prerequisites: l.prerequisites,
      })),
    })),
  };
}
