import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Biểu trưng thương hiệu (sóng + dấu chân), lấy từ bộ nhận diện TERENCE.
 * viewBox được cắt sát nét vẽ và căn giữa (nét gốc lệch lên trên trong khung 512),
 * nên logo đứng đúng tâm ở mọi kích thước. Dấu chân dùng currentColor (token headline) để đổi màu
 * theo giao diện sáng/tối; id gradient lấy từ useId để nhiều logo trên cùng trang
 * không đè nhau.
 */
export const LOGO_VIEWBOX = "28 7 456 456";

export function LogoMark({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const g = (n: number) => `nova-logo-${id}-${n}`;
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 text-headline", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path d="M256 48C370.4 48 464 141.6 464 256C464 322.4 434 382 388 422" stroke={`url(#${g(1)})`} strokeWidth="28" strokeLinecap="round" />
      <path d="M124 422C78 382 48 322.4 48 256C48 141.6 141.6 48 256 48" stroke={`url(#${g(2)})`} strokeWidth="28" strokeLinecap="round" />
      <path d="M160 290C160 290 200 230 256 230C312 230 340 270 360 290C380 310 400 310 400 290" stroke={`url(#${g(3)})`} strokeWidth="24" strokeLinecap="round" />
      <path d="M120 310C120 310 160 260 210 280C260 300 280 340 340 340" stroke={`url(#${g(4)})`} strokeWidth="20" strokeLinecap="round" />
      <path d="M200 320C200 320 180 280 210 260C240 240 260 270 250 290C240 310 220 310 220 300" stroke={`url(#${g(5)})`} strokeWidth="18" strokeLinecap="round" />
      <g fill="currentColor">
        <circle cx="175" cy="105" r="14" />
        <circle cx="155" cy="130" r="10" />
        <circle cx="200" cy="130" r="10" />
        <ellipse cx="178" cy="148" rx="16" ry="12" />
      </g>
      <defs>
        <linearGradient id={g(1)} x1="256" y1="48" x2="464" y2="256" gradientUnits="userSpaceOnUse"><stop stopColor="#1E90FF" /><stop offset="1" stopColor="#0066CC" /></linearGradient>
        <linearGradient id={g(2)} x1="48" y1="256" x2="256" y2="48" gradientUnits="userSpaceOnUse"><stop stopColor="#0077DD" /><stop offset="1" stopColor="#3BA3FF" /></linearGradient>
        <linearGradient id={g(3)} x1="160" y1="230" x2="400" y2="310" gradientUnits="userSpaceOnUse"><stop stopColor="#0066CC" /><stop offset="1" stopColor="#004E99" /></linearGradient>
        <linearGradient id={g(4)} x1="120" y1="280" x2="340" y2="340" gradientUnits="userSpaceOnUse"><stop stopColor="#55B9FF" /><stop offset="1" stopColor="#0077DD" /></linearGradient>
        <linearGradient id={g(5)} x1="180" y1="260" x2="260" y2="320" gradientUnits="userSpaceOnUse"><stop stopColor="#3BA3FF" /><stop offset="1" stopColor="#0066CC" /></linearGradient>
      </defs>
    </svg>
  );
}

/** Ô logo dùng ở header/sidebar: nền surface, logo chiếm ~72% để có khoảng thở đều 4 cạnh. */
export function LogoBadge({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const box = { sm: "h-8 w-8 rounded-lg", md: "h-9 w-9 rounded-xl", lg: "h-10 w-10 rounded-xl" }[size];
  return (
    <span className={cn("flex shrink-0 items-center justify-center bg-surface shadow-[var(--shadow-card)]", box, className)}>
      <LogoMark className="h-[72%] w-[72%]" />
    </span>
  );
}
