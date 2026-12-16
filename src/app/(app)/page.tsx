import Link from "next/link";
import { ArrowRight, BookOpenCheck, Brain, CalendarCheck, Check, Clock, Flame, Layers, NotebookPen, Play, Sparkles, Target, TrendingDown, TrendingUp, Zap } from "lucide-react";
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
  if (d.today.minutes >= (d.goal?.targetMinutes ?? 20)) return "Bạn đã hoàn thành mục tiêu hôm nay. Mọi thứ thêm vào bây giờ là phần thưởng 🌟";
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
  const week7 = lastNDays(7);
  const activeSet = new Set(d.chart.filter((c) => c.minutes > 0).map((c) => c.date));
  const diff = d.week.thisWeekMinutes - d.week.lastWeekMinutesToDate;
  const weekGoalDays = d.settings?.weeklyGoalDays ?? 5;
  const doneModules = d.roadmap.modules.filter((m) => m.done > 0 || m.inProgress).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-muted">
          {greeting()}, {user.name} 👋
        </p>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{encouragement(d)}</h1>
      </div>

      {d.roadmap.doneLessons === 0 && (
        <Link href="/import" className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-stroke/60 bg-secondary/40 px-4 py-3 text-sm text-paragraph hover:border-stroke">
          <Sparkles className="h-4 w-4 text-headline" /> Từng học trên các trang HTML cũ của Nova? <b className="text-headline">Nhập tiến độ cũ</b> để không phải học lại từ đầu. <ArrowRight className="ml-auto h-4 w-4" />
        </Link>
      )}

      {/* Resume + Today mission */}
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="relative overflow-hidden border-2 border-stroke lg:col-span-3">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent/50" aria-hidden />
          <div className="absolute -bottom-12 right-16 h-28 w-28 rounded-full bg-tertiary/60" aria-hidden />
          <div className="relative p-6">
            {next ? (
              <>
                <Badge tone="navy" className="mb-3">
                  <Play /> {next.status === "IN_PROGRESS" ? "Tiếp tục nơi bạn đã dừng" : next.status === "NEEDS_REVIEW" ? "Ôn lại bài này" : "Bài tiếp theo được đề xuất"}
                </Badge>
                <p className="text-sm text-muted">{next.moduleTitle}</p>
                <h2 className="mt-1 max-w-lg font-display text-2xl font-bold leading-tight">{next.title}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-paragraph">
                  <span className="flex items-center gap-1">
                    <Clock className="h-4 w-4" /> ~{next.estMinutes} phút
                  </span>
                  {next.status !== "NOT_STARTED" && (
                    <span>
                      Phần {Math.min(next.currentSection + 1, SECTION_COUNT)}/{SECTION_COUNT}: <b className="text-headline">{LESSON_SECTIONS[Math.min(next.currentSection, SECTION_COUNT - 1)].label}</b>
                    </span>
                  )}
                </div>
                {next.status !== "NOT_STARTED" && <Progress value={(next.maxSection / SECTION_COUNT) * 100} className="mt-4 max-w-md" label="Tiến độ bài" />}
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href="/resume" className={buttonVariants({ size: "lg" })}>
                    {next.status === "NOT_STARTED" ? "Bắt đầu học" : "Tiếp tục bài đang học"} <ArrowRight />
                  </Link>
                  <Link href="/quick-win" className={buttonVariants({ variant: "outline", size: "lg" })}>
                    <Zap /> Chỉ có 5 phút?
                  </Link>
                </div>
              </>
            ) : (
              <EmptyState icon="PartyPopper" title="Bạn đã đi hết lộ trình hiện có!" description="Tuyệt vời. Hãy ôn flashcards để giữ kiến thức, hoặc thêm bài học mới theo hướng dẫn trong docs." />
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div>
              <CardTitle>Hôm nay chỉ cần 1 bước nhỏ</CardTitle>
              <CardDescription>
                {missionsDone === 0 ? "Chọn bước dễ nhất và bắt đầu thôi." : missionsDone === 3 ? "Xong cả 3! Bạn làm rất tốt hôm nay." : `Đã xong ${missionsDone}/3 — giữ nhịp nhé.`}
              </CardDescription>
            </div>
            <ProgressRing value={goalPct} size={58} stroke={6}>
              <span className="text-xs font-bold text-headline">{goalPct}%</span>
            </ProgressRing>
          </CardHeader>
          <CardContent className="space-y-2">
            {missions.map((m) => (
              <Link key={m.label} href={m.href} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors", m.done ? "border-tertiary bg-secondary" : "border-line hover:border-stroke")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", m.done ? "border-stroke bg-accent text-accent-ink" : "border-line")}>
                  {m.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
                <span className={cn("flex-1 text-sm font-medium", m.done ? "text-muted line-through" : "text-headline")}>{m.label}</span>
                <span className="text-xs text-muted">{m.meta}</span>
              </Link>
            ))}
            <p className="pt-1 text-xs text-muted">
              Mục tiêu ngày: {d.today.minutes}/{goalMin} phút · đổi trong <Link href="/settings" className="underline">Cài đặt</Link>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Stat row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className={cn("p-5", d.streak.studiedToday && "bg-accent-soft")}>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Chuỗi ngày học</p>
            <Flame className={cn("h-5 w-5", d.streak.current ? "text-headline" : "text-muted")} />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">
            {d.streak.current} <span className="text-base font-medium text-muted">ngày</span>
          </p>
          <div className="mt-3 flex gap-1" aria-label="7 ngày gần nhất">
            {week7.map((k) => (
              <div key={k} className="flex flex-1 flex-col items-center gap-1">
                <span className={cn("h-2 w-full rounded-full", activeSet.has(k) ? "bg-accent ring-1 ring-stroke" : "bg-line")} />
                <span className={cn("text-[10px]", k === dayKey() ? "font-bold text-headline" : "text-muted")}>{weekdayLabel(k)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Kỷ lục: {d.streak.longest} ngày</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Tiến độ tổng</p>
            <Target className="h-5 w-5 text-headline" />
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
            <CalendarCheck className="h-5 w-5 text-headline" />
          </div>
          <p className="mt-1 font-display text-3xl font-bold text-headline">
            {d.week.thisWeekMinutes} <span className="text-base font-medium text-muted">phút</span>
          </p>
          <p className={cn("mt-2 flex items-center gap-1 text-xs font-semibold", diff >= 0 ? "text-success" : "text-muted")}>
            {diff >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {diff >= 0 ? `+${diff}` : diff} phút so với cùng kỳ tuần trước
          </p>
          <p className="mt-1 text-xs text-muted">
            {d.week.thisWeekDays}/{weekGoalDays} ngày học · còn {Math.max(0, weekGoalDays - d.week.thisWeekDays)} ngày tới mục tiêu tuần
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted">Kiểm tra gần nhất</p>
            <BookOpenCheck className="h-5 w-5 text-headline" />
          </div>
          {d.lastAttempt ? (
            <>
              <p className="mt-1 font-display text-3xl font-bold text-headline">{d.lastAttempt.score}%</p>
              <p className="mt-2 line-clamp-1 text-xs text-muted">{d.lastAttempt.lesson?.title ?? "Ôn lỗi sai"}</p>
              <p className="text-xs text-muted">{formatRelative(d.lastAttempt.createdAt)}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Chưa làm bài kiểm tra nào. Bài đầu tiên chỉ có 5 câu thôi!</p>
          )}
        </Card>
      </div>

      {/* 7-day plan */}
      <Card data-testid="week-plan">
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4" /> Kế hoạch 7 ngày · {ACTIVE_TRACKS.find((t) => t.id === d.roadmap.activeTrack)?.label}
            </CardTitle>
            <CardDescription>
              {d.plan.dailyMinutes} phút/ngày · {d.plan.daysPerWeek} ngày/tuần · bài dở dang và bài cần ôn được xếp trước, luôn chừa thời gian ôn flashcards.
              {d.plan.remainingLessons > 0 && <> Còn {d.plan.remainingLessons} bài (~{formatMinutes(d.plan.remainingMinutes)}), dự kiến xong sau khoảng <b className="text-headline">{d.plan.finish.weeks} tuần</b>.</>}
            </CardDescription>
          </div>
          <Link href="/method" className="shrink-0 text-sm font-semibold text-headline hover:underline">
            Phương pháp
          </Link>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-2 sm:grid-cols-7">
            {d.plan.days.map((day, i) => (
              <li key={day.date} className={cn("rounded-xl border p-2.5 text-xs", i === 0 ? "border-stroke bg-accent-soft/50" : "border-line", !day.study && "opacity-60")}>
                <p className="font-bold text-headline">
                  {i === 0 ? "Hôm nay" : weekdayLabel(day.date)} <span className="font-normal text-muted">{day.date.slice(8)}/{day.date.slice(5, 7)}</span>
                </p>
                {!day.study ? (
                  <p className="mt-1 text-muted">Nghỉ · ôn nhẹ nếu muốn</p>
                ) : (
                  <ul className="mt-1 space-y-1">
                    {day.lessons.map((l) => (
                      <li key={l.slug}>
                        <Link href={`/lessons/${l.slug}`} className="line-clamp-2 text-paragraph hover:text-headline hover:underline">
                          {l.kind === "continue" ? "▶ " : l.kind === "review" ? "↻ " : "＋ "}
                          {l.title}
                        </Link>
                      </li>
                    ))}
                    {day.reviewCards > 0 && <li className="text-muted">🃏 {day.reviewCards} thẻ ôn</li>}
                    {day.lessons.length === 0 && day.reviewCards === 0 && <li className="text-muted">Đã xong lộ trình 🎉</li>}
                    <li className="font-semibold text-headline">~{day.minutes} phút</li>
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Activity chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Số phút học · 14 ngày gần đây</CardTitle>
              <CardDescription>Hôm nay: {d.today.minutes} phút · {d.today.cards} thẻ đã ôn · {d.today.quizzes} lượt kiểm tra</CardDescription>
            </div>
            <Link href="/analytics" className="text-sm font-semibold text-headline hover:underline">
              Chi tiết
            </Link>
          </CardHeader>
          <CardContent>
            <MinutesBarChart data={d.chart} goal={goalMin} />
          </CardContent>
        </Card>

        {/* Review widget */}
        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle>Ôn tập hôm nay</CardTitle>
              <CardDescription>Ôn đúng lúc sắp quên giúp nhớ lâu.</CardDescription>
            </div>
            <Layers className="h-5 w-5 text-headline" />
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <div className="flex items-end gap-2">
              <p className="font-display text-4xl font-bold text-headline">{d.dueCards}</p>
              <p className="pb-1 text-sm text-muted">flashcards đến hạn</p>
            </div>
            <p className="mt-2 text-sm text-paragraph">
              {d.dueCards ? `Hôm nay ôn ${Math.min(5, d.dueCards)} flashcards thôi — khoảng 2 phút.` : "Không còn thẻ đến hạn. Trí nhớ của bạn đang được chăm sóc tốt!"}
            </p>
            <div className="mt-auto flex gap-2 pt-4">
              <Link href={d.dueCards ? "/review?limit=5" : "/review"} className={cn(buttonVariants({ variant: d.dueCards ? "primary" : "secondary" }), "flex-1")}>
                <Brain /> {d.dueCards ? "Ôn 5 thẻ" : "Xem kho thẻ"}
              </Link>
              {d.dueCards > 5 && (
                <Link href="/review" className={buttonVariants({ variant: "outline" })}>
                  Ôn hết
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Weak topics */}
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
                <Link key={w.slug} href={`/lessons/${w.slug}`} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-stroke">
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
              <Link href="/mistakes" className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-1 w-full")}>
                <NotebookPen /> Mở Sổ lỗi sai & làm mini test
              </Link>
            )}
          </CardContent>
        </Card>

        {/* Reflection */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Bạn đã học được gì hôm nay?</CardTitle>
              <CardDescription>Một câu thôi. Viết ra giúp nhớ lâu hơn.</CardDescription>
            </div>
            <Sparkles className="h-5 w-5 text-headline" />
          </CardHeader>
          <CardContent>
            <ReflectionForm existing={d.reflection ? { id: d.reflection.id, content: d.reflection.content } : null} />
          </CardContent>
        </Card>

        {/* Vault */}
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
              ].map((x) => (
                <Link key={x.label} href={x.href} className="rounded-xl bg-secondary p-3 transition-colors hover:bg-tertiary">
                  <Icon name={x.icon} className="h-4 w-4 text-headline" />
                  <p className="mt-1.5 font-display text-xl font-bold text-headline">{x.value}</p>
                  <p className="text-xs text-paragraph">{x.label}</p>
                </Link>
              ))}
            </div>
            <div className="mt-3 space-y-1.5">
              {d.recentNotes.slice(0, 3).map((n) => (
                <Link key={n.id} href={`/vault?tab=notes&note=${n.id}`} className="flex items-center gap-2 text-sm text-paragraph hover:text-headline">
                  <NotebookPen className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="truncate">{n.title}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted">{formatRelative(n.updatedAt)}</span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Module progress */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Module đang theo</CardTitle>
              <CardDescription>
                Hoàn thành {d.roadmap.counts.PASSED + d.roadmap.counts.MASTERED} bài · {d.roadmap.counts.MASTERED} bài đã vững · {d.roadmap.counts.NEEDS_REVIEW} bài cần ôn
              </CardDescription>
            </div>
            <Link href="/roadmap" className="text-sm font-semibold text-headline hover:underline">
              Lộ trình
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {doneModules.length === 0 && <p className="text-sm text-muted">Bắt đầu bài đầu tiên để thấy tiến độ từng module ở đây.</p>}
            {doneModules.map((m) => (
              <Link key={m.slug} href={`/modules/${m.slug}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-secondary/60">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-headline">
                  <Icon name={m.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-headline">{m.title}</p>
                    <span className="text-xs font-semibold text-headline">
                      {m.done}/{m.total}
                    </span>
                  </div>
                  <Progress value={m.percent} size="sm" className="mt-1.5" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Activity log */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Hoạt động gần đây</CardTitle>
              <CardDescription>
                Huy hiệu: {d.achievementsUnlocked}/{d.achievementsTotal} ·{" "}
                <Link href="/analytics#achievements" className="underline">
                  xem
                </Link>
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <ol className="relative space-y-3 border-l-2 border-secondary pl-4">
              {d.activity.map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-stroke bg-accent" />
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
  );
}
