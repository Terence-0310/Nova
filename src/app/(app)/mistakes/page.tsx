import Link from "next/link";
import { BookOpen, PencilLine, RotateCcw } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { parseJson } from "@/lib/utils";
import { formatRelative } from "@/lib/dates";
import { QUESTION_TYPE_LABEL, type QuestionType } from "@/lib/grading";
import { ResolveButton } from "./resolve-button";

export const metadata = { title: "Sổ lỗi sai" };

function display(q: { type: string; options: string; answer: string }, value: string) {
  if (q.type === "FILL_BLANK") return value || "(bỏ trống)";
  return parseJson<string[]>(q.options, [])[Number(value)] ?? "(bỏ trống)";
}

export default async function MistakesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const user = await getUser();
  const showResolved = show === "resolved";
  const [items, openCount, resolvedCount] = await Promise.all([
    prisma.mistakeRecord.findMany({
      where: { userId: user.id, resolved: showResolved, question: { retiredAt: null } },
      orderBy: [{ lastWrongAt: "desc" }],
      include: { question: true, lesson: { select: { title: true, slug: true, chapter: { select: { module: { select: { title: true } } } } } } },
    }),
    prisma.mistakeRecord.count({ where: { userId: user.id, resolved: false, question: { retiredAt: null } } }),
    prisma.mistakeRecord.count({ where: { userId: user.id, resolved: true, question: { retiredAt: null } } }),
  ]);

  const groups = new Map<string, { lesson: (typeof items)[number]["lesson"]; items: typeof items }>();
  for (const m of items) {
    const g = groups.get(m.lesson.slug) ?? { lesson: m.lesson, items: [] };
    g.items.push(m);
    groups.set(m.lesson.slug, g);
  }

  return (
    <div>
      <PageHeader
        title="Sổ lỗi sai"
        actions={
          openCount > 0 && (
            <Link href="/quiz/mistakes" className={buttonVariants({})}>
              <PencilLine /> Mini test từ {Math.min(10, openCount)} câu sai
            </Link>
          )
        }
      />
      <div className="mb-5 flex gap-2">
        <Link href="/mistakes" className={buttonVariants({ variant: showResolved ? "ghost" : "secondary", size: "sm" })}>
          Cần ôn ({openCount})
        </Link>
        <Link href="/mistakes?show=resolved" className={buttonVariants({ variant: showResolved ? "secondary" : "ghost", size: "sm" })}>
          Đã khắc phục ({resolvedCount})
        </Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={showResolved ? "Wrench" : "ShieldCheck"}
          title={showResolved ? "Chưa khắc phục lỗi nào" : "Sổ lỗi sai đang trống"}
          description={showResolved ? "Làm mini test từ câu sai để biến lỗi thành kiến thức." : "Khi làm sai câu nào trong bài kiểm tra, nó sẽ xuất hiện ở đây để bạn ôn lại."}
        />
      ) : (
        <div className="space-y-5">
          {[...groups.values()].map((g) => (
            <Card key={g.lesson.slug} className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-secondary/40 px-5 py-4">
                {/* Tên bài chiếm trọn một hàng trên màn hẹp, nút xuống hàng dưới (không bóp tên còn một chữ mỗi dòng) */}
                <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <p className="text-xs text-muted">{g.lesson.chapter.module.title}</p>
                  <p className="font-display font-semibold text-headline">{g.lesson.title}</p>
                </div>
                <Badge tone={showResolved ? "teal" : "warn"}>{g.items.length} câu</Badge>
                {!showResolved && (
                  <>
                    <Link href={`/lessons/${g.lesson.slug}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      <BookOpen /> Học lại bài
                    </Link>
                    <Link href={`/quiz/mistakes?lesson=${g.lesson.slug}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                      <RotateCcw /> Test lại
                    </Link>
                  </>
                )}
              </div>
              <ul className="divide-y divide-line">
                {g.items.map((m) => (
                  <li key={m.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start gap-2">
                      <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                        <div className="mb-1 flex flex-wrap gap-1.5">
                          <Badge tone="mint">{QUESTION_TYPE_LABEL[m.question.type as QuestionType]}</Badge>
                          <Badge tone="outline">{m.topic}</Badge>
                          {m.wrongCount > 1 && <Badge tone="danger">sai {m.wrongCount} lần</Badge>}
                        </div>
                        <p className="font-medium text-headline">{m.question.prompt}</p>
                        {m.question.code && <pre tabIndex={0} className="mt-2 overflow-x-auto rounded-lg bg-code-bg p-3 font-mono text-xs text-code-ink">{m.question.code}</pre>}
                        <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                          <p className="text-paragraph">
                            Bạn đã chọn: <span className="text-danger line-through decoration-danger/50">{display(m.question, m.wrongAnswer)}</span>
                          </p>
                          <p className="text-paragraph">
                            Đúng là:{" "}
                            <b className="text-headline">{m.question.type === "FILL_BLANK" ? parseJson<string[]>(m.question.answer, [])[0] : display(m.question, m.question.answer)}</b>
                          </p>
                        </div>
                        <p className="mt-2 rounded-xl bg-secondary/70 p-2.5 text-sm text-paragraph">💡 {m.question.explanation}</p>
                        <p className="mt-1.5 text-[11px] text-muted">
                          {showResolved && m.resolvedAt ? `Khắc phục ${formatRelative(m.resolvedAt)}` : `Sai lần gần nhất ${formatRelative(m.lastWrongAt)}`}
                        </p>
                      </div>
                      <ResolveButton id={m.id} resolved={m.resolved} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
