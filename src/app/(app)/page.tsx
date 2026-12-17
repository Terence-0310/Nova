import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, Award, BookOpen, CalendarDays, Check, Clock, Flag, Layers, Play, RotateCcw, Sparkles, Star, Swords, Zap } from "lucide-react";
import { getUser } from "@/features/user";
import { getDashboardData } from "@/features/stats";
import { getRewardSummary } from "@/features/rewards";
import { SECTION_COUNT, LESSON_SECTIONS } from "@/features/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ReflectionForm } from "./reflection-form";
import { LearningCalendar, type CalendarPlan } from "./learning-calendar";
import { MethodArt } from "./method-art";
import { HeroIllustration } from "./hero-illustration";
import { METHOD_STEPS } from "@/lib/method";
import { REWARD_VALUES } from "@/lib/rewards";
import { cn } from "@/lib/utils";
import { dayKey, formatRelative } from "@/lib/dates";
import { ACTIVE_TRACKS } from "@/lib/tracks";
import { CATEGORY_META, courseCategory } from "@/lib/course-category";

export const metadata = { title: "Tổng quan" };

type Dashboard = Awaited<ReturnType<typeof getDashboardData>>;

function encouragement(d: Dashboard, goalMin: number) {
  if (d.today.minutes >= goalMin) return "Bạn đã hoàn thành mục tiêu hôm nay. Mọi thứ thêm vào bây giờ là phần thưởng.";
  if (d.today.minutes > 0) return "Bạn đang tiến bộ hơn hôm qua. Tiếp tục một bước nhỏ nữa nhé.";
  if (d.streak.atRisk) return `Chuỗi ${d.streak.current} ngày đang chờ bạn. Hoàn thành 1 bước nhỏ để giữ nhịp học.`;
  return "Chỉ cần học 10 phút hôm nay là đã tốt rồi.";
}

/** Thứ tự xuất hiện của khối phụ (đi cùng class `rise`; hero không animate vì là phần tử LCP). */
const order = (i: number) => ({ "--i": i }) as CSSProperties;

