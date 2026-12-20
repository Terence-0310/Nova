"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Eye, PartyPopper } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { FlipCard } from "@/components/learning/flip-card";
import { useStudyTimer } from "@/components/learning/use-study-timer";
import { api } from "@/lib/api-client";
import { previewLabel, type Rating, type SrsState } from "@/lib/srs";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";

interface Card {
  id: number;
  front: string;
  back: string;
  lesson: { title: string; slug: string } | null;
  state: SrsState;
}

/** Nhãn tiếng Việt kèm mô tả ngắn ngay trên nút: người học không phải nhớ quy ước Again/Hard/Good/Easy. */
const BUTTONS: { rating: Rating; label: string; hint: string; key: string; cls: string }[] = [
  { rating: "AGAIN", label: "Quên", hint: "không nhớ ra", key: "1", cls: "bg-danger-soft text-danger border-danger/40 hover:bg-danger hover:text-white" },
  { rating: "HARD", label: "Khó", hint: "nhớ chật vật", key: "2", cls: "bg-peach-soft text-peach-ink border-peach-ink/30 hover:bg-peach" },
  { rating: "GOOD", label: "Nhớ", hint: "nghĩ một chút", key: "3", cls: "bg-secondary text-headline border-tertiary hover:bg-tertiary" },
  { rating: "EASY", label: "Dễ", hint: "nhớ ngay", key: "4", cls: "bg-reward text-reward-ink border-stroke hover:brightness-95" },
];

/** Số liệu thật để chọn đúng lời nhắn khi không có thẻ để ôn (mỗi tài khoản một tình huống). */
interface ReviewContext {
  /** Tổng số thẻ đã vào lịch ôn của tài khoản. */
  totalCards: number;
  /** Lượt ôn đã làm hôm nay (một thẻ có thể ôn nhiều lượt). */
  reviewsToday: number;
  /** Lần đến hạn gần nhất (ISO), null nếu chưa có thẻ. */
  nextDueAt: string | null;
}

function emptyCopy(mode: string, ctx: ReviewContext): { icon: string; title: string; description: string } {
  if (ctx.totalCards === 0)
    return {
      icon: "Layers",
      title: "Bạn chưa có thẻ nhớ nào",
      description: "Thẻ nhớ được tạo khi bạn học tới bước “Thẻ nhớ” của một bài. Học tiếp bài đang dở để có những thẻ đầu tiên.",
    };
  if (mode === "forgotten") return { icon: "ShieldCheck", title: "Chưa có thẻ nào bị quên", description: `Trong ${ctx.totalCards} thẻ, chưa thẻ nào bị chấm “Quên”.` };
  const next = ctx.nextDueAt
    ? new Date(ctx.nextDueAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })
    : null;
  if (ctx.reviewsToday > 0)
    return {
      icon: "CalendarCheck",
      title: "Đã ôn hết thẻ đến hạn",
      description: `Hôm nay bạn đã ôn ${ctx.reviewsToday} lượt.${next ? ` Thẻ kế tiếp đến hạn lúc ${next}.` : ""}`,
    };
  return { icon: "CalendarCheck", title: "Chưa có thẻ nào đến hạn", description: `Bạn có ${ctx.totalCards} thẻ.${next ? ` Thẻ kế tiếp đến hạn lúc ${next}.` : ""}` };
}

