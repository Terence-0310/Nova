import Link from "next/link";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { addDays, dayKey, weekdayLabel } from "@/lib/dates";
import { isMature } from "@/lib/srs";
import { ReviewSession } from "./review-session";

export const metadata = { title: "Ôn flashcards" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ limit?: string; mode?: string; quick?: string }> }) {
  const sp = await searchParams;
  const user = await getUser();
  const now = new Date();
  const mode = sp.mode === "forgotten" ? "forgotten" : "due";
  const limit = Math.min(200, Math.max(1, Number(sp.limit) || 50));

  const where =
    mode === "forgotten"
      ? { userId: user.id, lapses: { gt: 0 } }
      : { userId: user.id, dueAt: { lte: now } };
  const [cards, allStates, todayReviews] = await Promise.all([
    prisma.flashcardState.findMany({
      where,
      orderBy: mode === "forgotten" ? [{ lapses: "desc" }, { dueAt: "asc" }] : { dueAt: "asc" },
      take: limit,
      include: { flashcard: { include: { lesson: { select: { title: true, slug: true } } } } },
    }),
    prisma.flashcardState.findMany({ where: { userId: user.id }, select: { dueAt: true, repetitions: true, intervalDays: true, lapses: true } }),
    prisma.flashcardReview.count({ where: { userId: user.id, reviewedAt: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) } } }),
  ]);

  const dueTotal = allStates.filter((s) => s.dueAt <= now).length;
  const forgotten = allStates.filter((s) => s.lapses > 0).length;
  const upcoming = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(now, i);
    const key = dayKey(d);
    const count = allStates.filter((s) => (i === 0 ? s.dueAt <= new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59) : dayKey(s.dueAt) === key)).length;
    return { key, label: i === 0 ? "Hôm nay" : weekdayLabel(key), date: key.slice(8) + "/" + key.slice(5, 7), count };
  });
  const maxUp = Math.max(1, ...upcoming.map((u) => u.count));

  return (
    <div>
      <PageHeader
        eyebrow="Active Recall · Spaced Repetition"
        title={sp.quick ? "Quick win: 5 flashcards" : mode === "forgotten" ? "Ôn lại phần đã quên" : "Ôn flashcards"}
        description={sp.quick ? "Chỉ 5 thẻ — khoảng 2 phút. Xong là bạn đã giữ được nhịp học hôm nay." : "Tự trả lời trong đầu → lật thẻ → chấm thật lòng. Nova sẽ tự lên lịch lần ôn tiếp theo."}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <ReviewSession
            mode={mode}
            cards={cards.map((s) => ({
              id: s.flashcard.id,
              front: s.flashcard.front,
              back: s.flashcard.back,
              lesson: s.flashcard.lesson,
              state: { ease: s.ease, intervalDays: s.intervalDays, repetitions: s.repetitions, lapses: s.lapses },
            }))}
            dueTotal={dueTotal}
          />
        </div>
        <aside className="space-y-4">
          <Card className="p-5">
            <p className="font-display font-semibold text-headline">Hôm nay</p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-secondary p-3">
                <p className="font-display text-2xl font-bold text-headline">{dueTotal}</p>
                <p className="text-xs text-paragraph">đến hạn</p>
              </div>
              <div className="rounded-xl bg-accent-soft p-3">
                <p className="font-display text-2xl font-bold text-headline">{todayReviews}</p>
                <p className="text-xs text-paragraph">đã ôn</p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-1.5 text-sm">
              <Link href="/review" className={cn("rounded-lg px-3 py-2 font-medium", mode === "due" && !sp.limit ? "bg-accent text-accent-ink" : "hover:bg-secondary")}>
                Ôn thẻ đến hạn ({dueTotal})
              </Link>
              <Link href="/review?limit=5" className={cn("rounded-lg px-3 py-2 font-medium", sp.limit === "5" ? "bg-accent text-accent-ink" : "hover:bg-secondary")}>
                Chỉ 5 thẻ thôi
              </Link>
              <Link href="/review?mode=forgotten" className={cn("rounded-lg px-3 py-2 font-medium", mode === "forgotten" ? "bg-accent text-accent-ink" : "hover:bg-secondary")}>
                Phần đã quên ({forgotten})
              </Link>
            </div>
          </Card>
          <Card className="p-5">
            <p className="font-display font-semibold text-headline">Lịch ôn 7 ngày tới</p>
            <div className="mt-4 flex h-32 items-end gap-1.5">
              {upcoming.map((u) => (
                <div key={u.key} className="flex flex-1 flex-col items-center gap-1" title={`${u.date}: ${u.count} thẻ`}>
                  <span className="text-[11px] font-semibold text-headline">{u.count || ""}</span>
                  <div className={cn("w-full rounded-t-[4px]", u.label === "Hôm nay" ? "bg-accent ring-1 ring-stroke" : "bg-headline")} style={{ height: `${Math.max(4, (u.count / maxUp) * 88)}px`, opacity: u.count ? 1 : 0.15 }} />
                  <span className="text-[10px] text-muted">{u.label === "Hôm nay" ? "Nay" : u.label}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">
              Tổng {allStates.length} thẻ · {allStates.filter((s) => isMature(s)).length} thẻ đã nhớ chắc (≥ 7 ngày)
            </p>
          </Card>
          <Card className="bg-secondary p-5 text-sm">
            <p className="font-semibold text-headline">Chấm thế nào cho đúng?</p>
            <ul className="mt-2 space-y-1 text-paragraph">
              <li><b>Again</b> – không nhớ ra</li>
              <li><b>Hard</b> – nhớ nhưng rất chật vật</li>
              <li><b>Good</b> – nhớ được, hơi nghĩ một chút</li>
              <li><b>Easy</b> – nhớ ngay tức thì</li>
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
