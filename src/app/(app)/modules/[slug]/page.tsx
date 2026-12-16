import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, PencilLine } from "lucide-react";
import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { buttonVariants } from "@/components/ui/button";
import { StatusIcon, StatusBadge, DIFFICULTY_LABEL } from "@/components/learning/status";
import { formatMinutes } from "@/lib/dates";

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getUser();
  const r = await getRoadmap(user.id);
  const m = r.modules.find((x) => x.slug === slug);
  if (!m) notFound();
  const lessons = m.chapters.flatMap((c) => c.lessons);
  const next = lessons.find((l) => l.status === "IN_PROGRESS") ?? lessons.find((l) => l.status === "NOT_STARTED") ?? lessons.find((l) => l.status === "NEEDS_REVIEW");

  return (
    <div>
      <Link href="/modules" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-headline">
        <ArrowLeft className="h-4 w-4" /> Tất cả module
      </Link>
      <Card className="mb-6 overflow-hidden border-2 border-stroke">
        <div className="flex flex-col gap-5 bg-secondary/50 p-6 sm:flex-row sm:items-center">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-stroke bg-accent text-accent-ink">
            <Icon name={m.icon} className="h-8 w-8" />
          </span>
          <div className="flex-1">
            <Badge tone="outline">{m.level}</Badge>
            <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">{m.title}</h1>
            <p className="mt-1 text-paragraph">{m.description}</p>
            <div className="mt-3 flex items-center gap-3">
              <Progress value={m.percent} className="max-w-xs" />
              <span className="text-sm font-bold text-headline">
                {m.done}/{m.total} bài · {formatMinutes(m.minutes)}
              </span>
            </div>
          </div>
          {next && (
            <Link href={`/lessons/${next.slug}`} className={buttonVariants({ size: "lg" })}>
              {next.status === "IN_PROGRESS" ? "Tiếp tục" : "Bắt đầu"} <ArrowRight />
            </Link>
          )}
        </div>
      </Card>

      {m.chapters.map((c, ci) => (
        <div key={c.id} className="mb-6">
          <h2 className="mb-3 font-display text-lg font-bold">
            Chương {ci + 1}: {c.title}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {c.lessons.map((l, li) => (
              <Card key={l.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <StatusIcon status={l.status} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-muted">BÀI {li + 1}</p>
                    <Link href={`/lessons/${l.slug}`} className="font-display font-semibold text-headline hover:underline">
                      {l.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {l.estMinutes} phút
                      </span>
                      <span>· {DIFFICULTY_LABEL[l.difficulty]}</span>
                      {l.bestScore != null && <span>· Cao nhất {l.bestScore}%</span>}
                    </div>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                {l.status !== "NOT_STARTED" && <Progress value={(l.maxSection / 9) * 100 + (l.status === "PASSED" || l.status === "MASTERED" ? 12 : 0)} size="sm" className="mt-4" />}
                <div className="mt-4 flex gap-2">
                  <Link href={`/lessons/${l.slug}`} className={buttonVariants({ size: "sm", variant: l.status === "NOT_STARTED" || l.status === "IN_PROGRESS" ? "primary" : "secondary" })}>
                    {l.status === "NOT_STARTED" ? "Học bài" : l.status === "IN_PROGRESS" ? "Tiếp tục" : "Xem lại"}
                  </Link>
                  <Link href={`/quiz/${l.slug}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                    <PencilLine /> Làm kiểm tra
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
