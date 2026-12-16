"use client";

import { Check } from "lucide-react";
import type { JourneyChapterSummary } from "@/lib/journey";
import { cn } from "@/lib/utils";

export function ChapterSelector({ chapters, active, onSelect }: { chapters: JourneyChapterSummary[]; active: number; onSelect: (index: number) => void }) {
  if (chapters.length < 2) return null;
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Chọn chương">
      {chapters.map((c) => {
        const done = c.done === c.total;
        const sel = c.index === active;
        return (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={sel}
            onClick={() => onSelect(c.index)}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors",
              sel ? "border-lavender-ink bg-lavender-soft text-lavender-ink" : "border-line bg-surface text-paragraph hover:border-lavender hover:text-headline",
            )}
          >
            <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold", done ? "bg-mint text-mint-ink" : "bg-surface-2 text-muted")}>
              {done ? <Check className="h-3 w-3" aria-hidden /> : c.index + 1}
            </span>
            <span className="max-w-[14rem] truncate">{c.title}</span>
            <span className="text-xs tabular-nums text-muted">
              {c.done}/{c.total}
            </span>
          </button>
        );
      })}
    </div>
  );
}
