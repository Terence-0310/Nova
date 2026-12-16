import { BookOpen, Check, Crown, Flag, Lock, Play, RotateCcw, Star, type LucideIcon } from "lucide-react";
import type { JourneyNode, JourneyNodeState } from "@/lib/journey";

/**
 * Mỗi trạng thái có MÀU + BIỂU TƯỢNG + KIỂU VIỀN riêng → màu không bao giờ là tín hiệu duy nhất.
 */
export const STATE_STYLE: Record<JourneyNodeState, { disc: string; ring: string; chip: string }> = {
  COMPLETED: { disc: "bg-mint text-mint-ink border-2 border-state-completed", ring: "text-state-completed", chip: "bg-mint text-mint-ink" },
  CURRENT: { disc: "bg-lavender-ink text-primary-ink border-2 border-lavender-ink", ring: "text-lavender-ink", chip: "bg-lavender-ink text-primary-ink" },
  AVAILABLE: { disc: "bg-surface text-lavender-ink border-2 border-lavender", ring: "text-lavender-ink", chip: "bg-lavender-soft text-lavender-ink" },
  LOCKED: { disc: "bg-state-locked-soft text-muted border-2 border-dashed border-state-locked", ring: "text-state-locked", chip: "bg-state-locked-soft text-muted" },
  REVIEW_DUE: { disc: "bg-peach text-peach-ink border-2 border-peach-ink/40", ring: "text-peach-ink", chip: "bg-peach text-peach-ink" },
  BOSS: { disc: "bg-accent text-accent-ink border-2 border-accent-ink/25", ring: "text-accent-ink", chip: "bg-accent text-accent-ink" },
};

export function nodeIcon(n: Pick<JourneyNode, "kind" | "state" | "status" | "final">): LucideIcon {
  if (n.kind === "milestone") return n.final ? Crown : Flag;
  switch (n.state) {
    case "COMPLETED":
      return n.status === "MASTERED" ? Star : Check;
    case "CURRENT":
      return Play;
    case "REVIEW_DUE":
      return RotateCcw;
    case "LOCKED":
      return Lock;
    default:
      return BookOpen;
  }
}
