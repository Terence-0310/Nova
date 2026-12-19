"use client";

import { shapeFor, type Shape } from "@/lib/nav-shape";
import { useSlowNavigation } from "./navigation-progress";

const Bar = ({ className, style }: { className: string; style?: React.CSSProperties }) => <div style={style} className={`rounded-lg bg-surface-2 ${className}`} />;
const Box = ({ className = "", children }: { className?: string; children?: React.ReactNode }) => (
  <div className={`rounded-2xl border border-line bg-surface p-5 ${className}`}>{children}</div>
);

function Header() {
  return (
    <div className="space-y-3">
      <Bar className="h-8 w-64 max-w-[70%]" />
      <Bar className="h-4 w-96 max-w-[90%]" />
    </div>
  );
}

function Body({ shape }: { shape: Shape }) {
  switch (shape) {
    case "dashboard":
      return (
        <>
          <Box className="h-40" />
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Box key={i} className="h-24">
                <Bar className="h-3 w-1/2" />
                <Bar className="mt-3 h-6 w-1/3" />
              </Box>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <Box className="h-72" />
            <Box className="h-72" />
          </div>
        </>
      );
    case "grid":
      return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Box key={i} className="h-44">
              <Bar className="h-10 w-10 rounded-xl" />
              <Bar className="mt-4 h-4 w-3/4" />
              <Bar className="mt-2 h-3 w-full" />
              <Bar className="mt-6 h-2 w-full rounded-full" />
            </Box>
          ))}
        </div>
      );
    case "reading":
      return (
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <Bar className="h-2 w-full rounded-full" />
          <Box className="space-y-3">
            {[100, 92, 96, 70, 88, 60].map((w, i) => (
              <Bar key={i} className="h-3.5" style={{ width: `${w}%` }} />
            ))}
          </Box>
          <Box className="h-40" />
        </div>
      );
    case "planner":
      return (
        <>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Bar key={i} className="h-9 w-24 rounded-xl" />
            ))}
          </div>
          <Box className="h-[28rem]" />
        </>
      );
    default:
      return (
        <Box className="space-y-4">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Bar className="h-9 w-9 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bar className="h-3.5 w-2/3" />
                <Bar className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </Box>
      );
  }
}

/**
 * Phủ lên vùng nội dung (<main> có `relative`) khi trang đích tải chậm hơn SKELETON_AFTER_MS.
 * Nền đặc để không lộ trang cũ phía dưới; sidebar và thanh dưới nằm ngoài <main> nên giữ nguyên.
 */
export function NavSkeleton() {
  const target = useSlowNavigation();
  if (!target) return null;
  const shape = shapeFor(target);
  return (
    <div data-loading={shape} role="status" aria-live="polite" className="absolute inset-0 z-10 overflow-hidden bg-bg px-4 pt-6 sm:px-6 lg:px-8">
      <span className="sr-only">Đang tải trang…</span>
      <div aria-hidden className="nav-skeleton mx-auto max-w-[1440px] space-y-6">
        <Header />
        <Body shape={shape} />
      </div>
    </div>
  );
}
