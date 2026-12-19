import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { knowledgeQuestionsForQuiz, publishedUnitsForLesson } from "@/features/knowledge";
import { parseJson } from "@/lib/utils";
import { LessonPlayer, type LessonBodyKey } from "@/components/learning/lesson-player";
import { Markdown } from "@/components/markdown";
import type { LessonStatus } from "@/lib/progress-logic";
import { TRY_IT } from "../../../../../prisma/content/try-it";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const l = await prisma.lesson.findUnique({ where: { slug }, select: { title: true } });
  return { title: l?.title ?? "Bài học" };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getUser();
  const lesson = await prisma.lesson.findUnique({
    where: { slug },
    include: {
      chapter: { include: { module: true } },
      flashcards: { where: { userCreated: false }, orderBy: { id: "asc" } },
      // Quiz bài học chỉ gồm câu viết tay; câu kiểm chứng tải riêng (không tính điểm bài).
      quiz: { include: { questions: { where: { source: "LESSON", retiredAt: null }, orderBy: { order: "asc" } } } },
    },
  });
  if (!lesson) notFound();

  const [progress, bookmark, notes, roadmap, references, knowledgeQuestions] = await Promise.all([
    prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } } }),
    prisma.bookmark.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } } }),
    prisma.note.findMany({ where: { userId: user.id, lessonId: lesson.id }, orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }] }),
    getRoadmap(user.id),
    publishedUnitsForLesson(lesson.slug),
    lesson.quiz ? knowledgeQuestionsForQuiz(lesson.quiz.id) : Promise.resolve([]),
  ]);
  const idx = roadmap.lessons.findIndex((l) => l.id === lesson.id);
  const me = roadmap.lessons[idx];
  const prev = roadmap.lessons[idx - 1];
  const next = roadmap.lessons[idx + 1];

  const keys: LessonBodyKey[] = ["why", "what", "how", "visualExample", "realExample", "summary"];
  const bodies = lesson.format === "html" ? {} : Object.fromEntries(keys.map((k) => [k, <Markdown key={k}>{lesson[k]}</Markdown>]));

  return (
    <LessonPlayer
      key={lesson.id}
      bodies={bodies}
      lesson={{
        id: lesson.id,
        slug: lesson.slug,
        title: lesson.title,
        moduleTitle: lesson.chapter.module.title,
        moduleSlug: lesson.chapter.module.slug,
        estMinutes: lesson.estMinutes,
        difficulty: lesson.difficulty,
        objectives: parseJson(lesson.objectives, []),
        keyPoints: parseJson(lesson.keyPoints, []),
        why: lesson.why,
        what: lesson.what,
        how: lesson.how,
        visualExample: lesson.visualExample,
        realExample: lesson.realExample,
        summary: lesson.summary,
        checklist: parseJson(lesson.checklist, []),
        tags: lesson.tags.split(",").filter(Boolean),
        kind: lesson.kind,
        format: lesson.format,
        source: lesson.source,
        prerequisites: me?.prerequisites ?? [],
        flashcards: lesson.flashcards.map((f) => ({ id: f.id, front: f.front, back: f.back })),
        quizId: lesson.quiz?.id ?? null,
        references,
        knowledgeQuestions,
        tryIt: TRY_IT[lesson.slug] ?? null,
        // Không gửi đáp án xuống client – chấm điểm ở server
        questions: (lesson.quiz?.questions ?? []).map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, code: q.code, options: parseJson(q.options, []), topic: q.topic })),
      }}
      progress={{
        status: (progress?.status as LessonStatus) ?? "NOT_STARTED",
        currentSection: progress?.currentSection ?? 0,
        maxSection: progress?.maxSection ?? 0,
        checklistState: parseJson(progress?.checklistState, []),
        bestScore: progress?.bestScore ?? null,
        lastScore: progress?.lastScore ?? null,
        attempts: progress?.attempts ?? 0,
        timeSpentSec: progress?.timeSpentSec ?? 0,
      }}
      bookmarked={!!bookmark}
      notes={notes}
      prevLesson={prev ? { slug: prev.slug, title: prev.title } : null}
      nextLesson={next ? { slug: next.slug, title: next.title } : null}
      passScore={user.settings.passScore}
    />
  );
}
