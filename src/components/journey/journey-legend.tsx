import { STATE_LABEL, type JourneyNodeState } from "@/lib/journey";
import { cn } from "@/lib/utils";
import { STATE_STYLE, nodeIcon } from "./node-visual";

const ORDER: JourneyNodeState[] = ["MASTERED", "COMPLETED", "CURRENT", "AVAILABLE", "REVIEW_DUE", "LOCKED", "BOSS"];

export function JourneyLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-2 text-xs text-paragraph", className)} aria-label="Chú giải trạng thái">
      {ORDER.map((s) => {
        const I = nodeIcon({ kind: s === "BOSS" ? "milestone" : "lesson", state: s, final: s === "BOSS" });
        return (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cn("flex h-6 w-6 items-center justify-center rounded-full", STATE_STYLE[s].disc, "border")}>
              <I className="h-3.5 w-3.5" aria-hidden />
            </span>
            {STATE_LABEL[s]}
          </li>
        );
      })}
    </ul>
  );
}
