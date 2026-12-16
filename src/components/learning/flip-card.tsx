"use client";

import { useState } from "react";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** Thẻ lật: mặt trước câu hỏi → bấm để xem đáp án (Active Recall). */
export function FlipCard({ front, back, flipped: controlled, onFlip, className, minH = "min-h-56" }: { front: string; back: string; flipped?: boolean; onFlip?: () => void; className?: string; minH?: string }) {
  const [own, setOwn] = useState(false);
  const flipped = controlled ?? own;
  const toggle = () => (onFlip ? onFlip() : setOwn((x) => !x));
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={flipped ? "Xem mặt trước" : "Lật thẻ để xem đáp án"}
      className={cn("flip block w-full text-left", flipped && "flipped", className)}
    >
      <div className={cn("flip-inner relative", minH)}>
        <div className={cn("flip-face absolute inset-0 flex flex-col rounded-2xl border-2 border-stroke bg-surface p-6 shadow-[var(--shadow-pop)]")}>
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Câu hỏi</span>
          <p className="my-auto py-4 text-center font-display text-xl font-semibold leading-snug text-headline">{front}</p>
          <span className="flex items-center justify-center gap-1 text-xs text-muted">
            <RotateCw className="h-3 w-3" /> Tự nhớ trước, rồi bấm để lật
          </span>
        </div>
        <div className="flip-face flip-back absolute inset-0 flex flex-col rounded-2xl border-2 border-stroke bg-secondary p-6 shadow-[var(--shadow-pop)]">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Đáp án</span>
          <p className="my-auto whitespace-pre-line py-4 text-center text-lg leading-relaxed text-headline">{back}</p>
        </div>
      </div>
    </button>
  );
}
