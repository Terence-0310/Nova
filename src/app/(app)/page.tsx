import Link from "next/link";
import { ArrowRight, Award, BookOpenCheck, Brain, CalendarCheck, Check, Clock, Flame, Hourglass, Layers, NotebookPen, Play, Plus, RotateCcw, Sparkles, Target, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { getUser } from "@/features/user";
import { getDashboardData } from "@/features/stats";
import { SECTION_COUNT, LESSON_SECTIONS } from "@/features/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress, ProgressRing } from "@/components/ui/progress";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { MinutesBarChart } from "@/components/charts";
import { ReflectionForm } from "./reflection-form";
import { STATUS_META } from "@/lib/progress-logic";
import { cn } from "@/lib/utils";
import { formatRelative, greeting, lastNDays, weekdayLabel, dayKey, formatMinutes } from "@/lib/dates";
import { ACTIVE_TRACKS } from "@/lib/tracks";

export const metadata = { title: "Tổng quan" };

function encouragement(d: Awaited<ReturnType<typeof getDashboardData>>) {
  if (d.today.minutes >= (d.goal?.targetMinutes ?? 20)) return "Bạn đã hoàn thành mục tiêu hôm nay. Mọi thứ thêm vào bây giờ là phần thưởng.";
  if (d.today.minutes > 0) return "Bạn đang tiến bộ hơn hôm qua. Tiếp tục một bước nhỏ nữa nhé.";
  if (d.streak.atRisk) return `Chuỗi ${d.streak.current} ngày đang chờ bạn. Hoàn thành 1 bước nhỏ để giữ nhịp học.`;
  return "Chỉ cần học 10 phút hôm nay là đã tốt rồi.";
}

export default async function DashboardPage() {
  const user = await getUser();
  const d = await getDashboardData(user.id);
  const next = d.roadmap.next;
  const goalMin = d.goal?.targetMinutes ?? 20;
  const goalPct = Math.min(100, Math.round((d.today.minutes / goalMin) * 100));
  const cardsTarget = Math.min(5, d.dueCards + d.today.cards);
  const missions = [
    { done: d.today.minutes >= Math.min(10, goalMin), label: `Học ít nhất ${Math.min(10, goalMin)} phút`, meta: `${d.today.minutes}/${Math.min(10, goalMin)} phút`, href: "/resume" },
    { done: d.today.sections > 0, label: "Hoàn thành 1 phần của bài học", meta: d.today.sections ? `${d.today.sections} phần` : "chưa có", href: "/resume" },
    {
      done: d.dueCards === 0 || d.today.cards >= 5,
      label: d.dueCards === 0 && d.today.cards === 0 ? "Không có thẻ nào đến hạn" : "Ôn 5 flashcards",
      meta: cardsTarget ? `${Math.min(d.today.cards, 5)}/${Math.max(cardsTarget, 1)} thẻ` : "nhẹ nhàng",
      href: "/review?limit=5",
    },
  ];
  const missionsDone = missions.filter((m) => m.done).length;
  const activeSet = new Set(d.chart.filter((c) => c.minutes > 0).map((c) => c.date));
  const diff = d.week.thisWeekMinutes - d.week.lastWeekMinutesToDate;
  const weekGoalDays = d.settings?.weeklyGoalDays ?? 5;
  const doneModules = d.roadmap.modules.filter((m) => m.done > 0 || m.inProgress).slice(0, 4);
  const shownModules = doneModules.length ? doneModules : d.roadmap.modules.filter((m) => m.track === next?.track || !next).slice(0, 2);
  const days14 = lastNDays(14);
  const upcoming = d.plan.days.filter((x) => x.study).flatMap((x) => x.lessons.map((l) => ({ ...l, date: x.date }))).filter((l, i, a) => a.findIndex((y) => y.slug === l.slug) === i).slice(0, 3);
  const PASTEL = ["bg-lavender-soft text-lavender-ink", "bg-peach-soft text-peach-ink", "bg-pink-soft text-pink-ink", "bg-mint-soft text-mint-ink"];

  return (
    <div className="space-y-6">
      {/* Lời chào */}
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-muted">
          {greeting()}, {user.name}
        </p>
        <h1 className="font-display text-2xl font-extrabold leading-tight text-headline sm:text-3xl">{encouragement(d)}</h1>
      </div>

      {d.roadmap.doneLessons === 0 && (
        <Link href="/import" className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-stroke bg-surface-2 px-4 py-3 text-sm text-paragraph hover:border-lavender-ink">
          <Sparkles className="h-4 w-4 text-lavender-ink" aria-hidden /> Từng học trên các trang HTML cũ của Nova? <b className="text-headline">Nhập tiến độ cũ</b> để không phải học lại từ đầu. <ArrowRight className="ml-auto h-4 w-4" aria-hidden />
        </Link>
      )}

      {/* Bố cục 65 : 35 (≥1280px); xếp chồng ở màn hình nhỏ hơn, cột phải lên sau phần chính */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(300px,1fr)]">
        {/* ===== CỘT CHÍNH ===== */}
        <div className="min-w-0 space-y-6">
          {/* Hero: bài tiếp theo */}
          <section className="relative overflow-hidden rounded-[var(--radius-xl)] bg-lavender p-6 sm:p-8">
            <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-surface/30" />
            <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-pink/60" />
            <div className="relative">
              {next ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1 text-xs font-bold text-lavender-ink">
                    <Play className="h-3.5 w-3.5" aria-hidden /> {next.status === "IN_PROGRESS" ? "Tiếp tục nơi bạn đã dừng" : next.status === "NEEDS_REVIEW" ? "Ôn lại bài này" : "Bài tiếp theo được đề xuất"}
                  </span>
                  <p className="mt-3 text-sm font-medium text-lavender-ink">{next.moduleTitle}</p>
                  <h2 className="mt-1 max-w-xl font-display text-2xl font-extrabold leading-tight text-headline sm:text-[28px]">{next.title}</h2>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-paragraph">
                    <span className="flex items-center gap-1">
                      <Clock className="h-4 w-4" aria-hidden /> ~{next.estMinutes} phút
                    </span>
                    {next.status !== "NOT_STARTED" && (
                      <span>
                        Phần {Math.min(next.currentSection + 1, SECTION_COUNT)}/{SECTION_COUNT}: <b className="text-headline">{LESSON_SECTIONS[Math.min(next.currentSection, SECTION_COUNT - 1)].label}</b>
                      </span>
                    )}
                  </div>
                  {next.status !== "NOT_STARTED" && <Progress value={(next.maxSection / SECTION_COUNT) * 100} className="mt-4 max-w-md bg-surface/70" label="Tiến độ bài" />}
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href="/resume" className={buttonVariants({ size: "lg" })}>
                      {next.status === "NOT_STARTED" ? "Bắt đầu học" : "Tiếp tục bài đang học"} <ArrowRight aria-hidden />
                    </Link>
                    <Link href="/quick-win" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "border-transparent bg-surface/80 text-headline hover:bg-surface")}>
                      <Zap aria-hidden /> Chỉ có 5 phút?
                    </Link>
                  </div>
                </>
              ) : (
                <EmptyState icon="PartyPopper" title="Bạn đã đi hết lộ trình hiện có!" description="Hãy ôn flashcards để giữ kiến thức, hoặc xem lại các module đã học." className="border-0 bg-surface/70" />
              )}
            </div>
          </section>

          {/* Chỉ số chính */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 [&>*]:min-w-0">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted">Tiến độ tổng</p>
                <Target className="h-5 w-5 text-lavender-ink" aria-hidden />
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-headline">{d.roadmap.overallPercent}%</p>
              <Progress value={d.roadmap.overallPercent} className="mt-3" label="Tiến độ tổng" />
              <p className="mt-2 text-xs text-muted">
                {d.roadmap.doneLessons}/{d.roadmap.totalLessons} bài · còn {d.roadmap.totalLessons - d.roadmap.doneLessons} bài
              </p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted">Tuần này</p>
                <CalendarCheck className="h-5 w-5 text-lavender-ink" aria-hidden />
              </div>
              <p className="mt-1 font-display text-3xl font-bold text-headline">
                {d.week.thisWeekMinutes} <span className="text-base font-medium text-muted">phút</span>
              </p>
              <p className={cn("mt-2 flex items-center gap-1 text-xs font-semibold", diff >= 0 ? "text-success" : "text-muted")}>
                {diff >= 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : <TrendingDown className="h-3.5 w-3.5" aria-hidden />}
                {diff >= 0 ? `+${diff}` : diff} phút so với cùng kỳ tuần trước
              </p>
              <p className="mt-1 text-xs text-muted">
                {d.week.thisWeekDays}/{weekGoalDays} ngày học trong tuần
              </p>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted">Kiểm tra gần nhất</p>
                <BookOpenCheck className="h-5 w-5 text-lavender-ink" aria-hidden />
              </div>
              {d.lastAttempt ? (
                <>
                  <p className="mt-1 font-display text-3xl font-bold text-headline">{d.lastAttempt.score}%</p>
                  <p className="mt-2 line-clamp-1 text-xs text-muted">{d.lastAttempt.lesson?.title ?? "Ôn lỗi sai"}</p>
                  <p className="text-xs text-muted">{formatRelative(d.lastAttempt.createdAt)}</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted">Chưa làm bài kiểm tra nào. Bài đầu tiên chỉ có 5 câu.</p>
              )}
            </Card>
          </div>

          {/* Khóa học đang theo */}
          <section aria-labelledby="dash-courses">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 id="dash-courses" className="font-display text-lg font-bold text-headline">
                  {doneModules.length ? "Khóa học đang theo" : "Bắt đầu từ đây"}
                </h2>
                <p className="text-sm text-muted">
                  Hoàn thành {d.roadmap.counts.PASSED + d.roadmap.counts.MASTERED} bài · {d.roadmap.counts.MASTERED} bài đã vững · {d.roadmap.counts.NEEDS_REVIEW} bài cần ôn
                </p>
              </div>
              <Link href="/roadmap" className="shrink-0 text-sm font-semibold text-lavender-ink hover:underline">
                Hành trình
              </Link>
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
              {shownModules.map((m, i) => (
                <li key={m.slug}>
                  <Link href={`/modules/${m.slug}`} className="flex h-full items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)] transition-[border-color,transform] hover:-translate-y-0.5 hover:border-lavender">
                    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", PASTEL[i % PASTEL.length])}>
                      <Icon name={m.icon} className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-headline">{m.title}</p>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
                          {m.done}/{m.total}
                        </span>
                      </div>
                      <Progress value={m.percent} size="sm" className="mt-2" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* Kế hoạch 7 ngày */}
          <Card data-testid="week-plan">
            <CardHeader>
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2">
                  <CalendarCheck className="h-[18px] w-[18px] text-lavender-ink" aria-hidden /> Kế hoạch 7 ngày · {ACTIVE_TRACKS.find((t) => t.id === d.roadmap.activeTrack)?.label}
                </CardTitle>
                <CardDescription>
                  {d.plan.dailyMinutes} phút/ngày · {d.plan.daysPerWeek} ngày/tuần · bài dở dang và bài cần ôn được xếp trước, luôn chừa thời gian ôn flashcards.
                  {d.plan.remainingLessons > 0 && <> Còn {d.plan.remainingLessons} bài (~{formatMinutes(d.plan.remainingMinutes)}), dự kiến xong sau khoảng <b className="text-headline">{d.plan.finish.weeks} tuần</b>.</>}
                </CardDescription>
              </div>
              <Link href="/method" className="shrink-0 text-sm font-semibold text-lavender-ink hover:underline">
                Phương pháp
              </Link>
            </CardHeader>
            <CardContent>
              <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 2xl:grid-cols-7">
                {d.plan.days.map((day, i) => (
                  <li key={day.date} className={cn("min-w-0 rounded-xl border p-2.5 text-xs", i === 0 ? "border-lavender bg-lavender-soft" : "border-line", !day.study && "border-dashed")}>
                    <p className="font-bold text-headline">
                      {i === 0 ? "Hôm nay" : weekdayLabel(day.date)} <span className="font-normal text-muted">{day.date.slice(8)}/{day.date.slice(5, 7)}</span>
                    </p>
                    {!day.study ? (
                      <p className="mt-1 text-muted">Nghỉ · ôn nhẹ nếu muốn</p>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {day.lessons.map((l) => {
                          const KindIcon = l.kind === "continue" ? Play : l.kind === "review" ? RotateCcw : Plus;
                          return (
                            <li key={l.slug}>
                              <Link href={`/lessons/${l.slug}`} className="flex gap-1 text-paragraph hover:text-headline hover:underline">
                                <KindIcon className="mt-0.5 h-3 w-3 shrink-0" aria-label={l.kind === "continue" ? "Tiếp tục" : l.kind === "review" ? "Ôn lại" : "Bài mới"} />
                                <span className="line-clamp-2 min-w-0">{l.title}</span>
                              </Link>
                            </li>
                          );
                        })}
                        {day.reviewCards > 0 && (
                          <li className="flex items-center gap-1 text-muted">
                            <Layers className="h-3 w-3 shrink-0" aria-hidden /> {day.reviewCards} thẻ ôn
                          </li>
                        )}
                        {day.lessons.length === 0 && day.reviewCards === 0 && <li className="text-muted">Đã xong lộ trình</li>}
                        <li className="font-semibold text-headline">~{day.minutes} phút</li>
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* Biểu đồ */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Số phút học · 14 ngày gần đây</CardTitle>
                <CardDescription>
                  Hôm nay: {d.today.minutes} phút · {d.today.cards} thẻ đã ôn · {d.today.quizzes} lượt kiểm tra
                </CardDescription>
              </div>
              <Link href="/analytics" className="text-sm font-semibold text-lavender-ink hover:underline">
                Chi tiết
              </Link>
            </CardHeader>
            <CardContent>
              <MinutesBarChart data={d.chart} goal={goalMin} />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            {/* Chủ đề còn yếu */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Chủ đề còn yếu</CardTitle>
                  <CardDescription>Từ lỗi sai & bài cần ôn — không phải điểm yếu vĩnh viễn.</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {d.weakTopics.length === 0 ? (
                  <EmptyState icon="ShieldCheck" title="Chưa có điểm yếu nào" description="Làm vài bài kiểm tra để Nova gợi ý chỗ cần ôn." className="py-6" />
                ) : (
                  d.weakTopics.map((w) => (
                    <Link key={w.slug} href={`/lessons/${w.slug}`} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-lavender">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-headline">{w.title}</p>
                        <p className="text-xs text-muted">
                          {w.mistakes ? `${w.mistakes} câu sai chưa khắc phục` : ""}
                          {w.status ? `${w.mistakes ? " · " : ""}điểm gần nhất ${w.score}%` : ""}
                        </p>
                      </div>
                      {w.status && <Badge tone="warn">{STATUS_META.NEEDS_REVIEW.label}</Badge>}
                    </Link>
                  ))
                )}
                {d.weakTopics.length > 0 && (
                  <Link href="/mistakes" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-1 h-auto min-h-9 w-full whitespace-normal py-2 text-center")}>
                    <NotebookPen aria-hidden /> Mở Sổ lỗi sai & làm mini test
                  </Link>
                )}
              </CardContent>
            </Card>

            {/* Nhật ký học */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Bạn đã học được gì hôm nay?</CardTitle>
                  <CardDescription>Một câu thôi. Viết ra giúp nhớ lâu hơn.</CardDescription>
                </div>
                <Sparkles className="h-5 w-5 text-lavender-ink" aria-hidden />
              </CardHeader>
              <CardContent>
                <ReflectionForm existing={d.reflection ? { id: d.reflection.id, content: d.reflection.content } : null} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            {/* Kho kiến thức */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Kho kiến thức của bạn</CardTitle>
                  <CardDescription>Mọi thứ bạn học đều được giữ lại ở đây.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Ghi chú", value: d.vault.notes, icon: "NotebookText", href: "/vault?tab=notes" },
                    { label: "Tài nguyên", value: d.vault.resources, icon: "Link2", href: "/vault?tab=resources" },
                    { label: "Flashcards", value: d.vault.cards, icon: "Layers", href: "/vault?tab=flashcards" },
                    { label: "Đã đánh dấu", value: d.vault.bookmarks, icon: "Bookmark", href: "/vault?tab=bookmarks" },
                  ].map((x, i) => (
                    <Link key={x.label} href={x.href} className={cn("rounded-xl p-3 transition-opacity hover:opacity-85", PASTEL[i % PASTEL.length])}>
                      <Icon name={x.icon} className="h-4 w-4" aria-hidden />
                      <p className="mt-1.5 font-display text-xl font-bold text-headline">{x.value}</p>
                      <p className="text-xs">{x.label}</p>
                    </Link>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5">
                  {d.recentNotes.slice(0, 3).map((n) => (
                    <Link key={n.id} href={`/vault?tab=notes&note=${n.id}`} className="flex items-center gap-2 text-sm text-paragraph hover:text-headline">
                      <NotebookPen className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                      <span className="truncate">{n.title}</span>
                      <span className="ml-auto shrink-0 text-[11px] text-muted">{formatRelative(n.updatedAt)}</span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Hoạt động gần đây */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Hoạt động gần đây</CardTitle>
                  <CardDescription>Nhật ký học thật của tài khoản này.</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <ol className="relative space-y-3 border-l-2 border-lavender-soft pl-4">
                  {d.activity.map((a) => (
                    <li key={a.id} className="relative">
                      <span aria-hidden className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-surface bg-lavender-ink" />
                      <p className="text-sm text-headline">{a.message}</p>
                      <p className="text-[11px] text-muted">{formatRelative(a.createdAt)}</p>
                    </li>
                  ))}
                  {d.activity.length === 0 && <li className="text-sm text-muted">Hành trình của bạn bắt đầu từ bước đầu tiên.</li>}
                </ol>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ===== CỘT PHẢI ===== */}
        <aside className="min-w-0 space-y-4" aria-label="Hôm nay">
          {/* Nhiệm vụ hôm nay (tính từ hoạt động thật, không phải hệ thống quest/XP) */}
          <Card>
            <CardHeader className="pb-2">
              <div className="min-w-0">
                <CardTitle>Hôm nay chỉ cần 1 bước nhỏ</CardTitle>
                <CardDescription>
                  {missionsDone === 0 ? "Chọn bước dễ nhất và bắt đầu thôi." : missionsDone === 3 ? "Xong cả 3! Bạn làm rất tốt hôm nay." : `Đã xong ${missionsDone}/3 — giữ nhịp nhé.`}
                </CardDescription>
              </div>
              <ProgressRing value={goalPct} size={56} stroke={6}>
                <span className="text-xs font-bold text-headline">{goalPct}%</span>
              </ProgressRing>
            </CardHeader>
            <CardContent className="space-y-2">
              {missions.map((m) => (
                <Link key={m.label} href={m.href} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors", m.done ? "border-mint bg-mint-soft" : "border-line hover:border-lavender")}>
                  <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", m.done ? "border-state-completed bg-state-completed text-white" : "border-line")}>
                    {m.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Đã xong" />}
                  </span>
                  <span className={cn("min-w-0 flex-1 text-sm font-medium", m.done ? "text-muted line-through" : "text-headline")}>{m.label}</span>
                  <span className="shrink-0 text-xs text-muted">{m.meta}</span>
                </Link>
              ))}
              <p className="pt-1 text-xs text-muted">
                Mục tiêu ngày: {d.today.minutes}/{goalMin} phút · đổi trong{" "}
                <Link href="/settings" className="underline">
                  Cài đặt
                </Link>
              </p>
            </CardContent>
          </Card>

          {/* Chuỗi ngày + lịch 14 ngày */}
          <Card className={cn("p-5", d.streak.studiedToday && "border-accent bg-accent-soft")}>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted">Chuỗi ngày học</p>
              <Flame className={cn("h-5 w-5", d.streak.current ? "text-peach-ink" : "text-muted")} aria-hidden />
            </div>
            <p className="mt-1 font-display text-3xl font-bold text-headline">
              {d.streak.current} <span className="text-base font-medium text-muted">ngày</span>
            </p>
            <p className="text-xs text-muted">
              Kỷ lục: {d.streak.longest} ngày{d.streak.atRisk ? " · học 1 bước hôm nay để giữ chuỗi" : ""}
            </p>
            <div className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Lịch học 14 ngày gần nhất">
              {days14.map((k) => {
                const on = activeSet.has(k);
                const today = k === dayKey();
                return (
                  <div key={k} className="flex flex-col items-center gap-1" title={`${k}${on ? " · có học" : ""}`}>
                    <span className="text-[10px] text-muted">{weekdayLabel(k)}</span>
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                        on ? "bg-mint text-mint-ink" : "bg-surface-2 text-muted",
                        today && "ring-2 ring-lavender-ink ring-offset-1 ring-offset-surface",
                      )}
                    >
                      {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Có học" /> : Number(k.slice(8))}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Ôn tập */}
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="font-display font-semibold text-headline">Ôn tập hôm nay</p>
              <Layers className="h-5 w-5 text-lavender-ink" aria-hidden />
            </div>
            <div className="mt-2 flex items-end gap-2">
              <p className="font-display text-4xl font-bold text-headline">{d.dueCards}</p>
              <p className="pb-1 text-sm text-muted">flashcards đến hạn</p>
            </div>
            <p className="mt-1 text-sm text-paragraph">{d.dueCards ? `Ôn ${Math.min(5, d.dueCards)} thẻ thôi — khoảng 2 phút.` : "Không còn thẻ đến hạn."}</p>
            <div className="mt-4 flex gap-2">
              <Link href={d.dueCards ? "/review?limit=5" : "/review"} className={cn(buttonVariants({ variant: d.dueCards ? "primary" : "secondary" }), "flex-1")}>
                <Brain aria-hidden /> {d.dueCards ? "Ôn 5 thẻ" : "Xem kho thẻ"}
              </Link>
              {d.dueCards > 5 && (
                <Link href="/review" className={buttonVariants({ variant: "outline" })}>
                  Ôn hết
                </Link>
              )}
            </div>
          </Card>

          {/* Bài sắp tới (từ kế hoạch 7 ngày) */}
          <Card className="p-5">
            <p className="font-display font-semibold text-headline">Bài sắp tới</p>
            {upcoming.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Không có bài nào trong kế hoạch 7 ngày.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {upcoming.map((l) => (
                  <li key={l.slug}>
                    <Link href={`/lessons/${l.slug}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-surface-2">
                      <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-lavender-soft text-lavender-ink">
                        <span className="text-[10px] leading-none">{weekdayLabel(l.date)}</span>
                        <span className="text-sm font-bold leading-tight">{l.date.slice(8)}</span>
                      </span>
                      <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium text-headline">{l.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Thành tích + phòng tập trung */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-1 2xl:grid-cols-2">
            <Link href="/analytics#achievements" className="rounded-[var(--radius-card)] border border-line bg-pink-soft p-4 transition-colors hover:border-pink">
              <Award className="h-5 w-5 text-pink-ink" aria-hidden />
              <p className="mt-2 font-display text-xl font-bold text-headline">
                {d.achievementsUnlocked}/{d.achievementsTotal}
              </p>
              <p className="text-xs text-pink-ink">Huy hiệu đã mở</p>
            </Link>
            <Link href="/focus" className="rounded-[var(--radius-card)] border border-line bg-mint-soft p-4 transition-colors hover:border-mint">
              <Hourglass className="h-5 w-5 text-mint-ink" aria-hidden />
              <p className="mt-2 font-display font-bold text-headline">Phòng tập trung</p>
              <p className="text-xs text-mint-ink">Pomodoro + bài hiện tại</p>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
