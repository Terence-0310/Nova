import { BookOpen, Check, Crown, Flag, Lock, Play, RotateCcw, Star, type LucideIcon } from "lucide-react";
import type { JourneyNode, JourneyNodeState } from "@/lib/journey";

/**
 * Mỗi trạng thái có MÀU + BIỂU TƯỢNG + KIỂU VIỀN riêng → màu không bao giờ là tín hiệu duy nhất.
 */
export const STATE_STYLE: Record<JourneyNodeState, { disc: string; ring: string; chip: string }> = {
  COMPLETED: { disc: "bg-mint text-mint-ink border-2 border-state-completed", ring: "text-state-completed", chip: "bg-mint text-mint-ink" },
  // Thành thạo: nền mint đậm + viền vàng + ngôi sao — khác "hoàn thành" cả màu, viền lẫn biểu tượng
  MASTERED: { disc: "bg-state-completed text-white border-[3px] border-reward", ring: "text-state-completed", chip: "bg-mint text-mint-ink" },
  CURRENT: { disc: "bg-brand text-brand-ink border-[3px] border-brand-ink", ring: "text-brand-ink", chip: "bg-brand text-brand-ink" },
  AVAILABLE: { disc: "bg-surface text-brand-ink border-2 border-brand-strong", ring: "text-brand-ink", chip: "bg-brand-soft text-brand-ink" },
  LOCKED: { disc: "bg-state-locked-soft text-muted border-2 border-dashed border-state-locked", ring: "text-state-locked", chip: "bg-state-locked-soft text-muted" },
  REVIEW_DUE: { disc: "bg-peach text-peach-ink border-2 border-peach-ink/40", ring: "text-peach-ink", chip: "bg-peach text-peach-ink" },
  BOSS: { disc: "bg-reward text-reward-ink border-2 border-reward-text/60", ring: "text-reward-text", chip: "bg-reward text-reward-ink" },
};

export function nodeIcon(n: Pick<JourneyNode, "kind" | "state" | "status" | "final">): LucideIcon {
  if (n.kind === "milestone") return n.final ? Crown : Flag;
  switch (n.state) {
    case "MASTERED":
      return Star;
    case "COMPLETED":
      return Check;
    case "CURRENT":
      return BookOpen;
    case "REVIEW_DUE":
      return RotateCcw;
    case "LOCKED":
      return Lock;
    default:
      return Play; // AVAILABLE: sẵn sàng bắt đầu
  }
}