/** Ba phương pháp nổi bật, lấy chữ từ METHOD_STEPS (cùng nguồn với trang Phương pháp). */
const METHOD_PICKS = [
  { key: "space", art: "space", tone: "bg-brand-soft", action: { href: "/review?limit=5", label: "Ôn 5 thẻ" } },
  { key: "teach", art: "teach", tone: "bg-peach-soft", action: { href: "#teach-back", label: "Viết ngay" } },
  { key: "test", art: "test", tone: "bg-mint-soft", action: { href: "/mistakes", label: "Sổ lỗi sai" } },
] as const;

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

  // Lịch: kế hoạch 7 ngày theo ngày
  const plan: Record<string, CalendarPlan> = Object.fromEntries(
    d.plan.days.map((x) => [x.date, { study: x.study, minutes: x.minutes, reviewCards: x.reviewCards, lessons: x.lessons.map((l) => ({ slug: l.slug, title: l.title })) }]),
  );

  // Chặng tiếp theo: bài kế tiếp → trạm ôn (nếu có) → bài sau đó trong kế hoạch
  const weak = d.weakTopics[0];
  const later = d.plan.days.flatMap((x) => x.lessons).find((l) => l.slug !== next?.slug);

  return (
    <div className="space-y-6">
      {/* Lời chào */}
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Nova Academy · Không gian học tập</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold leading-tight text-headline sm:text-3xl">Chào {user.name}, sẵn sàng học?</h1>
        <p className="mt-1 text-sm text-paragraph">{encouragement(d, goalMin)}</p>
      </header>

      {d.roadmap.doneLessons === 0 && (
        <Link href="/import" className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-stroke bg-surface-2 px-4 py-3 text-sm text-paragraph hover:border-brand-ink">
          <Sparkles className="h-4 w-4 text-brand-ink" aria-hidden /> Từng học trên các trang HTML cũ của Nova? <b className="text-headline">Nhập tiến độ cũ</b> để không phải học lại từ đầu. <ArrowRight className="ml-auto h-4 w-4" aria-hidden />
        </Link>
      )}

      {/* ≥1280px: cột chính (2 khối) + cột phải trải 2 hàng. Màn hình nhỏ hơn xếp chồng theo thứ tự
          ưu tiên: học tiếp & khóa học → nhiệm vụ/lịch hôm nay → phần còn lại. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,360px)] xl:grid-rows-[auto_1fr]">
        {/* ===== CỘT CHÍNH · phần trên ===== */}
        <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-start-1">
          {/* Hero: bài tiếp theo */}
          <section data-testid="dash-hero" className="grid items-center gap-6 overflow-hidden rounded-[var(--radius-xl)] bg-brand p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-8">
            <div className="min-w-0">
              {next ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-3 py-1 text-xs font-bold text-brand-ink">
                    <Play className="h-3.5 w-3.5" aria-hidden /> {next.status === "IN_PROGRESS" ? "Tiếp tục nơi bạn đã dừng" : next.status === "NEEDS_REVIEW" ? "Ôn lại bài này" : "Bài tiếp theo được đề xuất"}
                  </span>
                  <p className="mt-3 text-sm font-medium text-brand-ink">{next.moduleTitle}</p>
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
                      {next.status === "NOT_STARTED" ? "Bắt đầu học" : "Tiếp tục học"} <ArrowRight aria-hidden />
                    </Link>
                    <Link href="/quick-win" className={buttonVariants({ variant: "outline", size: "lg" })}>
                      <Zap aria-hidden /> 5 phút thôi
                    </Link>
                  </div>
                </>
              ) : (
                <EmptyState icon="PartyPopper" title="Bạn đã đi hết lộ trình hiện có!" description="Hãy ôn flashcards để giữ kiến thức, hoặc xem lại các module đã học." className="border-0 bg-surface/70" />
              )}
            </div>
            <HeroIllustration className="hidden w-44 sm:block lg:w-52" />
          </section>

          {/* Tiến độ của bạn */}
          <section aria-labelledby="dash-courses" className="rise" style={order(1)}>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 id="dash-courses" className="font-display text-lg font-bold text-headline">
                  {enrolled ? "Tiến độ của bạn" : "Bắt đầu từ đây"}
                </h2>
                <p className="text-sm text-muted">
                  {enrolled ? `${d.courses.length} khóa đang theo · ${d.roadmap.doneLessons} bài hoàn thành` : "Mở bài đầu tiên là khóa học được ghi danh tự động."}
                </p>
              </div>
              <Link href="/modules" className="group flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                Tất cả khóa học <ArrowRight className="h-4 w-4 transition-transform duration-[var(--dur-normal)] group-hover:translate-x-0.5" aria-hidden />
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
                          <span>
                            {m.done}/{m.total} bài hoàn thành{m.mastered > 0 ? ` · ${m.mastered} thành thạo` : ""}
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
        </div>

        {/* ===== CỘT CHÍNH · phần dưới ===== */}
        <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-start-2">
          <div className="rise grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0" style={order(2)}>
            {/* Tự giải thích (nhiệm vụ teach) */}
            <Card id="teach-back" className="scroll-mt-24">
              <CardHeader>
                <div>
                  <CardTitle>Bạn đã học được gì hôm nay?</CardTitle>
                  <CardDescription>Giải thích lại bằng lời của bạn. Viết ra giúp nhớ lâu hơn.</CardDescription>
                </div>
                <Sparkles className="h-5 w-5 text-brand-ink" aria-hidden />
              </CardHeader>
              <CardContent>
                <ReflectionForm existing={d.reflection ? { id: d.reflection.id, content: d.reflection.content } : null} />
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
                <ol className="relative space-y-3 border-l-2 border-brand-soft pl-4">
                  {d.activity.map((a) => (
                    <li key={a.id} className="relative">
                      <span aria-hidden className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-surface bg-brand-ink" />
                      <p className="text-sm text-headline">{a.message}</p>
                      <p className="text-[11px] text-muted">{formatRelative(a.createdAt)}</p>
                    </li>
                  ))}
                  {d.activity.length === 0 && <li className="text-sm text-muted">Hành trình của bạn bắt đầu từ bước đầu tiên.</li>}
                </ol>
              </CardContent>
            </Card>
          </div>

          {/* Khám phá cách học tốt hơn */}
          <section aria-labelledby="dash-methods" className="rise" style={order(3)}>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 id="dash-methods" className="font-display text-lg font-bold text-headline">
                Khám phá cách học tốt hơn
              </h2>
              <Link href="/method" className="shrink-0 text-sm font-semibold text-brand-ink hover:underline">
                Phương pháp học
              </Link>
            </div>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-3 [&>*]:min-w-0">
              {METHOD_PICKS.map((p) => {
                const m = METHOD_STEPS.find((s) => s.key === p.key)!;
                return (
                  <li key={p.key} className={cn("flex h-full flex-col rounded-[var(--radius-card)] border border-line p-4", p.tone)}>
                    <MethodArt kind={p.art} className="h-12 w-16" />
                    <Link href={`/method#${p.key}`} className="mt-2 font-display text-sm font-bold text-headline hover:underline">
                      {m.title}
                    </Link>
                    <p className="mt-1 line-clamp-3 text-xs text-paragraph">{m.what}</p>
                    <Link href={p.action.href} className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-brand-ink hover:underline">
                      {p.action.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* ===== CỘT PHẢI ===== */}
        <aside className="flex min-w-0 flex-col gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1" aria-label="Hôm nay">
          {/* Lịch học + kế hoạch 7 ngày */}
          <Card data-testid="week-plan" className="rise" style={order(1)}>
            <CardHeader className="pb-2">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-[18px] w-[18px] text-brand-ink" aria-hidden /> Lịch học
                </CardTitle>
                <CardDescription>
                  Kế hoạch 7 ngày · {trackLabel} · {d.plan.dailyMinutes} phút/ngày
                  {d.plan.remainingLessons > 0 && <> · xong sau ~{d.plan.finish.weeks} tuần</>}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <LearningCalendar
                today={dayKey()}
                days={d.days}
                plan={plan}
                goalMinutes={goalMin}
                shielded={Object.fromEntries([...d.shields.used.map((x) => [x, "used"] as const), ...d.shields.pending.map((x) => [x, "pending"] as const)])}
              />
            </CardContent>
          </Card>

          {/* Nhiệm vụ hôm nay (sổ cái phần thưởng) — trên di động lên trước lịch */}
          <Card className="rise order-first xl:order-none" style={order(2)}>
            <CardHeader className="pb-2">
              <div className="min-w-0">
                <CardTitle>
                  Nhiệm vụ hôm nay <span className="tabular-nums text-muted">{questsDone}/3</span>
                </CardTitle>
                <CardDescription>
                  {questsDone === 3 ? "Xong cả 3! Bạn làm rất tốt hôm nay." : `Xong cả 3 nhận thêm ${REWARD_VALUES.questAllStars} Nova Star.`}
                </CardDescription>
              </div>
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
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm font-medium", q.done ? "text-muted line-through" : "text-headline")}>{q.label}</span>
                        <span className="text-[11px] text-muted">~{q.minutes} phút</span>
                      </span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums", q.done ? "bg-surface text-muted" : "bg-reward-soft text-reward-text")}>+{q.xp} XP</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Chặng tiếp theo */}
          <Card className="rise" style={order(3)}>
            <CardHeader className="pb-2">
              <CardTitle>Chặng tiếp theo</CardTitle>
              <Link href="/roadmap" className="group flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-ink hover:underline">
                Bản đồ <ArrowRight className="h-4 w-4 transition-transform duration-[var(--dur-normal)] group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-3 before:absolute before:bottom-5 before:left-[19px] before:top-5 before:w-0.5 before:rounded-full before:bg-line">
                {next && (
                  <li className="relative flex items-center gap-3">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-reward bg-reward-soft text-reward-text">
                      <Swords className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{next.status === "NOT_STARTED" ? "Bài tiếp theo" : "Đang học"}</p>
                      <p className="truncate text-sm font-semibold text-headline">{next.title}</p>
                    </div>
                    <Link href="/resume" className={buttonVariants({ size: "sm" })}>
                      Vượt ải
                    </Link>
                  </li>
                )}
                {d.dueCards > 0 ? (
                  <li className="relative flex items-center gap-3">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-peach bg-peach-soft text-peach-ink">
                      <Layers className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Trạm ôn tập</p>
                      <p className="truncate text-sm font-semibold text-headline">{d.dueCards} flashcard đến hạn</p>
                    </div>
                    <Link href="/review?limit=5" className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Ôn ngay
                    </Link>
                  </li>
                ) : weak ? (
                  <li className="relative flex items-center gap-3">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-peach bg-peach-soft text-peach-ink">
                      <RotateCcw className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Cần ôn</p>
                      <p className="truncate text-sm font-semibold text-headline">{weak.title}</p>
                    </div>
                    <Link href={weak.status ? `/lessons/${weak.slug}` : "/mistakes"} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Ôn ngay
                    </Link>
                  </li>
                ) : null}
                {later && (
                  <li className="relative flex items-center gap-3">
                    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line bg-surface text-muted">
                      <BookOpen className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Sau đó</p>
                      <Link href={`/lessons/${later.slug}`} className="block truncate text-sm font-medium text-paragraph hover:text-headline hover:underline">
                        {later.title}
                      </Link>
                    </div>
                  </li>
                )}
                {!next && !later && (
                  <li className="relative flex items-center gap-3 text-sm text-muted">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-mint bg-mint-soft text-mint-ink">
                      <Flag className="h-4 w-4" aria-hidden />
                    </span>
                    Đã đi hết lộ trình hiện có.
                  </li>
                )}
              </ol>
            </CardContent>
          </Card>

          {/* Cấp độ · XP · Nova Stars · huy hiệu (từ sổ cái thật) */}
          <Card className="rise p-5" style={order(4)}>
            <Link href="/rewards" className="group block rounded-xl">
              <div className="flex items-center justify-between">
                <p className="font-display text-base font-bold text-headline">Cấp {r.level.level}</p>
                <span className="text-xs font-semibold tabular-nums text-muted">
                  {r.level.intoLevel}/{r.level.levelSpan} XP
                </span>
              </div>
              <Progress value={r.level.percent} className="mt-2" barClassName="animate-bar-fill" label={`Tiến độ lên cấp ${r.level.level + 1}`} />
              <p className="mt-1.5 text-xs text-muted">Còn {r.level.toNext} XP để lên cấp {r.level.level + 1}</p>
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
