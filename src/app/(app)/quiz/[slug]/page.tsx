import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { parseJson } from "@/lib/utils";
import { QuizRunner } from "@/components/learning/quiz-runner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Kiểm tra" };

export default async function QuizPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getUser();
  const lesson = await prisma.lesson.findUnique({ where: { slug }, include: { quiz: { include: { questions: { where: { source: "LESSON", retiredAt: null }, orderBy: { order: "asc" } } } } } });
  if (!lesson?.quiz) notFound();
  const [progress, history, roadmap] = await Promise.all([
    prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } } }),
    prisma.quizAttempt.findMany({ where: { userId: user.id, quizId: lesson.quiz.id, kind: "LESSON" }, orderBy: { createdAt: "desc" }, take: 8 }),
    getRoadmap(user.id),
  ]);
  const idx = roadmap.lessons.findIndex((l) => l.id === lesson.id);
  const next = roadmap.lessons[idx + 1];

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/lessons/${slug}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-headline">
        <ArrowLeft className="h-4 w-4" /> Về bài học
      </Link>
      <PageHeader
        eyebrow="Bài kiểm tra"
        title={lesson.title}
        description={progress?.attempts ? `Cao nhất ${progress.bestScore}% · gần nhất ${progress.lastScore}% · ${progress.attempts} lượt` : "5 câu ngắn, chấm điểm ngay, có giải thích từng câu."}
      />
      <QuizRunner
        quizId={lesson.quiz.id}
        lessonId={lesson.id}
        passScore={user.settings.passScore}
        nextLessonSlug={next?.slug}
        questions={lesson.quiz.questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, code: q.code, options: parseJson(q.options, []), topic: q.topic }))}
      />
      {history.length > 0 && (
        <Card className="mt-8 p-5">
          <h3 className="mb-3 font-display font-semibold">Lịch sử làm bài</h3>
          <ul className="divide-y divide-line text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between py-2">
                <span className="text-paragraph">{h.createdAt.toLocaleString("vi-VN")}</span>
                <span className="font-semibold text-headline">
                  {h.score}% · {h.correctCount}/{h.total}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
