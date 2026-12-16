import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3", {
  variants: {
    tone: {
      muted: "bg-line/70 text-muted",
      yellow: "bg-accent text-accent-ink",
      soft: "bg-accent-soft text-headline",
      teal: "bg-tertiary text-[#272343]",
      mint: "bg-secondary text-headline",
      navy: "bg-headline text-bg",
      warn: "bg-[#ffe9d6] text-[#8a4b12] dark:bg-[#4a3220] dark:text-[#ffcf9e]",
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
