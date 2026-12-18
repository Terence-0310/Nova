import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { parseJson } from "@/lib/utils";
import { QuizRunner } from "@/components/learning/quiz-runner";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Mini test từ lỗi sai" };

/** Mini test sinh từ các câu đã làm sai (ưu tiên sai nhiều lần, gần đây). */
export default async function MistakeQuizPage({ searchParams }: { searchParams: Promise<{ lesson?: string }> }) {
  const { lesson } = await searchParams;
  const user = await getUser();
  const mistakes = await prisma.mistakeRecord.findMany({
    where: { userId: user.id, resolved: false, question: { retiredAt: null }, ...(lesson ? { lesson: { slug: lesson } } : {}) },
    orderBy: [{ wrongCount: "desc" }, { lastWrongAt: "desc" }],
    take: 10,
    include: { question: true, lesson: { select: { title: true } } },
  });

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/mistakes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-headline">
        <ArrowLeft className="h-4 w-4" /> Sổ lỗi sai
      </Link>
      <PageHeader eyebrow="Mini test" title="Ôn lại phần đã sai" description="Trả lời đúng câu nào → lỗi đó được đánh dấu đã khắc phục. Sai lần nữa cũng không sao, nó sẽ quay lại sau." />
      {mistakes.length === 0 ? (
        <EmptyState icon="ShieldCheck" title="Không còn lỗi sai nào cần ôn" description="Bạn đã khắc phục hết. Thật đáng tự hào!" action={<Link href="/" className={buttonVariants({})}>Về tổng quan</Link>} />
      ) : (
        <QuizRunner
          mode="MISTAKE_REVIEW"
          questions={mistakes.map((m) => ({ id: m.question.id, type: m.question.type, prompt: m.question.prompt, code: m.question.code, options: parseJson(m.question.options, []), topic: m.topic, lessonTitle: m.lesson.title }))}
        />
      )}
    </div>
  );
}
