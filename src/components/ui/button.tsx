import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all disabled:pointer-events-none disabled:opacity-50 active:translate-y-px [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-ink border-2 border-stroke shadow-[3px_3px_0_0_var(--stroke)] hover:shadow-[1px_1px_0_0_var(--stroke)] hover:translate-x-[2px] hover:translate-y-[2px]",
        secondary: "bg-secondary text-headline border border-tertiary hover:bg-tertiary",
        outline: "border-2 border-stroke/80 text-headline bg-surface hover:bg-secondary",
        ghost: "text-headline hover:bg-secondary",
        dark: "bg-headline text-bg hover:opacity-90 dark:bg-accent dark:text-accent-ink",
        danger: "bg-danger-soft text-danger border border-danger/30 hover:bg-danger hover:text-white",
        link: "text-headline underline-offset-4 hover:underline px-0",
      },
      size: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
));
Button.displayName = "Button";
