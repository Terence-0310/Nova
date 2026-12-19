"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, monthCells, monthOf, WEEK_HEAD, type YearMonth } from "@/lib/calendar";
import { shiftDayKey, weekdayOf } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface CalendarDay {
  minutes: number;
  cards: number;
  sections: number;
}
/** Việc đã xếp giờ trong ngày (từ Lịch & công việc — cùng nguồn PlannerTask). */
export interface CalendarItem {
  id: number;
  title: string;
  /** "HH:mm–HH:mm" giờ Việt Nam. */
  time: string;
  study: boolean;
  done: boolean;
}

interface Props {
  today: string;
  /** Ngày có hoạt động học thật (StreakRecord). */
  days: Record<string, CalendarDay>;
  /** Việc đã xếp giờ theo ngày (lịch thật của người dùng). */
  scheduled: Record<string, CalendarItem[]>;
  goalMinutes: number;
  /** Ngày lỡ học có Khiên chuỗi: "used" = đã được che, "pending" = sẽ được che nếu học hôm nay. */
  shielded?: Record<string, "used" | "pending">;
}

const dm = (key: string) => `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`;

/**
 * Lịch tháng: chấm mint = ngày có học thật, chấm sky = ngày có việc trên lịch (Lịch & công việc).
 * Chọn ngày: ô highlight dùng chung trượt bằng transform (vị trí tính từ chỉ số ô, không đo DOM).
 * Bàn phím: ←/→ ±1 ngày, ↑/↓ ±1 tuần, Home/End đầu/cuối tuần, PageUp/PageDown đổi tháng.
 */
