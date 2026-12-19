import Link from "next/link";
import { ArrowRight, Lock, MapPin, Unlock } from "lucide-react";
import { prisma } from "@/lib/db";
import { stepProgress } from "@/lib/lesson-steps";
import { getUser } from "@/features/user";
import { getRoadmap, SECTION_COUNT } from "@/features/progress";
import { PageHeader } from "@/components/ui/page-header";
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
  // Bài hiện tại = bài hệ thống chọn học tiếp; bài tiếp theo = bài chưa xong kế sau nó trong lộ trình đang chọn
  const current = r.next;
  const order = scope;
  const idx = current ? order.findIndex((l) => l.id === current.id) : -1;
  const after = idx >= 0 ? order.slice(idx + 1).find((l) => l.status !== "PASSED" && l.status !== "MASTERED") ?? null : null;
  const afterMissing = after ? after.prerequisites.filter((p) => !p.done) : [];
  const passScore = (await prisma.userSettings.findUnique({ where: { userId: user.id }, select: { passScore: true } }))?.passScore ?? 70;
  const groups = [...r.tracks].sort((a, b) => Number(b.active) - Number(a.active)).map((t) => ({ ...t, modules: r.modules.filter((m) => m.track === t.id) }));

  return (
    <div>
      <PageHeader
        title="Hành trình"
        actions={<TrackSwitcher value={r.activeTrack} />}
      />

      {/* Bây giờ học gì: bài hiện tại → bài tiếp theo + điều kiện mở khóa. Đặt trước mọi số liệu (ở 390px vẫn thấy ngay). */}
      <section data-testid="journey-now" aria-labelledby="journey-now-title" className="mb-6 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
        <h2 id="journey-now-title" className="sr-only">
          Vị trí hiện tại trên hành trình
        </h2>
        <ol className="grid gap-3 md:grid-cols-2">
          {current ? (
            <li className="flex min-w-0 flex-col rounded-xl bg-brand-soft p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-ink">
                <MapPin className="h-3.5 w-3.5" aria-hidden /> Bài hiện tại
              </p>
              <p className="mt-1.5 font-display text-lg font-bold leading-snug text-headline">{current.title}</p>
              <p className="text-sm text-paragraph">
                {current.moduleTitle} · ~{current.estMinutes} phút
                {current.status !== "NOT_STARTED" && ` · đã xong ${stepProgress(current.maxSection)}%`}
              </p>
              <Link href={`/lessons/${current.slug}`} className={cn(buttonVariants({}), "mt-3 self-start")}>
                {current.status === "NOT_STARTED" ? "Bắt đầu" : "Học tiếp"} <ArrowRight aria-hidden />
              </Link>
            </li>
          ) : (
            <li className="rounded-xl bg-mint-soft p-4 text-sm text-mint-ink">Bạn đã đi hết lộ trình đang chọn.</li>
          )}
          {after && (
            <li className="flex min-w-0 flex-col rounded-xl border border-line p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden /> Bài tiếp theo
              </p>
              <p className="mt-1.5 font-display text-lg font-bold leading-snug text-headline">{after.title}</p>
              {afterMissing.length > 0 ? (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-paragraph">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                  <span>
                    Mở khóa khi bạn qua bài {afterMissing.map((p) => `“${p.title}”`).join(", ")} (đạt từ {passScore}% bài kiểm tra).
                  </span>
                </p>
              ) : (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-mint-ink">
                  <Unlock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    Đã đủ điều kiện
                    {after.prerequisites.length > 0 ? `: bạn đã qua ${after.prerequisites.map((p) => `“${p.title}”`).join(", ")}.` : ", không cần bài nào trước."}
                  </span>
                </p>
              )}
            </li>
          )}
        </ol>
        {/* Một dòng số liệu thay cho ba thẻ lặp nhau */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-sm text-paragraph">
          <span className="font-semibold text-headline tabular-nums">
            {scopeLabel}: {scopePct}% · {scopeDone}/{scope.length} bài
          </span>
          <Progress value={scopePct} size="sm" className="min-w-24 flex-1" label="Tiến độ lộ trình" />
          <span className="text-muted">Còn khoảng {formatMinutes(remaining)}</span>
        </div>
      </section>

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
                  <Link href={`/modules/${m.slug}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-brand">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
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