export function ReviewSession({
  cards: initial,
  dueTotal,
  mode,
  context,
  next,
}: {
  cards: Card[];
  dueTotal: number;
  mode: string;
  context: ReviewContext;
  /** Bước ôn kế tiếp, gợi ý ở màn kết thúc phiên. */
  next?: { href: string; label: string } | null;
}) {
  const [queue, setQueue] = useState<Card[]>(initial);
  const [flipped, setFlipped] = useState(false);
  /** Câu tự trả lời trước khi lật (không bắt buộc): biến "lật xem" thành "làm bài rồi tự chấm". */
  const [attempt, setAttempt] = useState("");
  const [lastForgot, setLastForgot] = useState<Card | null>(null);
  const [done, setDone] = useState(0);
  const [tally, setTally] = useState<Record<Rating, number>>({ AGAIN: 0, HARD: 0, GOOD: 0, EASY: 0 });
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const total = initial.length;
  useStudyTimer("FLASHCARD", undefined, queue.length > 0);

  const card = queue[0];

  const rate = async (rating: Rating) => {
    if (!card || busy) return;
    setBusy(true);
    try {
      const r = await api<{ unlocked: string[] }>("/api/flashcards/review", "POST", { flashcardId: card.id, rating });
      r.unlocked.forEach((t) => toast({ title: `Huy hiệu mới: ${t}`, tone: "celebrate" }));
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
      setFlipped(false);
      setAttempt("");
      setLastForgot(rating === "AGAIN" ? card : null);
      setQueue((q) => {
        const [first, ...rest] = q;
        // Thẻ "Again" quay lại cuối phiên để thử lại ngay hôm nay
        return rating === "AGAIN" ? [...rest, { ...first, state: { ...first.state, repetitions: 0, intervalDays: 0 } }] : rest;
      });
      if (rating !== "AGAIN") setDone((d) => d + 1);
    } catch (e) {
      toast({ title: "Chưa lưu được", body: (e as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
      const b = BUTTONS.find((x) => x.key === e.key);
      if (b && flipped) rate(b.rating);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (total > 0 && queue.length === 0) {
      // Ghim bước "thẻ nhớ" vào URL rồi mới tải lại số liệu: /review không kèm tab sẽ tự mở bước khác khi hết thẻ đến hạn,
      // làm mất màn "Xong phiên". replace() là điều hướng mềm nên state của phiên vẫn giữ nguyên.
      const params = new URLSearchParams(window.location.search);
      if (params.has("tab")) router.refresh();
      else {
        params.set("tab", "cards");
        router.replace(`/review?${params}`, { scroll: false });
      }
    }
  }, [queue.length, total, router]);

  if (total === 0) {
    const copy = emptyCopy(mode, context);
    return <EmptyState icon={copy.icon} title={copy.title} description={copy.description} action={<Link href="/resume" className={buttonVariants({})}>Học tiếp bài đang dở</Link>} />;
  }

  if (!card)
    return (
      <div className="animate-pop rounded-2xl bg-mint p-8 text-center text-mint-ink">
        <PartyPopper className="mx-auto h-10 w-10" aria-hidden />
        <h2 className="mt-3 font-display text-2xl font-bold">Xong phiên ôn tập!</h2>
        <p className="mt-1">
          Bạn vừa ôn {done} thẻ. Mỗi lần ôn đúng lúc là một lần trí nhớ được gia hạn lâu hơn.
        </p>
        <div className="mx-auto mt-4 flex max-w-sm justify-center gap-2 text-sm">
          {BUTTONS.map((b) => (
            <span key={b.rating} className="rounded-lg bg-surface px-2.5 py-1 font-semibold text-headline">
              {b.label}: {tally[b.rating]}
            </span>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {dueTotal - done > 0 ? (
            <Link href="/review?tab=cards" className={buttonVariants({ variant: "dark" })}>
              Ôn tiếp {dueTotal - done} thẻ còn lại
            </Link>
          ) : (
            next && (
              <Link href={next.href} className={buttonVariants({ variant: "dark" })}>
                {next.label} <ArrowRight />
              </Link>
            )
          )}
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            Về tổng quan
          </Link>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center gap-3">
        <Progress value={(done / total) * 100} className="flex-1" label="Tiến độ phiên ôn" />
        <span className="text-sm font-semibold tabular-nums text-headline">
          {done}/{total}
        </span>
      </div>
      {card.lesson && (
        <p className="mb-2 truncate text-sm text-muted">
          Từ bài{" "}
          <Link href={`/lessons/${card.lesson.slug}`} className="font-medium text-paragraph underline underline-offset-2 hover:text-headline">
            {card.lesson.title}
          </Link>
        </p>
      )}
      <FlipCard
        key={card.id + "-" + queue.length}
        front={card.front}
        back={card.back}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        minH="min-h-64"
        hint="Trả lời trước (trong đầu hoặc gõ bên dưới), rồi mới lật"
      />

      {lastForgot?.lesson && !flipped && (
        <p className="mt-2 text-center text-xs text-muted">
          Thẻ vừa quên sẽ hỏi lại cuối phiên.{" "}
          <Link href={`/lessons/${lastForgot.lesson.slug}`} className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline">
            <BookOpen className="h-3 w-3" aria-hidden /> Đọc lại bài “{lastForgot.lesson.title}”
          </Link>
        </p>
      )}

      <div className="mt-4">
        {!flipped ? (
          <div className="space-y-2">
            <textarea
              value={attempt}
              onChange={(e) => setAttempt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  setFlipped(true);
                }
              }}
              rows={2}
              aria-label="Câu trả lời của bạn (không bắt buộc)"
              placeholder="Gõ câu trả lời của bạn (không bắt buộc) — Enter để xem đáp án"
              className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-headline placeholder:text-muted focus:border-brand-ink focus:outline-none"
            />
            <Button size="lg" className="w-full" onClick={() => setFlipped(true)}>
              <Eye /> Hiện đáp án <span className="hidden text-xs opacity-70 sm:inline">(Space)</span>
            </Button>
          </div>
        ) : (
          <>
            {attempt.trim() && (
              <div className="mb-3 rounded-xl border border-line bg-surface-2 p-3 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">Bạn đã trả lời</p>
                <p className="mt-1 whitespace-pre-line text-headline">{attempt}</p>
                <p className="mt-1 text-xs text-muted">So với đáp án trên thẻ rồi tự chấm thật lòng: chấm đúng mức thì lịch ôn mới hợp với bạn.</p>
              </div>
            )}
            <p className="mb-2 text-center text-sm font-semibold text-headline">Bạn nhớ thẻ này thế nào?</p>
            <div className="animate-slide-up grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Chấm mức nhớ">
              {BUTTONS.map((b) => (
                <button
                  key={b.rating}
                  disabled={busy}
                  onClick={() => rate(b.rating)}
                  aria-keyshortcuts={b.key}
                  className={cn("flex flex-col items-center rounded-xl border-2 px-2 py-2.5 transition-colors disabled:opacity-60", b.cls)}
                >
                  <span className="font-semibold">{b.label}</span>
                  <span className="text-[11px] font-medium opacity-80">{b.hint}</span>
                  <span className="mt-1 rounded-full bg-surface/70 px-2 text-[11px] font-semibold tabular-nums">ôn lại sau {previewLabel(card.state, b.rating)}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="mt-3 hidden text-center text-xs text-muted sm:block">Phím tắt: Space lật thẻ (khi không gõ) · 1 Quên · 2 Khó · 3 Nhớ · 4 Dễ</p>
      </div>
    </div>
  );
}
