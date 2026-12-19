import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, Award, CalendarDays, Check, Clock, Play, Sparkles, Star, Zap } from "lucide-react";
import { getUser } from "@/features/user";
import { getDashboardData } from "@/features/stats";
import { getRewardSummary } from "@/features/rewards";
import { stepLabel, stepProgress } from "@/lib/lesson-steps";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ReflectionForm } from "./reflection-form";
import { LearningCalendar, type CalendarItem } from "./learning-calendar";
import { TodayPanel } from "./today-panel";
import { HeroIllustration } from "./hero-illustration";
import { cn } from "@/lib/utils";
import { dayKey, formatRelative } from "@/lib/dates";
import { ACTIVE_TRACKS } from "@/lib/tracks";
import { CATEGORY_META, courseCategory } from "@/lib/course-category";
import { intervalOnDay, shiftDay } from "@/lib/planner";
import { dayRange, hhmm } from "@/lib/planner-today";

export const metadata = { title: "Tổng quan" };

/** Thứ tự xuất hiện của khối phụ (đi cùng class `rise`; hero không animate vì là phần tử LCP). */
const order = (i: number) => ({ "--i": i }) as CSSProperties;

const HERO_LABEL = { IN_PROGRESS: "Đang học", NEEDS_REVIEW: "Ôn lại", NOT_STARTED: "Bài tiếp theo" } as const;

