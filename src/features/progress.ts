import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/utils";
import { LISTED_MODULE, TRACKS, inTrack, normalizeTrack, type ActiveTrack, type TrackId } from "@/lib/tracks";
import { deriveStatus, isDone, percent, pickNextLesson, type LessonStatus } from "@/lib/progress-logic";
import { syncRewards } from "./rewards";

export const LESSON_SECTIONS = [
  { key: "intro", label: "Mục tiêu" },
  { key: "why", label: "WHY" },
  { key: "what", label: "WHAT" },
  { key: "how", label: "HOW" },
  { key: "visual", label: "Ví dụ trực quan" },
  { key: "real", label: "Ví dụ thực tế" },
  { key: "summary", label: "Tóm tắt" },
  { key: "flashcards", label: "Flashcards" },
  { key: "quiz", label: "Kiểm tra" },
] as const;
export const SECTION_COUNT = LESSON_SECTIONS.length;

export interface RoadmapLesson {
  id: number;
  slug: string;
  title: string;
  estMinutes: number;
  difficulty: string;
  status: LessonStatus;
  bestScore: number | null;
  lastScore: number | null;
  currentSection: number;
  maxSection: number;
  prerequisiteIds: number[];
  prerequisites: { slug: string; title: string; done: boolean }[];
  ready: boolean;
  lastVisitedAt: Date | null;
  moduleSlug: string;
  moduleTitle: string;
  track: TrackId;
  /** Mục tiêu bài học (JSON string[] trong DB). */
  objectives: string[];
  /** Bài có quiz đánh giá hay không. */
  hasQuiz: boolean;
}

export async function getRoadmap(userId: number) {
  const [modules, progress, settings] = await Promise.all([
    prisma.module.findMany({
      where: LISTED_MODULE,
      orderBy: { order: "asc" },
      include: {
        chapters: {
          orderBy: { order: "asc" },
          include: {
            lessons: {
              orderBy: { order: "asc" },
              include: { prerequisites: { include: { prerequisite: { select: { id: true, slug: true, title: true } } } }, quiz: { select: { id: true } } },
            },
          },
        },
      },
    }),
    prisma.lessonProgress.findMany({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId }, select: { activeTrack: true } }),
  ]);
  const activeTrack: ActiveTrack = normalizeTrack(settings?.activeTrack);
  const pMap = new Map(progress.map((p) => [p.lessonId, p]));
  const doneIds = new Set(progress.filter((p) => isDone(p.status)).map((p) => p.lessonId));

  const flat: RoadmapLesson[] = [];
  const mods = modules.map((m) => {
    const chapters = m.chapters.map((c) => ({
      id: c.id,
      title: c.title,
      lessons: c.lessons.map((l) => {
        const p = pMap.get(l.id);
        const prereqs = l.prerequisites.map((x) => ({ slug: x.prerequisite.slug, title: x.prerequisite.title, done: doneIds.has(x.prerequisite.id) }));
        const row: RoadmapLesson = {
          id: l.id,
          slug: l.slug,
          title: l.title,
          estMinutes: l.estMinutes,
          difficulty: l.difficulty,
          status: (p?.status as LessonStatus) ?? "NOT_STARTED",
          bestScore: p?.bestScore ?? null,
          lastScore: p?.lastScore ?? null,
          currentSection: p?.currentSection ?? 0,
          maxSection: p?.maxSection ?? 0,
          prerequisiteIds: l.prerequisites.map((x) => x.prerequisiteId),
          prerequisites: prereqs,
          ready: prereqs.every((x) => x.done),
          lastVisitedAt: p?.lastVisitedAt ?? null,
          moduleSlug: m.slug,
          moduleTitle: m.title,
          track: (m.track === "NOVA" ? "NOVA" : "FOUNDATION") as TrackId,
          objectives: parseJson<string[]>(l.objectives, []),
          hasQuiz: !!l.quiz,
        };
        flat.push(row);
        return row;
      }),
    }));
    const lessons = chapters.flatMap((c) => c.lessons);
    const done = lessons.filter((l) => isDone(l.status)).length;
    return {
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      icon: m.icon,
      level: m.level,
      order: m.order,
      track: (m.track === "NOVA" ? "NOVA" : "FOUNDATION") as TrackId,
      chapters,
      total: lessons.length,
      done,
      percent: percent(done, lessons.length),
      minutes: lessons.reduce((s, l) => s + l.estMinutes, 0),
      inProgress: lessons.some((l) => l.status === "IN_PROGRESS" || l.status === "NEEDS_REVIEW"),
    };
  });

  const totalLessons = flat.length;
  const doneLessons = flat.filter((l) => isDone(l.status)).length;
  const inActive = flat.filter((l) => inTrack(l.track, activeTrack));
  const next = pickNextLesson(inActive) ?? pickNextLesson(flat);
  const tracks = (Object.keys(TRACKS) as TrackId[]).map((id) => {
    const ls = flat.filter((l) => l.track === id);
    const done = ls.filter((l) => isDone(l.status)).length;
    return {
      id,
      ...TRACKS[id],
      total: ls.length,
      done,
      percent: percent(done, ls.length),
      minutesLeft: ls.filter((l) => !isDone(l.status)).reduce((s, l) => s + l.estMinutes, 0),
      modules: mods.filter((m) => m.track === id).length,
      active: inTrack(id, activeTrack),
      next: pickNextLesson(ls),
    };
  });

  return {
    modules: mods,
    lessons: flat,
    totalLessons,
    doneLessons,
    overallPercent: percent(doneLessons, totalLessons),
    next,
    activeTrack,
    tracks,
    activeLessons: inActive,
    counts: {
      NOT_STARTED: flat.filter((l) => l.status === "NOT_STARTED").length,
      IN_PROGRESS: flat.filter((l) => l.status === "IN_PROGRESS").length,
      NEEDS_REVIEW: flat.filter((l) => l.status === "NEEDS_REVIEW").length,
      PASSED: flat.filter((l) => l.status === "PASSED").length,
      MASTERED: flat.filter((l) => l.status === "MASTERED").length,
    },
  };
}

