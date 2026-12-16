import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Badge dùng cặp token pastel + "-ink" để chữ luôn đủ tương phản ở cả sáng/tối. */
const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0", {
  variants: {
    tone: {
      muted: "bg-state-locked-soft text-muted",
      yellow: "bg-reward text-reward-ink",
      soft: "bg-reward-soft text-headline",
      teal: "bg-mint text-mint-ink",
      mint: "bg-mint-soft text-mint-ink",
      brand: "bg-brand-soft text-brand-ink",
      ocean: "bg-ocean-soft text-ocean-ink",
      reward: "bg-reward-soft text-reward-text",
      navy: "bg-primary text-primary-ink",
      warn: "bg-peach text-peach-ink",
      danger: "bg-danger-soft text-danger",
      outline: "border border-line text-paragraph",
    },
  },
  defaultVariants: { tone: "muted" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
