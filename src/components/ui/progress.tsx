import { cn } from "@/lib/utils";

interface ProgressProps {
  value: number; // 0-100
  className?: string;
  barClassName?: string;
  size?: "sm" | "md" | "lg";
  label?: string;
}

export function Progress({ value, className, barClassName, size = "md", label }: ProgressProps) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const h = size === "sm" ? "h-1.5" : size === "lg" ? "h-4" : "h-2.5";
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? "Tiến độ"}
      aria-valuetext={`${v}%`}
      className={cn("w-full overflow-hidden rounded-full bg-lavender-soft", h, className)}
    >
      <div className={cn("h-full rounded-full bg-lavender-ink transition-[width] duration-700 ease-[var(--ease-out)]", v >= 100 && "bg-state-completed", barClassName)} style={{ width: `${v}%` }} />
    </div>
  );
}

/** Vòng tiến độ SVG */
export function ProgressRing({ value, size = 64, stroke = 7, children, className, color = "var(--lavender-ink)", track = "var(--lavender-soft)" }: { value: number; size?: number; stroke?: number; children?: React.ReactNode; className?: string; color?: string; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}
