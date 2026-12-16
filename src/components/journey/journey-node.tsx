"use client";

import { forwardRef } from "react";
import { STATE_LABEL, type JourneyNode as Node } from "@/lib/journey";
import { cn } from "@/lib/utils";
import { NodeProgressRing } from "./node-progress-ring";
import { STATE_STYLE, nodeIcon } from "./node-visual";

interface Props {
  node: Node;
  /** Vị trí trong chuỗi (thứ tự xuất hiện). */
  index: number;
  /** Số thứ tự bài trong module (chỉ bài học). */
  number?: number;
  size: number;
  x: number;
  y: number;
  labelWidth: number;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}

export const JourneyNode = forwardRef<HTMLButtonElement, Props>(function JourneyNode({ node, index, number, size, x, y, labelWidth, selected, onSelect, onKeyDown }, ref) {
  const style = STATE_STYLE[node.state];
  const I = nodeIcon(node);
  const big = node.kind === "milestone" && node.final;
  const disc = big ? size : node.kind === "milestone" ? size - 10 : size - 12;
  const ring = disc + 12;
  const label =
    node.kind === "lesson"
      ? `Bài ${number}: ${node.title}. ${STATE_LABEL[node.state]}${node.progress > 0 && node.progress < 100 ? `, ${node.progress}%` : ""}`
      : `${node.title}. ${node.done}/${node.total} bài đã xong. ${node.state === "COMPLETED" ? "Đã đạt" : "Chưa đạt"}`;

  return (
    <div className="rise absolute" style={{ left: x, top: y, width: 0, height: 0, "--i": index } as React.CSSProperties}>
      {node.state === "CURRENT" && (
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-bold text-primary-ink shadow-[var(--shadow-pop)]" style={{ top: -ring / 2 - 26 }} aria-hidden>
          Bạn đang ở đây
        </span>
      )}
      <button
        ref={ref}
        type="button"
        data-node={node.key}
        aria-label={label}
        aria-pressed={selected}
        onClick={onSelect}
        onKeyDown={onKeyDown}
        className={cn("group absolute flex items-center justify-center rounded-full outline-offset-4 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:-translate-y-0.5", style.ring)}
        style={{ width: ring, height: ring, left: -ring / 2, top: -ring / 2 }}
      >
        {node.state === "CURRENT" && <span aria-hidden className="absolute inset-0 rounded-full bg-brand/60 animate-node-pulse" />}
        <NodeProgressRing size={ring} value={node.progress} stroke={4} className="absolute inset-0" />
        <span
          className={cn(
            "relative flex items-center justify-center rounded-full shadow-[var(--shadow-card)] transition-shadow",
            style.disc,
            selected && "ring-4 ring-brand ring-offset-2 ring-offset-surface",
          )}
          style={{ width: disc, height: disc }}
        >
          <I className={big ? "h-7 w-7" : "h-6 w-6"} aria-hidden strokeWidth={2.2} />
        </span>
      </button>
      <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ width: labelWidth, left: -labelWidth / 2, top: ring / 2 + 6 }} aria-hidden>
        {node.kind === "lesson" && <p className="rounded bg-surface px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Bài {number}</p>}
        <p className={cn("line-clamp-2 rounded-md bg-surface/95 px-1.5 text-[13px] font-semibold leading-snug", node.state === "LOCKED" ? "text-muted" : "text-headline")}>{node.title}</p>
      </div>
    </div>
  );
});
