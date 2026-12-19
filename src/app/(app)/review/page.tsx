import Link from "next/link";
import { prisma } from "@/lib/db";
import { getUser } from "@/features/user";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { addDays, dayKey, endOfDay, startOfDay, weekdayLabel } from "@/lib/dates";
import { isMature } from "@/lib/srs";
import { ReviewSession } from "./review-session";

export const metadata = { title: "Ôn tập" };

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
    prisma.flashcardReview.count({ where: { userId: user.id, reviewedAt: { gte: startOfDay(now) } } }),
  ]);

  const dueTotal = allStates.filter((s) => s.dueAt <= now).length;
  const forgotten = allStates.filter((s) => s.lapses > 0).length;
  const upcoming = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(now, i);
    const key = dayKey(d);
    const count = allStates.filter((s) => (i === 0 ? s.dueAt <= endOfDay(d) : dayKey(s.dueAt) === key)).length;
    return { key, label: i === 0 ? "Hôm nay" : weekdayLabel(key), date: key.slice(8) + "/" + key.slice(5, 7), count };
  });
  const maxUp = Math.max(1, ...upcoming.map((u) => u.count));

  const modes = [
    { href: "/review", label: "Đến hạn", count: dueTotal, on: mode === "due" && !sp.limit },
    { href: "/review?limit=5", label: "5 thẻ nhanh", count: null, on: sp.limit === "5" },
    { href: "/review?mode=forgotten", label: "Đã quên", count: forgotten, on: mode === "forgotten" },
  ];
  const mature = allStates.filter((s) => isMature(s)).length;

  return (
    <div>
      <PageHeader
        title={sp.quick ? "5 thẻ nhanh" : mode === "forgotten" ? "Ôn lại phần đã quên" : "Ôn tập"}
        actions={
          <nav aria-label="Chế độ ôn" className="grid w-full grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1 sm:flex sm:w-auto">
            {modes.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-current={m.on ? "page" : undefined}
                className={cn("min-w-0 rounded-lg px-1.5 py-1.5 text-center text-[13px] font-semibold leading-tight transition-colors sm:px-3 sm:text-sm", m.on ? "bg-surface text-brand-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-headline")}
              >
                {m.label}
                {m.count != null && <span className="tabular-nums"> ({m.count})</span>}
              </Link>
            ))}
          </nav>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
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
            context={{
              totalCards: allStates.length,
              reviewsToday: todayReviews,
              nextDueAt: allStates.length ? new Date(Math.min(...allStates.map((s) => s.dueAt.getTime()))).toISOString() : null,
            }}
          />
        </div>
        <aside className="space-y-4">
          <Card className="p-5">
            <h2 className="font-display font-semibold text-headline">Hôm nay</h2>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface-2 p-2.5">
                <dt className="text-[11px] text-muted">Đến hạn</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-headline">{dueTotal}</dd>
              </div>
              <div className="rounded-xl bg-surface-2 p-2.5">
                <dt className="text-[11px] text-muted">Đã ôn</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-headline">{todayReviews}</dd>
              </div>
              <div className="rounded-xl bg-surface-2 p-2.5">
                <dt className="text-[11px] text-muted">Nhớ chắc</dt>
                <dd className="font-display text-xl font-bold tabular-nums text-headline">{mature}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              Tổng {allStates.length} thẻ. &ldquo;Đã ôn&rdquo; đếm số lượt chấm thẻ hôm nay (một thẻ có thể ôn nhiều lượt). &ldquo;Nhớ chắc&rdquo; là thẻ đã nhớ đúng nhiều lần, lần ôn sau cách ≥ 7 ngày.
            </p>
          </Card>
          <Card className="p-5">
            <h2 className="font-display font-semibold text-headline">Lịch ôn 7 ngày tới</h2>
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
        </aside>
      </div>
    </div>
  );
}
