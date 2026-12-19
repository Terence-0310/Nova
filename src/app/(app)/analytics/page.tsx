import Link from "next/link";
import { Award, Lock } from "lucide-react";
import { getUser } from "@/features/user";
import { getAnalytics } from "@/features/stats";
import { getPlanReport } from "@/features/planner";
import { plannerDay, plannerStats, shiftDay } from "@/lib/planner";
import { planVsActual } from "@/lib/planner-today";
import { PlanVsActualChart, PlanVsActualSummary } from "@/components/planner/plan-vs-actual";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ActivityHeatmap } from "@/components/heatmap";
import { MinutesBarChart, ScoreLineChart } from "@/components/charts-lazy";
import { formatDate, formatMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tiến độ & thành tích" };

const TYPE_LABEL: Record<string, string> = { LESSON: "Đọc bài", QUIZ: "Kiểm tra", FLASHCARD: "Flashcards", FOCUS: "Pomodoro" };

export default async function AnalyticsPage() {
  const user = await getUser();
  const today = plannerDay();
  const [a, report] = await Promise.all([getAnalytics(user.id), getPlanReport(user.id, shiftDay(today, -6), today)]);
  // Kế hoạch ↔ thực tế 7 ngày qua: cùng nguồn và cùng hàm tính với tab Thống kê của Lịch & công việc
  const plan = planVsActual(report.tasks, report.studied, report.days);
  const planStats = plannerStats(report.tasks, new Date(), report.days[0], today);
  const s = user.settings;
  const weekDiff = a.week.thisWeekMinutes - a.week.lastWeekMinutesToDate;
  const unlocked = a.achievements.filter((x) => x.unlockedAt).length;
  const timeTotal = a.timeByType.reduce((x, y) => x + y.minutes, 0) || 1;

  const tiles = [
    { label: "Chuỗi hiện tại", value: `${a.streak.current} ngày`, sub: `Kỷ lục ${a.streak.longest} ngày` },
    { label: "Tuần này", value: `${a.week.thisWeekDays}/7 ngày`, sub: `Mục tiêu ${s.weeklyGoalDays} ngày/tuần` },
    { label: "Tổng thời gian học", value: formatMinutes(a.totalMinutes), sub: `${a.activeDaysCount} ngày có học` },
    { label: "Điểm TB kiểm tra", value: a.avgScore != null ? `${a.avgScore}%` : "—", sub: `${a.quizScores.length} lượt làm` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Thành tích" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-5">
            <p className="text-sm text-muted">{t.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-headline">{t.value}</p>
            <p className="text-xs text-muted">{t.sub}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Lịch hoạt động · 12 tuần</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <ActivityHeatmap weeks={a.heatmap} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>So với tuần trước</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm"><span className="text-paragraph">Tuần này</span><b className="text-headline">{a.week.thisWeekMinutes} phút</b></div>
              <Progress value={(a.week.thisWeekMinutes / Math.max(1, a.week.thisWeekMinutes, a.week.lastWeekMinutesToDate)) * 100} className="mt-1.5" />
            </div>
            <div>
              <div className="flex justify-between text-sm"><span className="text-paragraph">Tuần trước (cùng kỳ)</span><b className="text-headline">{a.week.lastWeekMinutesToDate} phút</b></div>
              <Progress value={(a.week.lastWeekMinutesToDate / Math.max(1, a.week.thisWeekMinutes, a.week.lastWeekMinutesToDate)) * 100} className="mt-1.5" barClassName="bg-tertiary" />
            </div>
            <p className={cn("rounded-xl p-3 text-sm font-medium", weekDiff >= 0 ? "bg-secondary text-headline" : "bg-reward-soft text-headline")}>
              {weekDiff >= 0 ? `Bạn đang tiến bộ hơn tuần trước +${weekDiff} phút 🎉` : `Kém ${-weekDiff} phút so với tuần trước — một phiên 15 phút là bắt kịp.`}
            </p>
            <p className="text-xs text-muted">Tuần này: {a.week.thisWeekLessons} bài hoàn thành · {a.week.thisWeekCards} lượt ôn thẻ · mục tiêu {s.weeklyGoalLessons} bài/tuần (còn {Math.max(0, s.weeklyGoalLessons - a.week.thisWeekLessons)})</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>Số phút học · 30 ngày</CardTitle><CardDescription>Mục tiêu {s.dailyGoalMinutes} phút/ngày</CardDescription></div></CardHeader>
          <CardContent><MinutesBarChart data={a.thirty.map((d, i) => ({ ...d, isToday: i === a.thirty.length - 1 }))} goal={s.dailyGoalMinutes} height={220} /></CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Điểm kiểm tra theo lượt</CardTitle><CardDescription>Qua bài: {s.passScore}%</CardDescription></div></CardHeader>
          <CardContent>
            {a.quizScores.length ? <ScoreLineChart data={a.quizScores} passScore={s.passScore} /> : <EmptyState icon="ClipboardCheck" title="Chưa có lượt kiểm tra" className="py-8" />}
          </CardContent>
        </Card>
      </div>

      {/* Kế hoạch (Lịch & công việc) đứng sau số liệu học thật: người chưa dùng lịch không thấy một khối toàn số 0 ngay đầu trang */}
      <Card data-testid="analytics-plan">
        <CardHeader>
          <div>
            <CardTitle>Kế hoạch và thực tế · 7 ngày qua</CardTitle>
            <CardDescription>Dự kiến lấy từ Lịch & công việc; thực tế là phút học thật. <Link href="/planner?view=stats" className="font-semibold text-brand-ink hover:underline">Xem chi tiết</Link></CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <PlanVsActualSummary data={plan} overdue={planStats.overdue} onTimeRate={planStats.onTimeRate} />
          <PlanVsActualChart data={plan} goalMinutes={s.dailyGoalMinutes} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><div><CardTitle>Tiến độ từng module</CardTitle><CardDescription>{a.roadmap.doneLessons}/{a.roadmap.totalLessons} bài hoàn thành ({a.roadmap.overallPercent}%)</CardDescription></div></CardHeader>
          <CardContent className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {a.roadmap.modules.map((m) => (
              <Link key={m.slug} href={`/modules/${m.slug}`} className="flex items-center gap-3 rounded-lg p-1 hover:bg-secondary/50">
                <Icon name={m.icon} className="h-4 w-4 shrink-0 text-headline" />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between text-sm"><span className="truncate text-paragraph">{m.title}</span><b className="ml-2 text-headline">{m.done}/{m.total}</b></div>
                  <Progress value={m.percent} size="sm" className="mt-1" />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><div><CardTitle>Trí nhớ flashcards</CardTitle><CardDescription>{a.cards.total} thẻ trong lịch ôn · {a.cards.due} đến hạn</CardDescription></div></CardHeader>
            <CardContent>
              <div className="flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden>
                <div className="rounded-l-full bg-headline" style={{ flex: a.cards.mature || 0.0001 }} />
                <div className="bg-tertiary" style={{ flex: a.cards.learning || 0.0001 }} />
                <div className="rounded-r-full bg-line" style={{ flex: a.cards.fresh || 0.0001 }} />
              </div>
              <ul className="mt-3 space-y-1 text-sm">
                <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-headline" /> Đã nhớ chắc <b className="ml-auto text-headline">{a.cards.mature}</b></li>
                <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-tertiary" /> Đang ghi nhớ <b className="ml-auto text-headline">{a.cards.learning}</b></li>
                <li className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-line" /> Thẻ mới <b className="ml-auto text-headline">{a.cards.fresh}</b></li>
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><div><CardTitle>Thời gian theo hoạt động</CardTitle></div></CardHeader>
            <CardContent className="space-y-2.5">
              {a.timeByType.length === 0 && <p className="text-sm text-muted">Chưa có phiên học nào.</p>}
              {a.timeByType.sort((x, y) => y.minutes - x.minutes).map((t) => (
                <div key={t.type}>
                  <div className="flex justify-between text-sm"><span className="text-paragraph">{TYPE_LABEL[t.type] ?? t.type}</span><b className="text-headline">{t.minutes} phút</b></div>
                  <Progress value={(t.minutes / timeTotal) * 100} size="sm" className="mt-1" barClassName="bg-headline" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <section id="achievements" className="scroll-mt-24">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="font-display text-xl font-bold">Huy hiệu & cột mốc</h2>
            <p className="text-sm text-muted">Đã mở khóa {unlocked}/{a.achievements.length}. Mỗi huy hiệu được tính từ dữ liệu học thật.</p>
          </div>
          <Award className="h-6 w-6 text-headline" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {a.achievements.map((x) => (
            <Card key={x.code} className={cn("flex gap-3 p-4", x.unlockedAt ? "border-stroke bg-reward-soft" : "")}>
              <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2", x.unlockedAt ? "border-stroke bg-reward text-reward-ink" : "border-line bg-secondary text-muted")}>
                {x.unlockedAt ? <Icon name={x.icon} className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-headline">{x.title}</p>
                <p className="text-xs text-paragraph">{x.description}</p>
                {x.unlockedAt ? (
                  <p className="mt-1 text-[11px] font-semibold text-success">Mở khóa {formatDate(x.unlockedAt)}</p>
                ) : (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Progress value={(x.current / x.threshold) * 100} size="sm" />
                    <span className="shrink-0 text-[11px] text-muted">{x.current}/{x.threshold}</span>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
