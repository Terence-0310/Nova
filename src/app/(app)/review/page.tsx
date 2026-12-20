import Link from "next/link";
import { CheckCircle2, Layers, ListChecks, Wrench } from "lucide-react";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { defaultTab, getReviewOverview, pickMistakeQuestions, pickPracticeQuestions, type ReviewOverview, type ReviewTab } from "@/features/review";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { QuizRunner } from "@/components/learning/quiz-runner";
import { cn } from "@/lib/utils";
import { addDays, dayKey, endOfDay, weekdayLabel } from "@/lib/dates";
import { isMature } from "@/lib/srs";
import { ReviewSession } from "./review-session";

export const metadata = { title: "Ôn tập" };

type SP = { tab?: string; limit?: string; mode?: string; quick?: string; round?: string };

const STEP_ORDER: ReviewTab[] = ["cards", "practice", "mistakes"];

interface Step {
  tab: ReviewTab;
  no: number;
  title: string;
  what: string;
  icon: typeof Layers;
  status: string;
  done: boolean;
  empty: boolean;
}

function steps(o: ReviewOverview): Step[] {
  return [
    {
      tab: "cards",
      no: 1,
      title: "Nhớ lại",
      what: "Thẻ nhớ đến hạn",
      icon: Layers,
      done: o.cards.total > 0 && o.cards.due === 0,
      empty: o.cards.total === 0,
      status: o.cards.total === 0 ? "Chưa có thẻ" : o.cards.due > 0 ? `${o.cards.due} thẻ đến hạn` : "Xong thẻ hôm nay",
    },
    {
      tab: "practice",
      no: 2,
      title: "Làm bài",
      what: "Câu hỏi từ bài đã học",
      icon: ListChecks,
      done: o.practice.roundsToday > 0,
      empty: o.practice.available === 0 && o.practice.roundsToday === 0,
      status:
        o.practice.roundsToday > 0
          ? `Đã luyện ${o.practice.roundsToday} lượt`
          : o.practice.available > 0
            ? `${Math.min(10, o.practice.available)} câu sẵn sàng`
            : "Chưa có bài đã kiểm tra",
    },
    {
      tab: "mistakes",
      no: 3,
      title: "Sửa sai",
      what: "Làm lại câu từng sai",
      icon: Wrench,
      done: o.mistakes.open === 0 && o.mistakes.roundsToday > 0,
      empty: o.mistakes.open === 0 && o.mistakes.roundsToday === 0,
      status: o.mistakes.open > 0 ? `${o.mistakes.open} câu cần sửa` : "Không còn lỗi sai",
    },
  ];
}

