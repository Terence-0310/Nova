import Link from "next/link";
import { ArrowRight, Clock, Lock, Sparkles } from "lucide-react";
import { getUser } from "@/features/user";
import { getRoadmap } from "@/features/progress";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { buttonVariants } from "@/components/ui/button";
import { StatusIcon, StatusLegend, StatusBadge, DIFFICULTY_LABEL } from "@/components/learning/status";
import { parseJson, cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/dates";
import { TrackSwitcher } from "@/components/learning/track-switcher";
import { ACTIVE_TRACKS } from "@/lib/tracks";

export const metadata = { title: "Lộ trình học" };

export default async function RoadmapPage() {
  const user = await getUser();
  const r = await getRoadmap(user.id);
  const focus = parseJson<string[]>(user.focusAreas, []);
  const scope = r.activeLessons.length ? r.activeLessons : r.lessons;
  const remaining = scope.filter((l) => l.status !== "PASSED" && l.status !== "MASTERED").reduce((s, l) => s + l.estMinutes, 0);
  const scopeDone = scope.filter((l) => l.status === "PASSED" || l.status === "MASTERED").length;
  const scopePct = scope.length ? Math.round((scopeDone / scope.length) * 100) : 0;
  const scopeLabel = ACTIVE_TRACKS.find((t) => t.id === r.activeTrack)?.label ?? "";
  const groups = [...r.tracks].sort((a, b) => Number(b.active) - Number(a.active)).map((t) => ({ ...t, modules: r.modules.filter((m) => m.track === t.id) }));

  return (
    <div>
      <PageHeader
        eyebrow="Learning Roadmap"
        title="Lộ trình của bạn"
        description="Module → chương → bài. Mỗi bài 7–13 phút. Không cần nhìn hết — chỉ cần biết bước tiếp theo."
        actions={<TrackSwitcher value={r.activeTrack} />}
      />

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm text-muted">Tiến độ · {scopeLabel}</p>
              <p className="font-display text-3xl font-bold text-headline">
                {scopePct}% <span className="text-base font-medium text-muted">· {scopeDone}/{scope.length} bài</span>
              </p>
            </div>
            <p className="text-sm text-muted">Còn khoảng {formatMinutes(remaining)} nội dung</p>
          </div>
          <Progress value={scopePct} size="lg" className="mt-3" label="Tiến độ lộ trình" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {r.tracks.map((t) => (
              <div key={t.id} className={cn("rounded-xl border p-3", t.active ? "border-stroke bg-accent-soft/40" : "border-line")}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-headline">{t.title}</span>
                  <span className="text-muted">{t.done}/{t.total}</span>
                </div>
                <Progress value={t.percent} size="sm" className="mt-1.5" />
                <p className="mt-1 text-xs text-muted">{t.modules} module · còn {formatMinutes(t.minutesLeft)}</p>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <StatusLegend />
          </div>
        </Card>
        {r.next && (
          <Card className="border-2 border-stroke bg-accent-soft p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
              <Sparkles className="h-3.5 w-3.5" /> Gợi ý học tiếp
            </p>
            <p className="mt-2 font-display text-lg font-bold leading-snug text-headline">{r.next.title}</p>
            <p className="text-sm text-muted">{r.next.moduleTitle}</p>
            <Link href={`/lessons/${r.next.slug}`} className={cn(buttonVariants({}), "mt-4 w-full")}>
              {r.next.status === "IN_PROGRESS" ? "Tiếp tục" : "Học ngay"} <ArrowRight />
            </Link>
          </Card>
        )}
      </div>

      {groups.map((g) => {
        const body = (
      <div className="relative space-y-5">
        {g.modules.map((m, mi) => {
          const prioritized = focus.includes(m.slug);
          return (
            <section key={m.slug} className="relative">
              <Card className={cn("overflow-hidden", m.percent === 100 && "border-tertiary")}>
                <div className="flex flex-wrap items-center gap-4 border-b border-line bg-secondary/40 p-5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-stroke bg-surface text-headline">
                    <Icon name={m.icon} className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-muted">MODULE {mi + 1}</span>
                      <Badge tone="outline">{m.level}</Badge>
                      {prioritized && <Badge tone="yellow">Bạn ưu tiên</Badge>}
                      {m.percent === 100 && <Badge tone="teal">Hoàn thành</Badge>}
                    </div>
                    <Link href={`/modules/${m.slug}`} className="font-display text-lg font-bold text-headline hover:underline">
                      {m.title}
                    </Link>
                    <p className="text-sm text-paragraph">{m.description}</p>
                  </div>
                  <div className="w-full sm:w-44">
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-muted">{formatMinutes(m.minutes)}</span>
                      <span className="font-bold text-headline">
                        {m.done}/{m.total} bài
                      </span>
                    </div>
                    <Progress value={m.percent} size="sm" />
                  </div>
                </div>
                <div className="p-5">
                  {m.chapters.map((c) => (
                    <div key={c.id} className="mb-2 last:mb-0">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{c.title}</p>
                      <ol className="relative ml-4 space-y-1 border-l-2 border-dashed border-line pl-0">
                        {c.lessons.map((l) => {
                          const isNext = r.next?.id === l.id;
                          return (
                            <li key={l.id} className="relative -ml-4">
                              <Link
                                href={`/lessons/${l.slug}`}
                                className={cn("flex items-center gap-3 rounded-xl p-2 pr-3 transition-colors hover:bg-secondary/60", isNext && "bg-accent-soft ring-2 ring-stroke")}
                              >
                                <StatusIcon status={l.status} />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-headline">{l.title}</p>
                                  <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                                    <span className="flex items-center gap-1">
                                      <Clock className="h-3 w-3" /> {l.estMinutes} phút
                                    </span>
                                    <span>{DIFFICULTY_LABEL[l.difficulty]}</span>
                                    {l.bestScore != null && <span>Điểm cao nhất {l.bestScore}%</span>}
                                    {!l.ready && l.status === "NOT_STARTED" && (
                                      <span className="flex items-center gap-1" title={`Nên học trước: ${l.prerequisites.filter((p) => !p.done).map((p) => p.title).join(", ")}`}>
                                        <Lock className="h-3 w-3" /> Nên học trước: {l.prerequisites.filter((p) => !p.done).map((p) => p.title).join(", ")}
                                      </span>
                                    )}
                                  </p>
                                </div>
                                {isNext ? <Badge tone="navy">Tiếp theo</Badge> : l.status !== "NOT_STARTED" && <StatusBadge status={l.status} />}
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          );
        })}
      </div>
        );
        return g.active ? (
          <section key={g.id} className="mb-10" aria-labelledby={`track-${g.id}`}>
            <div className="mb-4">
              <h2 id={`track-${g.id}`} className="font-display text-xl font-bold text-headline">{g.title}</h2>
              <p className="text-sm text-paragraph">{g.description} <span className="text-muted">Kết quả: {g.outcome}</span></p>
            </div>
            {body}
          </section>
        ) : (
          <details key={g.id} className="mb-10 rounded-[var(--radius-card)] border border-dashed border-line p-4">
            <summary className="cursor-pointer font-display text-lg font-bold text-headline">
              {g.title} <span className="text-sm font-medium text-muted">· {g.done}/{g.total} bài · chưa chọn — bấm để xem</span>
            </summary>
            <div className="mt-4">{body}</div>
          </details>
        );
      })}
    </div>
  );
}
