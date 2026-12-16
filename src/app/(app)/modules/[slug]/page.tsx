import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookMarked, Clock, ExternalLink, Layers3, ListChecks, PencilLine, Route } from "lucide-react";
import { getUser } from "@/features/user";
import { getRoadmap, SECTION_COUNT } from "@/features/progress";
import { publishedSourcesForLessons } from "@/features/knowledge";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { buttonVariants } from "@/components/ui/button";
import { StatusIcon, StatusBadge, DIFFICULTY_LABEL } from "@/components/learning/status";
import { JourneyMap } from "@/components/journey/journey-map";
import { EnrollButton } from "@/components/learning/enroll-button";
import { prisma } from "@/lib/db";
import { toJourneyModule } from "@/components/journey/to-journey";
import { formatMinutes } from "@/lib/dates";
import { TRACKS } from "@/lib/tracks";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: `Khóa học · ${(await params).slug}` };
}

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getUser();
  const r = await getRoadmap(user.id);
  const m = r.modules.find((x) => x.slug === slug);
  if (!m) notFound();
  const enrolled = !!(await prisma.enrollment.findUnique({ where: { userId_moduleId: { userId: user.id, moduleId: m.id } }, select: { id: true } }));
  const lessons = m.chapters.flatMap((c) => c.lessons);
  const own = new Set(lessons.map((l) => l.slug));
  const next = lessons.find((l) => l.status === "IN_PROGRESS") ?? lessons.find((l) => l.status === "NOT_STARTED") ?? lessons.find((l) => l.status === "NEEDS_REVIEW");
  // Bài "hiện tại" trong module này: ưu tiên gợi ý toàn cục nếu nó thuộc module, nếu không thì bài kế tiếp của module
  const currentId = r.next && own.has(r.next.slug) ? r.next.id : (next?.id ?? null);

  // Mục tiêu: lấy từ objectives thật của các bài (không tự viết thêm)
  const objectives = [...new Set(lessons.map((l) => l.objectives[0]).filter(Boolean))].slice(0, 6);
  // Kiến thức nên có trước: bài tiên quyết nằm NGOÀI module này
  const external = new Map<string, { slug: string; title: string; done: boolean }>();
  for (const l of lessons) for (const p of l.prerequisites) if (!own.has(p.slug)) external.set(p.slug, p);
  const sources = await publishedSourcesForLessons([...own]);

  return (
    <div>
      <Link href="/modules" className="mb-3 inline-flex items-center gap-1 rounded-lg text-sm text-muted hover:text-headline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Tất cả khóa học
      </Link>

      <section className="mb-8 overflow-hidden rounded-[var(--radius-xl)] bg-brand-soft">
        <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-center">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-surface text-brand-ink shadow-[var(--shadow-card)]">
            <Icon name={m.icon} className="h-8 w-8" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="brand">{TRACKS[m.track].title}</Badge>
              <Badge tone="outline">{m.level}</Badge>
              {m.percent === 100 && <Badge tone="mint">Hoàn thành</Badge>}
            </div>
            <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight text-headline sm:text-3xl">{m.title}</h1>
            <p className="mt-1 max-w-3xl text-paragraph">{m.description}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-paragraph">
              <span className="flex items-center gap-1.5">
                <Layers3 className="h-4 w-4 text-brand-ink" aria-hidden /> {m.chapters.length} chương · {m.total} bài
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-brand-ink" aria-hidden /> {formatMinutes(m.minutes)}
              </span>
            </div>
            <div className="mt-3 flex max-w-md items-center gap-3">
              <Progress value={m.percent} className="flex-1 bg-surface" label={`Tiến độ ${m.title}`} />
              <span className="shrink-0 text-sm font-bold tabular-nums text-headline">
                {m.done}/{m.total} bài
              </span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-2 lg:items-end">
            {next && (
              <Link href={`/lessons/${next.slug}`} className={buttonVariants({ size: "lg" })}>
                {next.status === "IN_PROGRESS" ? "Tiếp tục" : next.status === "NEEDS_REVIEW" ? "Ôn lại" : m.done ? "Học tiếp" : "Bắt đầu"} <ArrowRight aria-hidden />
              </Link>
            )}
            <EnrollButton key={String(enrolled)} slug={m.slug} title={m.title} enrolled={enrolled} allowLeave variant={next ? "outline" : "primary"} className="lg:justify-end" />
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          {objectives.length > 0 && (
            <section aria-labelledby="obj-h">
              <h2 id="obj-h" className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-headline">
                <ListChecks className="h-5 w-5 text-brand-ink" aria-hidden /> Bạn sẽ làm được
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {objectives.map((o) => (
                  <li key={o} className="flex gap-2.5 rounded-xl border border-line bg-surface p-3 text-sm text-paragraph">
                    <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-state-completed" />
                    <span className="min-w-0">{o}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="journey-h">
            <h2 id="journey-h" className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-headline">
              <Route className="h-5 w-5 text-brand-ink" aria-hidden /> Hành trình của khóa học
            </h2>
            <JourneyMap modules={[toJourneyModule(m)]} currentLessonId={currentId} sectionCount={SECTION_COUNT} selectable={false} maxColumns={5} detail="overlay" />
          </section>

          <section aria-labelledby="cur-h">
            <h2 id="cur-h" className="mb-3 flex items-center gap-2 font-display text-lg font-bold text-headline">
              <Layers3 className="h-5 w-5 text-brand-ink" aria-hidden /> Chương trình học
            </h2>
            <div className="space-y-3">
              {m.chapters.map((c, ci) => {
                const done = c.lessons.filter((l) => l.status === "PASSED" || l.status === "MASTERED").length;
                const open = c.lessons.some((l) => l.id === currentId) || (ci === 0 && !currentId);
                return (
                  <details key={c.id} open={open} className="group rounded-[var(--radius-card)] border border-line bg-surface">
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink">{ci + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-headline">{c.title}</span>
                        <span className="text-xs text-muted">
                          {done}/{c.lessons.length} bài · {formatMinutes(c.lessons.reduce((s, l) => s + l.estMinutes, 0))}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
                    </summary>
                    <ol className="space-y-1 border-t border-line p-2">
                      {c.lessons.map((l, li) => (
                        <li key={l.id} className="flex flex-wrap items-center gap-3 rounded-xl p-2 hover:bg-surface-2 sm:flex-nowrap">
                          <StatusIcon status={l.status} />
                          <div className="min-w-0 flex-1">
                            <Link href={`/lessons/${l.slug}`} className="block truncate font-semibold text-headline hover:underline">
                              {li + 1}. {l.title}
                            </Link>
                            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" aria-hidden /> {l.estMinutes} phút
                              </span>
                              <span>{DIFFICULTY_LABEL[l.difficulty]}</span>
                              {l.bestScore != null && <span>Cao nhất {l.bestScore}%</span>}
                            </p>
                          </div>
                          {l.status !== "NOT_STARTED" && <StatusBadge status={l.status} />}
                          {l.hasQuiz && (
                            <Link href={`/quiz/${l.slug}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                              <PencilLine aria-hidden /> Kiểm tra
                            </Link>
                          )}
                        </li>
                      ))}
                    </ol>
                  </details>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-2 font-display font-bold text-headline">Kiến thức nên có trước</h2>
            {external.size === 0 ? (
              <p className="text-sm text-muted">Không yêu cầu bài từ khóa học khác — có thể bắt đầu ngay.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {[...external.values()].map((p) => (
                  <li key={p.slug} className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", p.done ? "bg-state-completed" : "bg-state-locked")} aria-hidden />
                    <Link href={`/lessons/${p.slug}`} className="min-w-0 truncate text-paragraph hover:text-headline hover:underline">
                      {p.title}
                    </Link>
                    <span className="ml-auto shrink-0 text-xs text-muted">{p.done ? "Đã xong" : "Chưa học"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-1 flex items-center gap-2 font-display font-bold text-headline">
              <BookMarked className="h-5 w-5 text-brand-ink" aria-hidden /> Nguồn tham chiếu
            </h2>
            {sources.length === 0 ? (
              <p className="text-sm text-muted">Chưa có đơn vị tri thức nào của khóa học này được kiểm duyệt và xuất bản, nên chưa hiển thị nguồn. Nguồn sẽ xuất hiện sau khi quản trị viên duyệt.</p>
            ) : (
              <ul className="mt-2 space-y-3 text-sm">
                {sources.map((s) => (
                  <li key={s.sourceId}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 font-semibold text-brand-ink hover:underline">
                      {s.title} <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    </a>
                    {s.publisher && <p className="text-xs text-muted">{s.publisher}</p>}
                    <p className="text-xs text-muted">Dùng cho: {s.units.join(", ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