function nextStepAfter(tab: ReviewTab, list: Step[]) {
  const s = list.slice(STEP_ORDER.indexOf(tab) + 1).find((x) => !x.done && !x.empty);
  return s ? { href: `/review?tab=${s.tab}`, label: `Bước ${s.no}: ${s.title}` } : null;
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await getUser();
  const now = new Date();
  const overview = await getReviewOverview(user.id, now);

  // Link cũ (?limit=5, ?mode=forgotten, ?quick=1) vẫn là phiên thẻ nhớ.
  const legacyCards = !!(sp.limit || sp.mode || sp.quick);
  // Không chỉ định bước → mở bước nên làm. Không dùng redirect(): layout trả về dạng streaming nên Next phải chuyển
  // hướng phía trình duyệt sau khi trang đã hiện (tải hai lần). Phiên thẻ tự ghim ?tab=cards khi kết thúc.
  const tab: ReviewTab = STEP_ORDER.includes(sp.tab as ReviewTab) ? (sp.tab as ReviewTab) : legacyCards ? "cards" : defaultTab(overview);

  const list = steps(overview);
  const next = nextStepAfter(tab, list);

  return (
    <div>
      <PageHeader
        title={sp.quick ? "5 thẻ nhanh" : "Ôn tập"}
        description="Mỗi ngày 10–15 phút, đi lần lượt 3 bước: nhớ lại bằng thẻ, làm câu hỏi của bài đã học, rồi sửa những câu từng sai."
      />

      <nav aria-label="Các bước ôn tập" className="mb-6 grid gap-2 sm:grid-cols-3">
        {list.map((s) => {
          const on = s.tab === tab;
          const Icon = s.done ? CheckCircle2 : s.icon;
          return (
            <Link
              key={s.tab}
              href={`/review?tab=${s.tab}`}
              aria-current={on ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl border-2 p-3 transition-colors",
                on ? "border-brand-ink bg-brand-soft" : "border-line bg-surface hover:border-brand",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                  s.done ? "bg-mint text-mint-ink" : on ? "bg-brand-ink text-primary-ink" : "bg-surface-2 text-headline",
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">Bước {s.no} · {s.what}</span>
                <span className="block font-display font-semibold text-headline">{s.title}</span>
                <span className={cn("block text-xs", s.done ? "font-semibold text-success" : "text-paragraph")}>{s.status}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {tab === "cards" && <CardsTab sp={sp} userId={user.id} overview={overview} next={next} />}
          {tab === "practice" && <PracticeTab userId={user.id} next={next} round={sp.round} />}
          {tab === "mistakes" && <MistakesTab userId={user.id} next={next} round={sp.round} />}
        </div>
        <aside className="space-y-4">
          <HowToCard tab={tab} />
          <TodayCard userId={user.id} overview={overview} />
          <UpcomingCard userId={user.id} now={now} />
        </aside>
      </div>
    </div>
  );
}

/* ───────────── Bước 1: thẻ nhớ ───────────── */

async function CardsTab({ sp, userId, overview, next }: { sp: SP; userId: number; overview: ReviewOverview; next: { href: string; label: string } | null }) {
  const now = new Date();
  const mode = sp.mode === "forgotten" ? "forgotten" : "due";
  const limit = Math.min(200, Math.max(1, Number(sp.limit) || 50));
  const where = mode === "forgotten" ? { userId, lapses: { gt: 0 } } : { userId, dueAt: { lte: now } };
  const [cards, forgotten, nextDue] = await Promise.all([
    prisma.flashcardState.findMany({
      where,
      orderBy: mode === "forgotten" ? [{ lapses: "desc" }, { dueAt: "asc" }] : { dueAt: "asc" },
      take: limit,
      include: { flashcard: { include: { lesson: { select: { title: true, slug: true } } } } },
    }),
    prisma.flashcardState.count({ where: { userId, lapses: { gt: 0 } } }),
    prisma.flashcardState.findFirst({ where: { userId }, orderBy: { dueAt: "asc" }, select: { dueAt: true } }),
  ]);

  const filters = [
    { href: "/review?tab=cards", label: "Đến hạn", count: overview.cards.due as number | null, on: mode === "due" && !sp.limit },
    { href: "/review?tab=cards&limit=5", label: "5 thẻ nhanh", count: null, on: sp.limit === "5" },
    { href: "/review?tab=cards&mode=forgotten", label: "Đã quên", count: forgotten, on: mode === "forgotten" },
  ];

  return (
    <div>
      <nav aria-label="Chế độ ôn" className="mx-auto mb-4 grid max-w-2xl grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
        {filters.map((m) => (
          <Link
            key={m.href}
            href={m.href}
            aria-current={m.on ? "page" : undefined}
            className={cn(
              "min-w-0 rounded-lg px-1.5 py-1.5 text-center text-[13px] font-semibold leading-tight transition-colors sm:text-sm",
              m.on ? "bg-surface text-brand-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-headline",
            )}
          >
            {m.label}
            {m.count != null && <span className="tabular-nums"> ({m.count})</span>}
          </Link>
        ))}
      </nav>
      <ReviewSession
        mode={mode}
        next={next}
        cards={cards.map((s) => ({
          id: s.flashcard.id,
          front: s.flashcard.front,
          back: s.flashcard.back,
          lesson: s.flashcard.lesson,
          state: { ease: s.ease, intervalDays: s.intervalDays, repetitions: s.repetitions, lapses: s.lapses },
        }))}
        dueTotal={overview.cards.due}
        context={{ totalCards: overview.cards.total, reviewsToday: overview.cards.reviewedToday, nextDueAt: nextDue?.dueAt.toISOString() ?? null }}
      />
    </div>
  );
}

/* ───────────── Bước 2: luyện câu hỏi ───────────── */

async function PracticeTab({ userId, next, round }: { userId: number; next: { href: string; label: string } | null; round?: string }) {
  const questions = await pickPracticeQuestions(userId);
  if (!questions.length)
    return (
      <EmptyState
        icon="ClipboardCheck"
        title="Chưa có câu hỏi để luyện"
        description="Câu luyện tập lấy từ bài kiểm tra của những bài bạn đã làm. Học xong một bài và làm bài kiểm tra của nó, các câu hỏi sẽ được đưa vào đây để ôn lại theo thời gian."
        action={<Link href="/resume" className={buttonVariants({})}>Học tiếp bài đang dở</Link>}
      />
    );
  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-paragraph">
        {questions.length} câu trộn từ các bài bạn đã học, ưu tiên bài đang “Cần ôn” và câu lâu chưa gặp. Làm như thi thật: không mở lại bài, sau khi nộp mới xem giải thích.
      </p>
      <QuizRunner
        key={questions.map((q) => q.id).join("-") + (round ?? "")}
        mode="REVIEW_PRACTICE"
        questions={questions}
        passScore={80}
        refreshOnFinish={false}
        finishActions={
          <>
            <Link href={`/review?tab=practice&round=${Date.now()}`} className={buttonVariants({ variant: "outline" })}>
              Lượt mới
            </Link>
            {next && (
              <Link href={next.href} className={buttonVariants({})}>
                {next.label}
              </Link>
            )}
          </>
        }
      />
    </div>
  );
}

/* ───────────── Bước 3: sửa lỗi sai ───────────── */

async function MistakesTab({ userId, next, round }: { userId: number; next: { href: string; label: string } | null; round?: string }) {
  const questions = await pickMistakeQuestions(userId);
  if (!questions.length)
    return (
      <EmptyState
        icon="ShieldCheck"
        title="Không còn câu sai nào cần sửa"
        description="Câu làm sai ở bài kiểm tra hoặc ở bước Làm bài sẽ được đưa vào đây. Làm lại đúng một lần là câu đó được tính đã khắc phục."
        action={<Link href="/mistakes" className={buttonVariants({ variant: "secondary" })}>Mở Sổ lỗi sai</Link>}
      />
    );
  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-paragraph">
        {questions.length} câu bạn từng làm sai, câu sai nhiều lần lên trước. Muốn xem lại đáp án cũ và giải thích trước khi làm?{" "}
        <Link href="/mistakes" className="font-semibold text-brand-ink hover:underline">Mở Sổ lỗi sai</Link>.
      </p>
      <QuizRunner
        key={questions.map((q) => q.id).join("-") + (round ?? "")}
        mode="MISTAKE_REVIEW"
        questions={questions}
        refreshOnFinish={false}
        finishActions={
          <>
            <Link href={`/review?tab=mistakes&round=${Date.now()}`} className={buttonVariants({ variant: "outline" })}>
              Lượt mới
            </Link>
            <Link href="/mistakes" className={buttonVariants({ variant: "secondary" })}>
              Sổ lỗi sai
            </Link>
            {next && (
              <Link href={next.href} className={buttonVariants({})}>
                {next.label}
              </Link>
            )}
          </>
        }
      />
    </div>
  );
}

/* ───────────── Cột phải ───────────── */

const HOW_TO: Record<ReviewTab, { title: string; points: string[] }> = {
  cards: {
    title: "Ôn thẻ nhớ thế nào?",
    points: [
      "Đọc câu hỏi, tự trả lời trước: nói thầm hoặc gõ vào ô bên dưới thẻ.",
      "Lật thẻ, so với đáp án rồi tự chấm: Quên · Khó · Nhớ · Dễ.",
      "Chấm thật lòng. Thẻ nhớ tốt sẽ giãn lịch ôn, thẻ quên quay lại ngay cuối phiên.",
    ],
  },
  practice: {
    title: "Làm bài ôn thế nào?",
    points: [
      "Làm hết các câu rồi nộp, đừng mở lại bài trong lúc làm.",
      "Đọc giải thích của từng câu sai; chưa hiểu thì bấm “Xem lại bài”.",
      "Câu sai tự vào Sổ lỗi sai và được hỏi lại ở bước 3. Điểm bài không bị đổi.",
    ],
  },
  mistakes: {
    title: "Sửa lỗi sai thế nào?",
    points: [
      "Làm lại câu từng sai mà không nhìn đáp án cũ.",
      "Đúng thì câu được tính đã khắc phục; còn sai thì ở lại cho lượt sau.",
      "Một bài còn từ 3 lỗi trở lên sẽ hiện “Cần ôn”: sửa hết để bài vững trở lại.",
    ],
  },
};

function HowToCard({ tab }: { tab: ReviewTab }) {
  const h = HOW_TO[tab];
  return (
    <Card className="p-5">
      <h2 className="font-display font-semibold text-headline">{h.title}</h2>
      <ol className="mt-3 space-y-2 text-sm text-paragraph">
        {h.points.map((p, i) => (
          <li key={i} className="flex gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span>
            <span>{p}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

async function TodayCard({ userId, overview }: { userId: number; overview: ReviewOverview }) {
  const states = await prisma.flashcardState.findMany({ where: { userId }, select: { repetitions: true, intervalDays: true } });
  const mature = states.filter((s) => isMature(s)).length;
  const cells = [
    { label: "Đến hạn", value: overview.cards.due },
    { label: "Đã ôn", value: overview.cards.reviewedToday },
    { label: "Nhớ chắc", value: mature },
  ];
  return (
    <Card className="p-5">
      <h2 className="font-display font-semibold text-headline">Hôm nay</h2>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {cells.map((c) => (
          <div key={c.label} className="rounded-xl bg-surface-2 p-2.5">
            <dt className="text-[11px] text-muted">{c.label}</dt>
            <dd className="font-display text-xl font-bold tabular-nums text-headline">{c.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">
        Tổng {overview.cards.total} thẻ. &ldquo;Đã ôn&rdquo; là số lượt chấm thẻ hôm nay; &ldquo;Nhớ chắc&rdquo; là thẻ đã nhớ đúng nhiều lần, lần ôn sau cách ≥ 7 ngày.
      </p>
      <p className="mt-2 text-xs text-muted">
        Luyện câu hỏi: {overview.practice.roundsToday} lượt · Lỗi sai còn {overview.mistakes.open} câu.
      </p>
    </Card>
  );
}

async function UpcomingCard({ userId, now }: { userId: number; now: Date }) {
  const states = await prisma.flashcardState.findMany({ where: { userId }, select: { dueAt: true } });
  const upcoming = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(now, i);
    const key = dayKey(d);
    const count = states.filter((s) => (i === 0 ? s.dueAt <= endOfDay(d) : dayKey(s.dueAt) === key)).length;
    return { key, label: i === 0 ? "Hôm nay" : weekdayLabel(key), date: key.slice(8) + "/" + key.slice(5, 7), count };
  });
  const maxUp = Math.max(1, ...upcoming.map((u) => u.count));
  return (
    <Card className="p-5">
      <h2 className="font-display font-semibold text-headline">Lịch ôn thẻ 7 ngày tới</h2>
      <div className="mt-4 flex h-32 items-end gap-1.5" aria-hidden>
        {upcoming.map((u, i) => (
          <div key={u.key} className="flex flex-1 flex-col items-center gap-1" title={`${u.label} ${u.date}: ${u.count} thẻ`}>
            <span className="text-[11px] font-semibold tabular-nums text-headline">{u.count || ""}</span>
            <div
              className={cn("w-full rounded-t-[4px] [--viz-bar:#257de0] dark:[--viz-bar:#338ced]", u.count ? "bg-[var(--viz-bar)]" : "bg-line")}
              style={{ height: `${Math.max(4, (u.count / maxUp) * 88)}px` }}
            />
            <span className={cn("text-[10px]", i === 0 ? "font-bold text-headline" : "text-muted")}>{i === 0 ? "Nay" : u.label}</span>
          </div>
        ))}
      </div>
      {/* sr-only đặt ở div bọc ngoài: bảng tự giãn theo nội dung nên không co được về 1px */}
      <div className="sr-only">
        <table>
          <caption>Số thẻ đến hạn mỗi ngày trong 7 ngày tới</caption>
          <tbody>
            {upcoming.map((u) => (
              <tr key={u.key}>
                <th scope="row">
                  {u.label} {u.date}
                </th>
                <td>{u.count} thẻ</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
