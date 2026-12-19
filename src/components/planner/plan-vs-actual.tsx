"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { PlanVsActual } from "@/lib/planner-today";

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const label = (day: string) => `${WEEKDAY[new Date(day + "T00:00:00Z").getUTCDay()]} ${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;

/**
 * Dự kiến và thực tế theo ngày, cùng một trục phút.
 * - "Học thật" (chuỗi dữ liệu chính): cột xanh đặc — từ hoạt động học thật (StreakRecord).
 * - "Đã xếp lịch học" (mốc tham chiếu): khung viền nét đứt — từ việc học đã xếp giờ.
 * Màu cột đã kiểm bằng validator dataviz (#257de0 sáng / #338ced tối, ≥3:1 trên nền thẻ).
 * Có tooltip khi rê chuột/focus và dạng bảng cho trình đọc màn hình hoặc khi cần số chính xác.
 */
export function PlanVsActualChart({ data, goalMinutes }: { data: PlanVsActual; goalMinutes?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, goalMinutes ?? 0, ...data.days.flatMap((d) => [d.plannedStudy, d.actualStudy]));
  const h = (m: number) => `${(m / max) * 100}%`;
  const active = hover === null ? null : data.days[hover];

  return (
    <div className="[--viz-actual:#257de0] dark:[--viz-actual:#338ced]" data-testid="plan-vs-actual">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-paragraph">
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-[3px] bg-[var(--viz-actual)]" /> Học thật</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-[3px] border-2 border-dashed border-muted" /> Đã xếp lịch học</span>
        {goalMinutes ? <span className="flex items-center gap-1.5"><span aria-hidden className="h-0 w-3 border-t-2 border-dotted border-muted" /> Mục tiêu {goalMinutes} phút</span> : null}
      </div>

      <p className="mt-2 h-5 truncate text-xs tabular-nums text-headline" aria-live="polite">
        {active ? `${label(active.day)} · học thật ${active.actualStudy} phút · đã xếp ${active.plannedStudy} phút · xong ${active.done}/${active.scheduled} việc` : <span className="text-muted">Rê chuột hoặc chọn một ngày để xem số liệu</span>}
      </p>

      <div className="relative mt-1 h-32" aria-hidden>
        {goalMinutes ? <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dotted border-muted/70" style={{ bottom: h(goalMinutes) }} /> : null}
        <div className="absolute inset-0 grid gap-1" style={{ gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))` }}>
          {data.days.map((d, i) => (
            <div key={d.day} className={cn("flex items-end justify-center gap-[2px] rounded-md px-0.5", hover === i && "bg-surface-2")}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <span className="w-full max-w-4 rounded-t-[4px] border-2 border-b-0 border-dashed border-muted" style={{ height: d.plannedStudy ? h(d.plannedStudy) : 0, borderWidth: d.plannedStudy ? undefined : 0 }} />
              <span className="w-full max-w-4 rounded-t-[4px] bg-[var(--viz-actual)]" style={{ height: d.actualStudy ? h(d.actualStudy) : 0 }} />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 grid gap-1 border-t border-line pt-1" style={{ gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))` }}>
        {data.days.map((d, i) => (
          <button key={d.day} type="button" onFocus={() => setHover(i)} onBlur={() => setHover(null)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            aria-label={`${label(d.day)}: học thật ${d.actualStudy} phút, đã xếp lịch học ${d.plannedStudy} phút, xong ${d.done} trên ${d.scheduled} việc`}
            className="truncate rounded text-center text-[11px] tabular-nums text-muted focus-visible:outline-2 focus-visible:outline-ring">
            {label(d.day).split(" ")[0]}
          </button>
        ))}
      </div>

      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-semibold text-brand-ink">Xem dạng bảng</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-muted"><tr><th className="py-1 pr-2 font-medium">Ngày</th><th className="px-2 font-medium">Học thật</th><th className="px-2 font-medium">Đã xếp lịch học</th><th className="px-2 font-medium">Mọi việc đã xếp</th><th className="pl-2 font-medium">Việc xong</th></tr></thead>
            <tbody className="text-headline">
              {data.days.map((d) => (
                <tr key={d.day} className="border-t border-line"><td className="py-1 pr-2">{label(d.day)}</td><td className="px-2">{d.actualStudy} phút</td><td className="px-2">{d.plannedStudy} phút</td><td className="px-2">{d.plannedAll} phút</td><td className="pl-2">{d.done}/{d.scheduled}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Ba nhóm số tách bạch: Dự kiến · Thực tế · Kết quả. */
export function PlanVsActualSummary({ data, overdue, onTimeRate }: { data: PlanVsActual; overdue: number; onTimeRate: number | null }) {
  const groups = [
    { title: "Dự kiến", hint: "Thời gian đã xếp lịch", rows: [["Việc học", `${data.plannedStudy} phút`], ["Mọi việc", `${data.plannedAll} phút`], ["Chưa xếp giờ", data.unscheduledCount ? `${data.unscheduledCount} việc${data.unscheduledEstimate ? ` · ~${data.unscheduledEstimate} phút` : ""}` : "0"]] },
    { title: "Thực tế", hint: "Từ bài học, quiz, flashcards, tập trung", rows: [["Phút học thật", `${data.actualStudy} phút`], ["So với lịch học", data.plannedStudy ? `${Math.round((data.actualStudy / data.plannedStudy) * 100)}%` : "—"]] },
    { title: "Kết quả", hint: "Việc đã xếp trong khoảng này", rows: [["Đã xong", `${data.done}/${data.scheduled}`], ["Quá hạn", String(overdue)], ["Xong đúng hạn", onTimeRate === null ? "—" : `${onTimeRate}%`]] },
  ] as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3" data-testid="plan-summary">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title} className="rounded-xl border border-line bg-surface p-3">
          <p className="text-sm font-bold text-headline">{g.title}</p>
          <p className="text-[11px] text-muted">{g.hint}</p>
          <dl className="mt-2 space-y-1 text-sm">
            {g.rows.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-2"><dt className="text-paragraph">{k}</dt><dd className="font-semibold tabular-nums text-headline">{v}</dd></div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
