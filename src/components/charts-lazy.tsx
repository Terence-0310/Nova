"use client";

import dynamic from "next/dynamic";

/**
 * Recharts (~135 kB) chỉ tải sau khi trang đã hiện: biểu đồ đo kích thước bằng ResponsiveContainer nên vốn không
 * render được ở server. Khung giữ chỗ cùng chiều cao → không xô lệch bố cục (CLS) khi biểu đồ xuất hiện.
 */
const box = (height: number, label: string) =>
  function ChartPlaceholder() {
    return <div style={{ height }} className="animate-pulse rounded-xl bg-surface-2" role="img" aria-label={label} />;
  };

export const MinutesBarChart = dynamic(() => import("./charts").then((m) => m.MinutesBarChart), {
  ssr: false,
  loading: box(220, "Đang tải biểu đồ số phút học"),
});

export const ScoreLineChart = dynamic(() => import("./charts").then((m) => m.ScoreLineChart), {
  ssr: false,
  loading: box(220, "Đang tải biểu đồ điểm kiểm tra"),
});
