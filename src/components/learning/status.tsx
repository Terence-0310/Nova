import { CheckCircle2, Circle, CircleDot, RotateCcw, Star } from "lucide-react";
import { STATUS_META, type LessonStatus } from "@/lib/progress-logic";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function StatusIcon({ status, className }: { status: LessonStatus; className?: string }) {
  const base = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2";
  switch (status) {
    case "MASTERED":
      return <span className={cn(base, "border-lavender-ink bg-lavender text-lavender-ink", className)}><Star className="h-4 w-4 fill-current" /></span>;
    case "PASSED":
      return <span className={cn(base, "border-state-completed bg-mint text-mint-ink", className)}><CheckCircle2 className="h-4 w-4" /></span>;
    case "NEEDS_REVIEW":
      return <span className={cn(base, "border-peach-ink/50 bg-peach text-peach-ink", className)}><RotateCcw className="h-4 w-4" /></span>;
    case "IN_PROGRESS":
      return <span className={cn(base, "border-accent-ink/30 bg-accent text-accent-ink", className)}><CircleDot className="h-4 w-4" /></span>;
    default:
      return <span className={cn(base, "border-line bg-surface text-muted", className)}><Circle className="h-4 w-4" /></span>;
  }
}

export function StatusBadge({ status }: { status: LessonStatus }) {
  return <Badge tone={STATUS_META[status].tone as never}>{STATUS_META[status].label}</Badge>;
}

export function StatusLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-paragraph">
      {(Object.keys(STATUS_META) as LessonStatus[]).map((s) => (
        <span key={s} className="flex items-center gap-1.5">
          <StatusIcon status={s} className="h-5 w-5 border [&_svg]:h-3 [&_svg]:w-3" /> {STATUS_META[s].label}
        </span>
      ))}
    </div>
  );
}

export const DIFFICULTY_LABEL: Record<string, string> = { EASY: "Dễ", MEDIUM: "Vừa", HARD: "Thử thách" };