export function LearningCalendar({ today, days, scheduled, goalMinutes, shielded = {} }: Props) {
  const [view, setView] = useState<YearMonth>(() => monthOf(today));
  const [selected, setSelected] = useState(today);
  const [dir, setDir] = useState<-1 | 0 | 1>(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const cells = monthCells(view);
  const selIndex = cells.indexOf(selected);
  const viewKey = `${view.year}-${view.month}`;

  const go = (delta: -1 | 1) => {
    setDir(delta);
    setView((v) => addMonths(v, delta));
  };

  /** Chọn ngày; nếu ngày nằm ở tháng khác thì chuyển tháng theo, rồi đưa focus tới ô đó. */
  const select = (key: string, focus = false) => {
    const target = monthOf(key);
    if (target.year !== view.year || target.month !== view.month) {
      setDir(target.year * 12 + target.month > view.year * 12 + view.month ? 1 : -1);
      setView(target);
    }
    setSelected(key);
    if (focus) requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${key}"]`)?.focus());
  };

  const onKey = (e: React.KeyboardEvent) => {
    const col = (weekdayOf(selected) + 6) % 7;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -col, End: 6 - col };
    if (e.key in step) {
      e.preventDefault();
      select(shiftDayKey(selected, step[e.key]), true);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const ym = addMonths(monthOf(selected), e.key === "PageUp" ? -1 : 1);
      const last = new Date(Date.UTC(ym.year, ym.month + 1, 0)).getUTCDate();
      const day = Math.min(Number(selected.slice(8)), last);
      select(`${ym.year}-${String(ym.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`, true);
    }
  };

  const info = days[selected];
  const items = scheduled[selected] ?? [];
  const isPast = selected < today;

  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => go(-1)} aria-label="Tháng trước" className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-headline hover:bg-brand-soft">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <p className="font-display text-[15px] font-bold text-headline" aria-live="polite">
          Tháng {view.month + 1}, {view.year}
        </p>
        <button type="button" onClick={() => go(1)} aria-label="Tháng sau" className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-headline hover:bg-brand-soft">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold text-muted" aria-hidden>
        {WEEK_HEAD.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div
        key={viewKey}
        ref={gridRef}
        role="group"
        aria-label={`Lịch tháng ${view.month + 1} năm ${view.year}`}
        onKeyDown={onKey}
        className={cn("relative mt-1 grid grid-cols-7", dir === 1 && "animate-cal-next", dir === -1 && "animate-cal-prev")}
      >
        {selIndex >= 0 && (
          <span
            aria-hidden
            data-cal-indicator
            className="pointer-events-none absolute left-0 top-0 h-10 p-0.5 transition-transform duration-[var(--dur-interaction)] ease-[var(--ease-soft)]"
            style={{ width: `${100 / 7}%`, transform: `translate3d(${(selIndex % 7) * 100}%, ${Math.floor(selIndex / 7) * 100}%, 0)` }}
          >
            <span className="block h-full w-full rounded-xl border border-brand-strong bg-brand" />
          </span>
        )}
        {cells.map((key, i) => {
          if (!key) return <span key={`e${i}`} className="h-10" />;
          const studied = !!days[key];
          const planned = (scheduled[key]?.length ?? 0) > 0;
          const isToday = key === today;
          const on = key === selected;
          const shield = !studied ? shielded[key] : undefined;
          const desc = [studied ? `có học ${days[key].minutes} phút` : shield ? "được khiên chuỗi giữ chuỗi" : "", planned ? `${scheduled[key].length} việc trên lịch` : ""].filter(Boolean).join(", ");
          return (
            <button
              key={key}
              type="button"
              data-day={key}
              tabIndex={on || (selIndex < 0 && key.endsWith("-01")) ? 0 : -1}
              aria-pressed={on}
              aria-label={`Ngày ${Number(key.slice(8))} tháng ${view.month + 1}${isToday ? " (hôm nay)" : ""}${desc ? `, ${desc}` : ""}`}
              onClick={() => select(key)}
              className={cn("relative flex h-10 flex-col items-center justify-center rounded-xl text-[13px] tabular-nums transition-colors duration-[var(--dur-fast)]", on ? "font-bold text-brand-ink" : "text-headline hover:bg-surface-2", isToday && "font-extrabold")}
            >
              <span className={cn(isToday && !on && "underline decoration-2 underline-offset-4")}>{Number(key.slice(8))}</span>
              {(studied || shield || planned) && <span aria-hidden className={cn("absolute bottom-1 h-1 w-1 rounded-full", studied ? "bg-state-completed" : shield ? "bg-reward-text" : "bg-brand-strong")} />}
            </button>
          );
        })}
      </div>

      {/* Chi tiết ngày đang chọn — đổi nội dung có fade nhẹ */}
      <div key={selected} aria-live="polite" className="mt-3 animate-fade-up border-t border-line pt-3 text-xs text-paragraph">
        <p className="flex items-center gap-1.5 font-semibold text-headline">
          <CalendarDays className="h-3.5 w-3.5 text-brand-ink" aria-hidden />
          {dm(selected)}
          {selected === today ? " · Hôm nay" : ""}
          {selected !== today && (
            <button type="button" onClick={() => select(today, true)} className="ml-auto font-semibold text-brand-ink hover:underline">
              Về hôm nay
            </button>
          )}
        </p>
        {!info && shielded[selected] ? (
          <p className="mt-1">
            {shielded[selected] === "used" ? "Lỡ học — Khiên chuỗi đã giữ chuỗi cho ngày này." : "Lỡ học — Khiên chuỗi sẽ giữ chuỗi nếu bạn học hôm nay."}
          </p>
        ) : info ? (
          <p className="mt-1">
            {/* Chỉ liệt kê phần có số liệu (ngày chỉ ôn thẻ thì không ghi "0 phút") */}
            Đã học: {[info.minutes && `${info.minutes} phút`, info.sections && `${info.sections} phần bài`, info.cards && `${info.cards} thẻ đã ôn`].filter(Boolean).join(" · ") || "có hoạt động học"}
            {selected === today && info.minutes < goalMinutes ? ` · mục tiêu ${goalMinutes} phút` : ""}
          </p>
        ) : isPast ? (
          <p className="mt-1">Không có hoạt động học</p>
        ) : (
          <p className="mt-1">{selected === today ? `Chưa học hôm nay · mục tiêu ${goalMinutes} phút` : "Chưa có hoạt động học"}</p>
        )}
        {items.length > 0 ? (
          <ul className="mt-2 space-y-1" aria-label="Việc trên lịch">
            {items.slice(0, 4).map((it) => (
              <li key={it.id} className="flex items-center gap-2">
                <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", it.study ? "bg-brand-ink" : "bg-muted")} />
                <span className="shrink-0 tabular-nums text-muted">{it.time}</span>
                <span className={cn("min-w-0 flex-1 truncate font-medium text-headline", it.done && "text-muted line-through")}>{it.title}</span>
              </li>
            ))}
            <li>
              <Link href={`/planner?view=day&day=${selected}`} className="font-semibold text-brand-ink hover:underline">
                {items.length > 4 ? `Xem cả ${items.length} việc` : "Mở ngày này trên lịch"}
              </Link>
            </li>
          </ul>
        ) : (
          selected >= today && (
            <Link href={`/planner?view=day&day=${selected}`} className="mt-1 inline-block font-semibold text-brand-ink hover:underline">
              Lên lịch một bước nhỏ
            </Link>
          )
        )}
      </div>
    </div>
  );
}
