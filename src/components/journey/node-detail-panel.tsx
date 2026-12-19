"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowRight, CheckCircle2, Circle, Clock, Gauge, Info, ListChecks, X } from "lucide-react";
import { STATE_LABEL, isWalked, type JourneyNode } from "@/lib/journey";
import { DIFFICULTY_LABEL } from "@/components/learning/status";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { STATE_STYLE, nodeIcon } from "./node-visual";

function primaryAction(n: JourneyNode): { label: string; href: string } | null {
  const l = n.lesson;
  if (!l) return null;
  switch (n.state) {
    case "CURRENT":
      return { label: l.status === "IN_PROGRESS" ? "Tiếp tục học" : "Bắt đầu học", href: `/lessons/${l.slug}` };
    case "REVIEW_DUE":
      return { label: "Ôn lại bài này", href: `/lessons/${l.slug}` };
    case "COMPLETED":
    case "MASTERED":
      return { label: "Xem lại bài", href: `/lessons/${l.slug}` };
    case "LOCKED":
      return { label: "Xem trước bài", href: `/lessons/${l.slug}` };
    default:
      return { label: "Bắt đầu học", href: `/lessons/${l.slug}` };
  }
}

function Body({ node, onClose, titleId }: { node: JourneyNode; onClose?: () => void; titleId: string }) {
  const I = nodeIcon(node);
  const s = STATE_STYLE[node.state];
  const l = node.lesson;
  const action = primaryAction(node);
  const missing = l?.prerequisites.filter((p) => !p.done) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", s.disc)}>
          <I className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", s.chip)}>{STATE_LABEL[node.state]}</span>
          <h3 id={titleId} className="mt-1 font-display text-lg font-bold leading-snug text-headline">
            {node.title}
          </h3>
        </div>
        {onClose && (
        <button type="button" onClick={onClose} aria-label="Đóng chi tiết" className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-headline">
          <X className="h-5 w-5" aria-hidden />
        </button>
        )}
      </div>

      {l ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="flex items-center justify-center gap-1 text-[11px] text-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden /> Thời lượng
              </dt>
              <dd className="font-semibold text-headline">{l.estMinutes} phút</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="flex items-center justify-center gap-1 text-[11px] text-muted">
                <Gauge className="h-3.5 w-3.5" aria-hidden /> Độ khó
              </dt>
              <dd className="font-semibold text-headline">{DIFFICULTY_LABEL[l.difficulty] ?? l.difficulty}</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-2.5">
              <dt className="text-[11px] text-muted">Tiến độ</dt>
              <dd className="font-semibold tabular-nums text-headline">{node.progress}%</dd>
            </div>
          </dl>

          {l.bestScore != null && <p className="text-sm text-paragraph">Điểm cao nhất {l.bestScore}%</p>}

          {l.objectives.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
                <ListChecks className="h-4 w-4" aria-hidden /> Bạn sẽ làm được
              </p>
              <ul className="space-y-1 text-sm text-paragraph">
                {l.objectives.slice(0, 4).map((o) => (
                  <li key={o} className="flex gap-2">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-ink" />
                    <span className="min-w-0">{o}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {l.prerequisites.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">Bài nên học trước</p>
              <ul className="space-y-1 text-sm">
                {l.prerequisites.map((p) => (
                  <li key={p.slug} className="flex items-center gap-2">
                    {p.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-state-completed" aria-label="Đã xong" /> : <Circle className="h-4 w-4 shrink-0 text-state-locked" aria-label="Chưa xong" />}
                    <Link href={`/lessons/${p.slug}`} className="min-w-0 truncate text-paragraph hover:text-headline hover:underline">
                      {p.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {node.state === "LOCKED" && missing.length > 0 && (
            <p className="flex gap-2 rounded-xl bg-peach-soft p-3 text-sm text-peach-ink">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>Nên hoàn thành {missing.length} bài trước để hiểu trọn vẹn. Bạn vẫn có thể xem trước — bài chỉ được tính hoàn thành khi đạt bài kiểm tra.</span>
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
            {action && (
              <Link href={action.href} className={cn(buttonVariants({ variant: node.state === "LOCKED" ? "outline" : "primary" }), "sm:flex-1 lg:flex-none")}>
                {action.label} <ArrowRight aria-hidden />
              </Link>
            )}
            {l.hasQuiz && node.state !== "LOCKED" && (
              <Link href={`/quiz/${l.slug}`} className={cn(buttonVariants({ variant: "secondary" }), "sm:flex-1 lg:flex-none")}>
                Làm bài kiểm tra
              </Link>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-paragraph">
            {node.final ? "Cột mốc cuối của module: đạt khi mọi bài trong module được hoàn thành qua bài kiểm tra." : "Cột mốc chương: đạt khi mọi bài trong chương được hoàn thành qua bài kiểm tra."}
          </p>
          <div>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-muted">Bài đã hoàn thành trong chương</span>
              <span className="font-semibold tabular-nums text-headline">
                {node.done}/{node.total}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-soft">
              <div className={cn("h-full rounded-full", isWalked(node.state) ? "bg-state-completed" : "bg-brand-ink")} style={{ width: `${node.progress}%` }} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Chi tiết nút: panel bên phải (desktop, ≥1024px) hoặc bottom sheet (di động).
 * Bottom sheet: Esc để đóng, khóa cuộn nền, trả focus về nút đã mở.
 */
export function NodeDetailPanel({ node, fallback, onClose, desktop }: { node: JourneyNode | null; fallback?: JourneyNode | null; onClose: () => void; desktop: boolean }) {
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = "journey-node-title";

  useEffect(() => {
    if (!node || desktop) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [node, desktop, onClose]);

  if (desktop) {
    return (
      <aside aria-labelledby={node ? titleId : undefined} aria-live="polite" className="sticky top-24 rounded-[var(--radius-card)] border border-line bg-surface p-5 shadow-[var(--shadow-card)]">
        {node ? (
          <Body node={node} onClose={onClose} titleId={titleId} />
        ) : fallback ? (
          // Chưa chọn chặng: hiện sẵn chặng đang học để thấy ngay điều kiện mở khóa và bước kế tiếp
          <Body node={fallback} titleId={titleId} />
        ) : (
          <div className="py-6 text-center text-sm text-muted">
            <p className="font-semibold text-headline">Chọn một chặng trên bản đồ</p>
            <p className="mt-1">để xem mục tiêu, thời lượng và bài nên học trước.</p>
          </div>
        )}
      </aside>
    );
  }

  if (!node) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" tabIndex={-1} aria-label="Đóng" className="absolute inset-0 bg-primary/40 animate-fade-in" onClick={onClose} />
      <div ref={sheet} tabIndex={-1} className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[var(--shadow-float)] outline-none animate-sheet-up sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:rounded-3xl sm:pb-5">
        <div aria-hidden className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <Body node={node} onClose={onClose} titleId={titleId} />
      </div>
    </div>
  );
}
