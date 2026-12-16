import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { getUser } from "@/features/user";
import { getRoadmap, SECTION_COUNT } from "@/features/progress";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMinutes } from "@/lib/dates";
import { TrackSwitcher } from "@/components/learning/track-switcher";
import { ACTIVE_TRACKS } from "@/lib/tracks";
import { JourneyMap } from "@/components/journey/journey-map";
import { toJourneyModule } from "@/components/journey/to-journey";

export const metadata = { title: "Hành trình của tôi" };

export default async function RoadmapPage() {
  const user = await getUser();
  const r = await getRoadmap(user.id);
  const scope = r.activeLessons.length ? r.activeLessons : r.lessons;
  const remaining = scope.filter((l) => l.status !== "PASSED" && l.status !== "MASTERED").reduce((s, l) => s + l.estMinutes, 0);
  const scopeDone = scope.filter((l) => l.status === "PASSED" || l.status === "MASTERED").length;
  const scopePct = scope.length ? Math.round((scopeDone / scope.length) * 100) : 0;
  const scopeLabel = ACTIVE_TRACKS.find((t) => t.id === r.activeTrack)?.label ?? "";
  const groups = [...r.tracks].sort((a, b) => Number(b.active) - Number(a.active)).map((t) => ({ ...t, modules: r.modules.filter((m) => m.track === t.id) }));

  return (
    <div>
      <PageHeader
        eyebrow="NOVA Journey"
        title="Hành trình của tôi"
        description="Mỗi chặng là một bài 7–13 phút. Chỉ cần biết bước tiếp theo — bản đồ giữ phần còn lại cho bạn."
        actions={<TrackSwitcher value={r.activeTrack} />}
      />

      <div className="mb-8 grid gap-4 lg:grid-cols-3">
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
              <div key={t.id} className={cn("rounded-xl border p-3", t.active ? "border-lavender bg-lavender-soft/60" : "border-line")}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate font-semibold text-headline">{t.title}</span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {t.done}/{t.total}
                  </span>
                </div>
                <Progress value={t.percent} size="sm" className="mt-1.5" />
                <p className="mt-1 text-xs text-muted">
                  {t.modules} module · còn {formatMinutes(t.minutesLeft)}
                </p>
              </div>
            ))}
          </div>
        </Card>
        {r.next && (
          <Card className="flex flex-col border-lavender bg-lavender-soft p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-lavender-ink">
              <Sparkles className="h-4 w-4" aria-hidden /> Gợi ý học tiếp
            </p>
            <p className="mt-2 font-display text-lg font-bold leading-snug text-headline">{r.next.title}</p>
            <p className="text-sm text-muted">{r.next.moduleTitle}</p>
            <Link href={`/lessons/${r.next.slug}`} className={cn(buttonVariants({}), "mt-auto w-full")}>
              {r.next.status === "IN_PROGRESS" ? "Tiếp tục" : "Học ngay"} <ArrowRight aria-hidden />
            </Link>
          </Card>
        )}
      </div>

      {groups.map((g) =>
        g.active ? (
          <section key={g.id} className="mb-12" aria-labelledby={`track-${g.id}`}>
            <div className="mb-4">
              <h2 id={`track-${g.id}`} className="font-display text-xl font-bold text-headline">
                {g.title}
              </h2>
              <p className="text-sm text-paragraph">
                {g.description} <span className="text-muted">Kết quả: {g.outcome}</span>
              </p>
            </div>
            <JourneyMap modules={g.modules.map(toJourneyModule)} currentLessonId={r.next?.id ?? null} sectionCount={SECTION_COUNT} />
          </section>
        ) : (
          <details key={g.id} className="mb-10 rounded-[var(--radius-card)] border border-dashed border-line p-4">
            <summary className="cursor-pointer font-display text-lg font-bold text-headline">
              {g.title}{" "}
              <span className="text-sm font-medium text-muted">
                · {g.done}/{g.total} bài · chưa chọn — bấm để xem
              </span>
            </summary>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {g.modules.map((m) => (
                <li key={m.slug}>
                  <Link href={`/modules/${m.slug}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-lavender">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lavender-soft text-lavender-ink">
                      <Icon name={m.icon} className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-headline">{m.title}</span>
                      <span className="text-xs text-muted">
                        {m.done}/{m.total} bài · {formatMinutes(m.minutes)}
                      </span>
                    </span>
                    {m.percent === 100 && <Badge tone="mint">Xong</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ),
      )}
    </div>
  );
}