export type Roadmap = Awaited<ReturnType<typeof getRoadmap>>;

/** Tính lại trạng thái bài học từ dữ liệu thật (điểm, checklist, lỗi sai). */
export async function recomputeLessonStatus(userId: number, lessonId: number) {
  const [p, lesson, settings, unresolved] = await Promise.all([
    prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId, lessonId } } }),
    prisma.lesson.findUnique({ where: { id: lessonId }, select: { checklist: true } }),
    prisma.userSettings.findUnique({ where: { userId } }),
    // Chỉ lỗi ở câu quiz bài học mới ảnh hưởng trạng thái; câu kiểm chứng (KNOWLEDGE) không tính vào "Đã vững".
    prisma.mistakeRecord.count({ where: { userId, lessonId, resolved: false, question: { source: "LESSON", retiredAt: null } } }),
  ]);
  if (!p || !lesson) return null;
  const checklistLen = parseJson<string[]>(lesson.checklist, []).length;
  const state = parseJson<boolean[]>(p.checklistState, []);
  const checklistDone = checklistLen > 0 && state.filter(Boolean).length >= checklistLen;
  const status = deriveStatus({
    hasVisited: !!p.lastVisitedAt,
    bestScore: p.bestScore,
    lastScore: p.lastScore,
    checklistDone,
    unresolvedMistakes: unresolved,
    passScore: settings?.passScore ?? 70,
  });
  const becameDone = isDone(status) && !p.completedAt;
  const updated = await prisma.lessonProgress.update({
    where: { id: p.id },
    data: { status, completedAt: becameDone ? new Date() : p.completedAt },
  });
  // Vừa qua bài hoặc vừa lên MASTERED → ghi thưởng (idempotent, gọi thừa cũng không cộng trùng)
  if (isDone(status) && status !== p.status) await syncRewards(userId);
  return { progress: updated, becameDone, previous: p.status };
}

/** Bài đang học/nên học tiếp – dùng cho "Resume learning". */
export async function getResumeTarget(userId: number) {
  const roadmap = await getRoadmap(userId);
  const next = roadmap.next;
  if (!next) return null;
  return { lesson: next, section: next.status === "NOT_STARTED" ? 0 : next.currentSection };
}

/** Bài học có tồn tại không (dùng để kiểm tra lessonId từ client trước khi ghi). */
export async function lessonExists(id: number) {
  return (await prisma.lesson.count({ where: { id } })) > 0;
}

/**
 * Lấy tiến độ của bài, tạo mới nếu chưa có — an toàn khi hai request đến cùng lúc
 * (vd. "visit" và "section" của lần mở bài đầu tiên): bên thua cuộc đua đọc lại bản ghi thay vì lỗi unique (500).
 * `created` chỉ true ở đúng request đã tạo, để việc ghi nhật ký/ghi danh không bị lặp.
 */
export async function ensureLessonProgress(userId: number, lessonId: number, now = new Date()) {
  const where = { userId_lessonId: { userId, lessonId } };
  const existing = await prisma.lessonProgress.findUnique({ where });
  if (existing) return { progress: existing, created: false };
  try {
    const progress = await prisma.lessonProgress.create({ data: { userId, lessonId, status: "IN_PROGRESS", startedAt: now, lastVisitedAt: now } });
    return { progress, created: true };
  } catch (e) {
    if ((e as { code?: string })?.code !== "P2002") throw e;
    return { progress: (await prisma.lessonProgress.findUnique({ where }))!, created: false };
  }
}
