"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Bell, Repeat, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { checklistProgress, intervalOnDay, localDateTime, minuteOfDay, plannerDay, snapDelta, type PlannerTaskDto } from "@/lib/planner";
import type { Suggestion } from "@/lib/smart-planner";
import { nextUp } from "@/lib/planner-today";
import { KIND_TONE, hm } from "./ui";

const PX = 1; // 1px = 1 phút → 60px mỗi giờ
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const WEEKDAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

type Drag = { id: number; mode: "move" | "resize"; x: number; y: number; colWidth: number; delta: number; dayDelta: number; moved: boolean };

/** Xếp làn cho các khối chồng nhau trong một cột (hiếm: máy chủ đã chặn trùng giờ). */
function lanes<T extends { s: number; e: number }>(items: T[]): (T & { lane: number; lanes: number })[] {
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const out: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [];
  let groupEnd = -1;
  const flush = () => {
    const n = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) g.lanes = n;
    out.push(...group);
    group = [];
  };
  for (const it of sorted) {
    if (it.s >= groupEnd && group.length) flush();
    const used = new Set(group.filter((g) => g.e > it.s).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    group.push({ ...it, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, it.e);
  }
  if (group.length) flush();
  return out;
}

export function Timeline({
  days, today, now, tasks, suggestions, conflicts, onOpen, onCreateAt, onMove, onResize, onConfirm,
}: {
  days: string[];
  today: string;
  now: Date;
  tasks: PlannerTaskDto[];
  suggestions: Suggestion[];
  conflicts: Set<number>;
  onOpen: (t: PlannerTaskDto) => void;
  onCreateAt: (day: string, minute: number) => void;
  onMove: (t: PlannerTaskDto, deltaMinutes: number) => void;
  onResize: (t: PlannerTaskDto, deltaMinutes: number) => void;
  onConfirm: (s: Suggestion) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    // Đưa việc sắp tới vào vùng nhìn thấy: đang xem hôm nay → việc đang diễn ra/kế tiếp (không có thì giờ hiện tại);
    // ngày khác → việc sớm nhất trong các ngày đang xem (không có thì 07:00).
    const el = scroller.current;
    if (!el) return;
    const parts = (list: PlannerTaskDto[]) =>
      days.flatMap((d) => list.flatMap((t) => (t.scheduledStart && t.scheduledEnd ? [intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, d)] : [])).filter((p) => p !== null));
    let focus: number;
    if (days.includes(today)) {
      const next = nextUp(tasks, now);
      const part = next ? parts([next])[0] : undefined;
      const nowMinute = minuteOfDay(now);
      // Việc kế tiếp trong vòng 4 giờ: giữ cả vạch "bây giờ" lẫn việc đó trong khung; xa hơn thì cuộn thẳng tới việc.
      focus = !part ? nowMinute : part.startMinute - nowMinute <= 240 ? Math.min(part.startMinute, nowMinute) : part.startMinute;
    } else {
      const starts = parts(tasks).map((p) => p!.startMinute);
      focus = starts.length ? Math.min(...starts) : 7 * 60;
    }
    el.scrollTop = Math.max(0, (focus - 45) * PX);
    // Chỉ khi đổi ngày đang xem (không giật màn hình mỗi lần sửa việc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.join(",")]);

  const begin = (e: PointerEvent, t: PlannerTaskDto, mode: Drag["mode"]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const col = (e.currentTarget as HTMLElement).closest("[data-day]") as HTMLElement | null;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: t.id, mode, x: e.clientX, y: e.clientY, colWidth: col?.offsetWidth ?? 1, delta: 0, dayDelta: 0, moved: false });
  };
  const moveDrag = (e: PointerEvent) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    const dx = e.clientX - drag.x;
    // Kéo theo bước 5 phút; giữ Alt để chính xác từng phút. Chỉ làm tròn độ dời, giữ nguyên phút lẻ ban đầu.
    const delta = snapDelta(dy, PX, e.altKey ? 1 : 5);
    const dayDelta = drag.mode === "move" && days.length > 1 ? Math.round(dx / drag.colWidth) : 0;
    setDrag({ ...drag, delta, dayDelta, moved: drag.moved || Math.abs(dy) > 3 || Math.abs(dx) > 3 });
  };
  const end = (t: PlannerTaskDto) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) return onOpen(t);
    const total = d.delta + d.dayDelta * 1440;
    if (!total) return;
    if (d.mode === "move") onMove(t, total);
    else onResize(t, d.delta);
  };
  const onKey = (e: KeyboardEvent, t: PlannerTaskDto) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const step = (e.shiftKey ? 1 : 5) * (e.key === "ArrowUp" ? -1 : 1);
    if (e.altKey) onResize(t, step);
    else onMove(t, step);
  };

  const nowMin = minuteOfDay(now);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div ref={scroller} role="region" aria-label="Lịch theo giờ" tabIndex={0} className="relative max-h-[70vh] overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="timeline">
        {/* Tiêu đề ngày nằm TRONG vùng cuộn (sticky) nên luôn thẳng cột kể cả khi trình duyệt hiện thanh cuộn */}
        {days.length > 1 && (
          <div className="sticky top-0 z-40 grid border-b border-line bg-surface pl-12" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((d, i) => (
              <div key={d} className={cn("py-2 text-center text-xs font-semibold", d === today ? "text-brand-ink" : "text-muted")}>
                {WEEKDAY[i]} <span className={cn("ml-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 tabular-nums", d === today && "bg-primary text-primary-ink")}>{Number(d.slice(8))}</span>
              </div>
            ))}
          </div>
        )}
        <div className="relative flex" style={{ height: 1440 * PX }}>
          <div className="w-12 shrink-0 select-none border-r border-line">
            {HOURS.map((h) => (
              <div key={h} className="relative text-right text-[11px] tabular-nums text-muted" style={{ height: 60 * PX }}>
                {h > 0 && <span className="absolute -top-2 right-2">{String(h).padStart(2, "0")}:00</span>}
              </div>
            ))}
          </div>
          <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((day) => {
              const items = lanes(
                tasks.flatMap((t) => {
                  if (!t.scheduledStart || !t.scheduledEnd) return [];
                  const part = intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, day);
                  return part ? [{ t, s: part.startMinute, e: part.endMinute, before: part.continuesBefore, after: part.continuesAfter }] : [];
                }),
              );
              const ghosts = suggestions.flatMap((s) => {
                const part = intervalOnDay({ start: s.start, end: s.end }, day);
                return part ? [{ s, top: part.startMinute, h: part.endMinute - part.startMinute }] : [];
              });
              return (
                <div
                  key={day}
                  data-day={day}
                  className={cn("relative border-r border-line last:border-r-0", day === today && "bg-brand-soft/20")}
                  onDoubleClick={(e) => {
                    // Nhấp đúp lên một việc/gợi ý là mở việc đó, không tạo việc mới chồng lên
                    if ((e.target as HTMLElement).closest("[data-task],[data-suggestion]")) return;
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    onCreateAt(day, Math.min(1435, Math.max(0, Math.floor((e.clientY - r.top) / PX / 5) * 5)));
                  }}
                >
                  {HOURS.map((h) => <div key={h} className="border-b border-line/60" style={{ height: 60 * PX }} aria-hidden />)}
                  {day === today && (
                    <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: nowMin * PX }} aria-hidden>
                      <span className="-ml-1 h-2 w-2 rounded-full bg-danger" />
                      <span className="h-px flex-1 bg-danger" />
                    </div>
                  )}
                  {ghosts.map(({ s, top, h }) => (
                    <button
                      key={s.key + day}
                      type="button"
                      onClick={() => onConfirm(s)}
                      className="absolute inset-x-1 z-0 overflow-hidden rounded-lg border-2 border-dashed border-brand-ink/50 bg-surface/80 px-2 py-1 text-left text-xs text-brand-ink hover:bg-brand-soft"
                      style={{ top: top * PX, height: Math.max(18, h * PX) }}
                      title={`Gợi ý: ${s.title} — bấm để thêm vào lịch`}
                      data-suggestion
                    >
                      <span className="flex items-center gap-1 font-semibold"><Sparkles className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">{s.title}</span></span>
                    </button>
                  ))}
                  {items.map(({ t, s, e, before, after, lane, lanes: n }) => {
                    const active = drag?.id === t.id ? drag : null;
                    const shift = active ? (active.mode === "move" ? active.delta : 0) : 0;
                    const grow = active?.mode === "resize" ? active.delta : 0;
                    const top = (s + shift) * PX;
                    const height = Math.max(16, (e - s + grow) * PX);
                    const short = e - s + grow < 40;
                    const prog = checklistProgress(t.checklist);
                    const label = `${t.title}, ${hm(t.scheduledStart!)}–${hm(t.scheduledEnd!)}`;
                    return (
                      <div
                        key={t.id}
                        role="button"
                        tabIndex={0}
                        aria-label={label}
                        data-task={t.id}
                        onPointerDown={(ev) => begin(ev, t, "move")}
                        onPointerMove={moveDrag}
                        onPointerUp={() => end(t)}
                        onPointerCancel={() => setDrag(null)}
                        onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " " ? (ev.preventDefault(), onOpen(t)) : onKey(ev, t))}
                        className={cn(
                          "group absolute z-10 cursor-grab touch-none select-none overflow-hidden rounded-lg border px-2 py-1 text-xs shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          KIND_TONE[t.kind],
                          t.status === "DONE" && "opacity-60",
                          conflicts.has(t.id) && "ring-2 ring-danger",
                          active && "z-30 cursor-grabbing shadow-lg",
                          before && "rounded-t-none border-dashed",
                          after && "rounded-b-none",
                        )}
                        style={{ top, height, left: `calc(${(lane / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)`, transform: active?.dayDelta ? `translateX(${active.dayDelta * 100}%)` : undefined }}
                      >
                        <div className={cn("flex min-w-0 gap-1", short ? "items-center" : "flex-col")}>
                          <span className={cn("truncate font-semibold", t.status === "DONE" && "line-through")}>{t.title}</span>
                          <span className="shrink-0 tabular-nums opacity-80">
                            {active ? previewTime(t, active) : `${hm(t.scheduledStart!)}–${hm(t.scheduledEnd!)}${plannerDay(t.scheduledEnd!) !== plannerDay(t.scheduledStart!) ? " (+1)" : ""}`}
                          </span>
                        </div>
                        {!short && (
                          <div className="mt-0.5 flex items-center gap-1.5 opacity-80">
                            {t.recurrence !== "NONE" && <Repeat className="h-3 w-3" aria-label="Lặp lại" />}
                            {t.reminderMinutes !== null && <Bell className="h-3 w-3" aria-label="Có nhắc" />}
                            {t.origin === "SMART" && <Sparkles className="h-3 w-3" aria-label="Từ gợi ý" />}
                            {prog.total > 0 && <span className="tabular-nums">{prog.done}/{prog.total}</span>}
                          </div>
                        )}
                        {!after && (
                          <span
                            aria-hidden
                            onPointerDown={(ev) => begin(ev, t, "resize")}
                            onPointerMove={moveDrag}
                            onPointerUp={(ev) => (ev.stopPropagation(), end(t))}
                            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100"
                            style={{ background: "linear-gradient(transparent, rgba(0,0,0,.12))" }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="hidden border-t border-line px-3 py-1.5 text-[11px] text-muted sm:block">Kéo để dời · kéo mép dưới để đổi độ dài · nhấp đúp chỗ trống để thêm việc</p>
    </div>
  );
}

function previewTime(t: PlannerTaskDto, d: Drag) {
  const total = d.mode === "move" ? d.delta + d.dayDelta * 1440 : 0;
  const s = new Date(new Date(t.scheduledStart!).getTime() + total * 60_000);
  const e = new Date(new Date(t.scheduledEnd!).getTime() + (d.mode === "move" ? total : d.delta) * 60_000);
  const eFixed = e <= s ? new Date(s.getTime() + 60_000) : e;
  return `${localDateTime(s).slice(11)}–${localDateTime(eFixed).slice(11)}`;
}