export default async function DashboardPage() {
  const user = await getUser();
  const [d, r] = await Promise.all([getDashboardData(user.id), getRewardSummary(user.id)]);
  const next = d.roadmap.next;
  const goalMin = d.goal?.targetMinutes ?? 20;
  const questsDone = r.quests.filter((q) => q.done).length;
  const trackLabel = ACTIVE_TRACKS.find((t) => t.id === d.roadmap.activeTrack)?.label;

  // Tiến độ của bạn: khóa đã ghi danh; chưa có thì gợi ý khóa đầu của lộ trình đang chọn
  const enrolled = d.courses.length > 0;
  const courses = enrolled
    ? d.courses.slice(0, 4)
    : d.roadmap.modules
        .filter((m) => (next ? m.track === next.track : true) && m.done < m.total)
        .slice(0, 2)
        .map((m) => ({ slug: m.slug, title: m.title, icon: m.icon, done: m.done, total: m.total, percent: m.percent, mastered: 0 }));

  // Lịch tháng: việc đã xếp giờ theo ngày — cùng nguồn với Lịch & công việc (việc qua nửa đêm hiện ở cả hai ngày)
  const scheduled: Record<string, CalendarItem[]> = {};
  for (const day of dayRange(shiftDay(d.plannerToday, -42), shiftDay(d.plannerToday, 62))) {
    for (const t of d.planner) {
      if (!t.scheduledStart || !t.scheduledEnd || !intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, day)) continue;
      (scheduled[day] ??= []).push({ id: t.id, title: t.title, time: `${hhmm(t.scheduledStart)}–${hhmm(t.scheduledEnd)}`, study: t.kind === "STUDY", done: t.status === "DONE" });
    }
  }
  // Khối "Hôm nay": việc chạm hôm nay + việc cần chú ý (hạn chót gần / quá hạn / ưu tiên cao)
  const todayTasks = d.planner.filter((t) => (t.scheduledStart && t.scheduledEnd && intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, d.plannerToday)) || (t.status !== "DONE" && (t.dueAt || t.priority === "HIGH")));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold leading-tight text-headline sm:text-3xl">Chào {user.name}</h1>
        {d.roadmap.doneLessons === 0 && (
          <Link href="/import" className="flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
            <Sparkles className="h-4 w-4" aria-hidden /> Nhập tiến độ cũ
          </Link>
        )}
      </header>

      {/* ≥1280px: cột chính + cột phải. Màn hình nhỏ hơn xếp chồng: học tiếp → nhiệm vụ → phần còn lại. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,360px)]">
        <div className="min-w-0 space-y-6">
          {/* Hero: bài tiếp theo */}
          <section data-testid="dash-hero" className="grid items-center gap-6 overflow-hidden rounded-[var(--radius-xl)] bg-brand p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-8">
            <div className="min-w-0">
              {next ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1 text-xs font-bold text-brand-ink">
                    <Play className="h-3.5 w-3.5" aria-hidden /> {HERO_LABEL[next.status as keyof typeof HERO_LABEL] ?? "Bài tiếp theo"}
                  </span>
                  <p className="mt-3 text-sm font-medium text-brand-ink">{next.moduleTitle}</p>
                  <h2 className="mt-1 max-w-xl font-display text-2xl font-extrabold leading-tight text-headline sm:text-[28px]">{next.title}</h2>
                  <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-paragraph">
                    <span className="flex items-center gap-1">
                      <Clock className="h-4 w-4" aria-hidden /> ~{next.estMinutes} phút
                    </span>
                    {next.status !== "NOT_STARTED" && (
                      <span className="tabular-nums">
                        Đang ở bước {stepLabel(next.currentSection)} · đã xong {stepProgress(next.maxSection)}%
                      </span>
                    )}
                  </p>
                  {next.status !== "NOT_STARTED" && <Progress value={stepProgress(next.maxSection)} className="mt-4 max-w-md bg-surface/70" label="Tiến độ bài" />}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href="/resume" className={buttonVariants({ size: "lg" })}>
                      {next.status === "NOT_STARTED" ? "Bắt đầu học" : "Tiếp tục học"} <ArrowRight aria-hidden />
                    </Link>
                    {d.dueCards > 0 ? (
                      <Link href="/review?limit=5" className={buttonVariants({ variant: "outline", size: "lg" })}>
                        Ôn {Math.min(5, d.dueCards)} thẻ
                      </Link>
                    ) : (
                      <Link href="/quick-win" className={buttonVariants({ variant: "outline", size: "lg" })}>
                        <Zap aria-hidden /> 5 phút
                      </Link>
                    )}
                  </div>
                </>
              ) : (
                <EmptyState icon="PartyPopper" title="Bạn đã đi hết lộ trình" action={<Link href="/review" className={buttonVariants({})}>Ôn flashcards</Link>} className="border-0 bg-surface/70" />
              )}
            </div>
            <HeroIllustration className="hidden w-44 sm:block lg:w-52" />
          </section>

          <div className="rise" style={order(1)}>
            <TodayPanel today={d.plannerToday} tasks={todayTasks} studiedMinutes={d.today.minutes} goalMinutes={goalMin} />
          </div>

          {/* Tiến độ của bạn */}
          <section aria-labelledby="dash-courses" className="rise" style={order(2)}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="dash-courses" className="font-display text-lg font-bold text-headline">
                {enrolled ? "Tiến độ của bạn" : "Bắt đầu từ đây"}
              </h2>
              <Link href="/modules" className="group flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                Tất cả <ArrowRight className="h-4 w-4 transition-transform duration-[var(--dur-normal)] group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              {courses.map((m) => {
                const cat = CATEGORY_META[courseCategory(m.slug)];
                return (
                  <li key={m.slug}>
                    <Link href={`/modules/${m.slug}`} className={cn("lift press flex h-full flex-col rounded-[var(--radius-card)] border p-4", cat.card)}>
                      <div className="flex items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-headline shadow-[var(--shadow-card)]">
                          <Icon name={m.icon} className="h-5 w-5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-bold leading-snug text-headline">{m.title}</p>
                          <p className="mt-0.5 text-xs text-paragraph">{cat.label}</p>
                        </div>
                      </div>
                      <div className="mt-auto pt-4">
                        <div className="flex items-baseline justify-between gap-2 text-xs text-paragraph">
                          <span className="tabular-nums">
                            {m.done}/{m.total} bài
                          </span>
                          <b className="font-display text-base tabular-nums text-headline">{m.percent}%</b>
                        </div>
                        <Progress value={m.percent} size="sm" className="mt-1.5 bg-surface/80" barClassName={cn(cat.bar, "animate-bar-fill")} label={`Tiến độ ${m.title}`} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="rise grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0" style={order(3)}>
            {/* Tự giải thích (nhiệm vụ teach) */}
            <Card id="teach-back" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>Hôm nay học được gì?</CardTitle>
              </CardHeader>
              <CardContent>
                <ReflectionForm existing={d.reflection ? { id: d.reflection.id, content: d.reflection.content } : null} />
              </CardContent>
            </Card>

            {/* Hoạt động gần đây */}
            <Card>
              <CardHeader>
                <CardTitle>Gần đây</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="relative space-y-3 border-l-2 border-brand-soft pl-4">
                  {d.activity.slice(0, 4).map((a) => (
                    <li key={a.id} className="relative">
                      <span aria-hidden className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-surface bg-brand-ink" />
                      <p className="text-sm text-headline">{a.message}</p>
                      <p className="text-[11px] text-muted">{formatRelative(a.createdAt)}</p>
                    </li>
                  ))}
                  {d.activity.length === 0 && <li className="text-sm text-muted">Chưa có hoạt động.</li>}
                </ol>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ===== CỘT PHẢI ===== */}
        <aside className="flex min-w-0 flex-col gap-4" aria-label="Hôm nay">
          {/* Nhiệm vụ hôm nay (sổ cái phần thưởng) */}
          <Card className="rise" style={order(1)}>
            <CardHeader className="pb-2">
              <CardTitle>
                Nhiệm vụ hôm nay <span className="tabular-nums text-muted">{questsDone}/3</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {r.quests.map((q) => (
                  <li key={q.id}>
                    <Link
                      href={q.href}
                      className={cn("press flex items-center gap-3 rounded-xl border px-3 py-2.5", q.done ? "border-mint bg-mint-soft" : "border-line hover:border-brand-strong hover:bg-brand-soft")}
                    >
                      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-[var(--dur-normal)]", q.done ? "border-state-completed bg-state-completed text-white" : "border-line")}>
                        {q.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Đã xong" />}
                      </span>
                      <span className={cn("min-w-0 flex-1 text-sm font-medium", q.done ? "text-muted line-through" : "text-headline")}>{q.label}</span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", q.done ? "bg-surface text-muted" : "bg-reward-soft text-reward-text")}>+{q.xp} XP</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Lịch học + kế hoạch 7 ngày */}
          <Card data-testid="week-plan" className="rise" style={order(2)}>
            <CardHeader className="pb-2">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-[18px] w-[18px] text-brand-ink" aria-hidden /> Lịch học
                </CardTitle>
                <CardDescription>
                  {trackLabel} · {goalMin} phút/ngày
                </CardDescription>
              </div>
              <Link href="/planner" className="shrink-0 text-sm font-semibold text-brand-ink hover:underline">
                Mở lịch
              </Link>
            </CardHeader>
            <CardContent>
              <LearningCalendar
                today={dayKey()}
                days={d.days}
                scheduled={scheduled}
                goalMinutes={goalMin}
                shielded={Object.fromEntries([...d.shields.used.map((x) => [x, "used"] as const), ...d.shields.pending.map((x) => [x, "pending"] as const)])}
              />
            </CardContent>
          </Card>

          {/* Cấp độ · XP · Nova Stars · huy hiệu (từ sổ cái thật) */}
          <Card className="rise p-5" style={order(3)}>
            <Link href="/rewards" className="group block rounded-xl">
              <div className="flex items-center justify-between">
                <p className="font-display text-base font-bold text-headline">Cấp {r.level.level}</p>
                <span className="text-xs font-semibold tabular-nums text-muted">
                  {r.level.intoLevel}/{r.level.levelSpan} XP
                </span>
              </div>
              <Progress value={r.level.percent} className="mt-2" barClassName="animate-bar-fill" label={`Tiến độ lên cấp ${r.level.level + 1}`} />
            </Link>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <Link href="/rewards" className="lift rounded-xl bg-brand-soft p-2.5">
                <Zap className="mx-auto h-4 w-4 text-brand-ink" aria-hidden />
                <p className="mt-1 font-display text-lg font-bold tabular-nums text-headline">{r.xp}</p>
                <p className="text-[11px] text-paragraph">XP</p>
              </Link>
              <Link href="/rewards" className="lift rounded-xl bg-reward-soft p-2.5">
                <Star className="mx-auto h-4 w-4 fill-reward text-reward-text" aria-hidden />
                <p className="mt-1 font-display text-lg font-bold tabular-nums text-headline">{r.stars}</p>
                <p className="text-[11px] text-reward-text">Nova Stars</p>
              </Link>
              <Link href="/analytics#achievements" className="lift rounded-xl bg-mint-soft p-2.5">
                <Award className="mx-auto h-4 w-4 text-mint-ink" aria-hidden />
                <p className="mt-1 font-display text-lg font-bold tabular-nums text-headline">
                  {d.achievementsUnlocked}/{d.achievementsTotal}
                </p>
                <p className="text-[11px] text-mint-ink">Huy hiệu</p>
              </Link>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
