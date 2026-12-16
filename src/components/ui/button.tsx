import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Nút NOVA Sky Blue: CTA chính màu ocean (#234A76), nhấn mạnh phần thưởng bằng Nova Yellow (variant "reward").
 * Không dùng bóng cứng; trạng thái nhấn chỉ dịch 1px để tránh layout shift.
 */
export const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-[background-color,color,box-shadow,transform] duration-[var(--duration-base)] ease-[var(--ease-out)] disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-ink shadow-[0_6px_16px_-8px_rgba(29,48,72,0.45)] hover:bg-primary-hover",
        reward: "bg-reward text-reward-ink shadow-[0_6px_16px_-8px_rgba(190,150,20,0.6)] hover:brightness-[1.03]",
        secondary: "bg-brand-soft text-brand-ink hover:bg-brand",
        outline: "border border-line bg-surface text-headline hover:border-stroke hover:bg-brand-soft",
        ghost: "text-headline hover:bg-brand-soft",
        dark: "bg-primary text-primary-ink hover:bg-primary-hover",
        danger: "bg-danger-soft text-danger border border-danger/30 hover:bg-danger hover:text-white",
        link: "text-brand-ink underline-offset-4 hover:underline px-0",
      },
      size: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10",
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
