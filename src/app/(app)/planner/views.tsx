"use client";

import { useState, type DragEvent, type FormEvent } from "react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, Circle, ExternalLink, Repeat, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanVsActualChart, PlanVsActualSummary } from "@/components/planner/plan-vs-actual";
import type { PlanVsActual } from "@/lib/planner-today";
import { cn } from "@/lib/utils";
import {
  KINDS, PRIORITIES, STATUSES, checklistProgress, intervalOnDay, kindLabel, monthGrid, plannerDay, priorityLabel, statusLabel, studyHref,
  type PlannerProjectDto, type PlannerStats, type PlannerTaskDto, type Status, type TaskQuery,
} from "@/lib/planner";
import { KIND_DOT, KIND_TONE, PRIORITY_TONE, STATUS_TONE, hm, shortDate } from "./ui";

const WEEKDAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function Meta({ t, now, extra }: { t: PlannerTaskDto; now: Date; extra?: string }) {
  const prog = checklistProgress(t.checklist);
  const late = t.status !== "DONE" && t.dueAt && new Date(t.dueAt) < now;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      {t.priority !== "MEDIUM" && <Badge tone={PRIORITY_TONE[t.priority]}>Ưu tiên {priorityLabel[t.priority].toLowerCase()}</Badge>}
      {t.scheduledStart && <span className="tabular-nums">{shortDate(t.scheduledStart)}–{hm(t.scheduledEnd!)}</span>}
      {t.dueAt && <span className={cn("tabular-nums", late && "font-semibold text-danger")}>{late && <AlertTriangle className="mr-0.5 inline h-3 w-3" aria-hidden />}Hạn {shortDate(t.dueAt)}</span>}
      {prog.total > 0 && <span className="tabular-nums">☑ {prog.done}/{prog.total}</span>}
      {t.recurrence !== "NONE" && <Repeat className="h-3 w-3" aria-label="Lặp lại" />}
      {t.reminderMinutes !== null && <Bell className="h-3 w-3" aria-label="Có nhắc" />}
      {t.origin === "SMART" && <Sparkles className="h-3 w-3" aria-label="Từ gợi ý" />}
      {extra && <span>· {extra}</span>}
    </div>
  );
}

const COLUMN_META: Record<Status, { empty: string; accent: string }> = {
  TODO: { empty: "Chưa có việc cần làm.", accent: "bg-muted" },
  DOING: { empty: "Kéo một việc vào đây khi bạn bắt đầu làm.", accent: "bg-brand-ink" },
  DONE: { empty: "Việc xong sẽ nằm ở đây.", accent: "bg-state-completed" },
};
const PRI_ORDER = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;
const DONE_PREVIEW = 20;

/**
 * Kanban 3 cột. Kéo thả bằng chuột; trên cảm ứng và bàn phím dùng ô chọn trạng thái trên thẻ.
 * Trong cột: quá hạn và ưu tiên cao lên trước; cột Xong mới nhất lên trước và thu gọn khi dài.
 */
export function Board({ tasks, now, onOpen, onStatus, onNew, onQuickAdd }: {
  tasks: PlannerTaskDto[]; now: Date; onOpen: (t: PlannerTaskDto) => void; onStatus: (t: PlannerTaskDto, s: Status) => void;
  onNew: () => void; onQuickAdd: (title: string) => Promise<boolean>;
}) {
  const [over, setOver] = useState<Status | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [showAllDone, setShowAllDone] = useState(false);
  const [quick, setQuick] = useState("");
  const [adding, setAdding] = useState(false);
  const drop = (e: DragEvent, s: Status) => {
    e.preventDefault();
    setOver(null);
    setDragging(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const t = tasks.find((x) => x.id === id);
    if (t && t.status !== s) onStatus(t, s);
  };
  const late = (t: PlannerTaskDto) => t.status !== "DONE" && !!t.dueAt && new Date(t.dueAt) < now;
  const sorted = (s: Status) => {
    const col = tasks.filter((t) => t.status === s);
    if (s === "DONE") return col.sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
    return col.sort((a, b) => Number(late(b)) - Number(late(a)) || PRI_ORDER[a.priority] - PRI_ORDER[b.priority] || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9") || (a.scheduledStart ?? "9").localeCompare(b.scheduledStart ?? "9") || b.id - a.id);
  };
  async function submitQuick(e: FormEvent) {
    e.preventDefault();
    const title = quick.trim();
    if (!title || adding) return;
    setAdding(true);
    if (await onQuickAdd(title)) setQuick("");
    setAdding(false);
  }

  if (tasks.length === 0) {
    return (
      <div data-testid="board">
        <EmptyState icon="ClipboardCheck" title="Bảng công việc đang trống"
          description="Ghi ra việc cần làm, kéo sang “Đang làm” khi bắt đầu và sang “Xong” khi hoàn thành. Bắt đầu bằng một việc nhỏ."
          action={
            <form onSubmit={submitQuick} className="flex w-full max-w-sm gap-2">
              <Input aria-label="Thêm nhanh việc cần làm" placeholder="Ví dụ: Ôn 10 thẻ SQL" value={quick} maxLength={200} onChange={(e) => setQuick(e.target.value)} />
              <Button type="submit" disabled={adding || !quick.trim()}><Plus /> Thêm</Button>
            </form>
          } />
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-3" data-testid="board">
      {STATUSES.map((s) => {
        const col = sorted(s);
        const shown = s === "DONE" && !showAllDone ? col.slice(0, DONE_PREVIEW) : col;
        const meta = COLUMN_META[s];
        return (
          <section key={s} aria-label={statusLabel[s]}
            onDragOver={(e) => { e.preventDefault(); if (over !== s) setOver(s); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
            onDrop={(e) => drop(e, s)}
            className={cn("flex min-h-48 flex-col rounded-2xl border border-line bg-surface-2 p-3 transition-colors", over === s && "border-brand-ink bg-brand-soft/40 ring-2 ring-brand-strong")}>
            <header className="mb-3 px-1">
              <h2 className="flex items-center gap-2 text-sm font-bold text-headline">
                <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", meta.accent)} />
                {statusLabel[s]}
                <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-xs tabular-nums text-muted">{col.length}</span>
              </h2>
            </header>
            {col.length === 0 ? (
              <p className={cn("flex flex-1 items-center justify-center rounded-xl border-2 border-dashed border-line p-4 text-center text-xs text-muted", dragging !== null && "border-brand-strong text-brand-ink")}>
                {dragging !== null ? "Thả vào đây" : meta.empty}
              </p>
            ) : (
              <ul className="space-y-2">
                {shown.map((t) => (
                  <li key={t.id} draggable
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(t.id)); e.dataTransfer.effectAllowed = "move"; setDragging(t.id); }}
                    onDragEnd={() => { setDragging(null); setOver(null); }}
                    className={cn("cursor-grab rounded-xl border bg-surface p-3 shadow-sm transition-opacity active:cursor-grabbing", late(t) ? "border-danger/50" : "border-line", dragging === t.id && "opacity-50")} data-task={t.id}>
                    <div className="flex items-start gap-2">
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} aria-hidden title={kindLabel[t.kind]} />
                      <button type="button" onClick={() => onOpen(t)} className={cn("min-w-0 flex-1 break-words text-left text-sm font-semibold text-headline hover:underline", t.status === "DONE" && "line-through opacity-70")}>{t.title}</button>
                      <Select aria-label={`Trạng thái: ${t.title}`} value={t.status} onChange={(e) => onStatus(t, e.target.value as Status)} className="h-7 w-auto px-1.5 py-0 text-xs">
                        {STATUSES.map((x) => <option key={x} value={x}>{statusLabel[x]}</option>)}
                      </Select>
                    </div>
                    <Meta t={t} now={now} />
                  </li>
                ))}
              </ul>
            )}
            {s === "DONE" && col.length > DONE_PREVIEW && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setShowAllDone((v) => !v)}>
                {showAllDone ? "Thu gọn" : `Xem thêm ${col.length - DONE_PREVIEW} việc`}
              </Button>
            )}
            {s === "TODO" && (
              <form onSubmit={submitQuick} className="mt-2 flex gap-1.5">
                <Input aria-label="Thêm nhanh việc cần làm" placeholder="+ Thêm nhanh" value={quick} maxLength={200} className="h-8 bg-surface" onChange={(e) => setQuick(e.target.value)} />
                <Button type="submit" size="sm" variant="secondary" disabled={adding || !quick.trim()} aria-label="Thêm"><Plus /></Button>
              </form>
            )}
            {s === "TODO" && <button type="button" onClick={onNew} className="mt-1.5 self-start px-1 text-xs font-semibold text-brand-ink hover:underline">Thêm việc có giờ, hạn chót…</button>}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Tháng: màn rộng hiện tối đa 3 việc mỗi ô (bấm để mở, kéo sang ô khác để dời ngày);
 * màn hẹp chỉ hiện chấm màu — chạm ô để xem ngày đó.
 */
export function Month({ day, today, tasks, onPick, onOpen, onMoveDay }: {
  day: string; today: string; tasks: PlannerTaskDto[]; onPick: (d: string) => void; onOpen: (t: PlannerTaskDto) => void; onMoveDay: (t: PlannerTaskDto, days: number) => void;
}) {
  const cells = monthGrid(day);
  const month = day.slice(0, 7);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface" data-testid="month">
      <div className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold text-muted">{WEEKDAY.map((w) => <div key={w} className="py-2">{w}</div>)}</div>
      <div className="grid grid-cols-7">
        {cells.map((c) => {
          const items = tasks
            .filter((t) => t.scheduledStart && t.scheduledEnd && intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, c))
            .sort((a, b) => a.scheduledStart!.localeCompare(b.scheduledStart!));
          const inMonth = c.slice(0, 7) === month;
          return (
            <div key={c}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const [id, from] = e.dataTransfer.getData("text/plain").split("|");
                const t = tasks.find((x) => x.id === Number(id));
                const diff = Math.round((Date.parse(c) - Date.parse(from)) / 86_400_000);
                if (t && diff) onMoveDay(t, diff);
              }}
              onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) onPick(c); }}
              className={cn("min-h-16 cursor-pointer border-b border-r border-line p-1 text-left transition-colors hover:bg-surface-2/60 sm:min-h-28 sm:p-1.5 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-surface-2/50")}>
              <button type="button" onClick={() => onPick(c)} aria-label={`Xem ngày ${Number(c.slice(8))}/${Number(c.slice(5, 7))}${items.length ? `, ${items.length} việc` : ""}`}
                className={cn("inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums hover:bg-brand-soft", c === today ? "bg-primary text-primary-ink hover:bg-primary" : inMonth ? "text-headline" : "text-muted")}>
                {Number(c.slice(8))}
              </button>
              {/* Màn hẹp: chấm màu */}
              {items.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-0.5 px-1 sm:hidden" aria-hidden>
                  {items.slice(0, 4).map((t) => <span key={t.id} className={cn("h-1.5 w-1.5 rounded-full", KIND_DOT[t.kind], t.status === "DONE" && "opacity-40")} />)}
                </div>
              )}
              {/* Màn rộng: tên việc, bấm để mở */}
              <ul className="mt-1 hidden space-y-0.5 sm:block">
                {items.slice(0, 3).map((t) => (
                  <li key={t.id} draggable={plannerDay(t.scheduledStart!) === c} onDragStart={(e) => e.dataTransfer.setData("text/plain", `${t.id}|${c}`)}>
                    <button type="button" onClick={() => onOpen(t)} title={`${hm(t.scheduledStart!)} ${t.title}`}
                      className={cn("block w-full truncate rounded px-1 py-0.5 text-left text-[11px] hover:brightness-95", KIND_TONE[t.kind], t.status === "DONE" && "line-through opacity-60")}>
                      <span className="tabular-nums">{hm(t.scheduledStart!)}</span> {t.title}
                    </button>
                  </li>
                ))}
                {items.length > 3 && <li><button type="button" onClick={() => onPick(c)} className="px-1 text-[11px] font-semibold text-brand-ink hover:underline">+{items.length - 3} việc</button></li>}
              </ul>
            </div>
          );
        })}
      </div>
      {/* Màn hẹp chỉ có chỗ cho chấm màu: liệt kê việc của ngày đang chọn ngay dưới lưới để vẫn đọc được tên và giờ */}
      <MonthDayAgenda day={day} tasks={tasks} onOpen={onOpen} />
    </div>
  );
}

function MonthDayAgenda({ day, tasks, onOpen }: { day: string; tasks: PlannerTaskDto[]; onOpen: (t: PlannerTaskDto) => void }) {
  const items = tasks
    .filter((t) => t.scheduledStart && t.scheduledEnd && intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, day))
    .sort((a, b) => a.scheduledStart!.localeCompare(b.scheduledStart!));
  return (
    <section className="border-t border-line p-3 sm:hidden" aria-label={`Việc ngày ${Number(day.slice(8))}/${Number(day.slice(5, 7))}`}>
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
        Ngày {Number(day.slice(8))}/{Number(day.slice(5, 7))} · {items.length} việc
      </p>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Chưa có việc nào. Chạm một ngày có chấm màu để xem.</p>
      ) : (
        <ul className="space-y-1">
          {items.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onOpen(t)} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2", t.status === "DONE" && "line-through opacity-60")}>
                <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} />
                <span className="w-[92px] shrink-0 tabular-nums text-xs text-paragraph">
                  {hm(t.scheduledStart!)}–{hm(t.scheduledEnd!)}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-headline">{t.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Tuần trên màn hẹp: danh sách theo ngày thay cho lưới 7 cột (không đọc được ở 390px). */
export function WeekAgenda({ days, today, tasks, conflicts, onOpen, onAdd }: {
  days: string[]; today: string; tasks: PlannerTaskDto[]; conflicts: Set<number>; onOpen: (t: PlannerTaskDto) => void; onAdd: (day: string) => void;
}) {
  return (
    <ol className="space-y-2 sm:hidden" data-testid="week-agenda">
      {days.map((d, i) => {
        const items = tasks
          .filter((t) => t.scheduledStart && t.scheduledEnd && intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, d))
          .sort((a, b) => a.scheduledStart!.localeCompare(b.scheduledStart!));
        const isToday = d === today;
        return (
          <li key={d} className={cn("rounded-2xl border bg-surface px-3 py-2.5", isToday ? "border-brand-strong" : "border-line")}>
            <div className="flex items-center justify-between gap-2">
              <p className={cn("text-sm font-bold", isToday ? "text-brand-ink" : "text-headline")}>
                {WEEKDAY[i]} <span className="tabular-nums">{Number(d.slice(8))}/{Number(d.slice(5, 7))}</span>
                {isToday && <span className="ml-1.5 text-xs font-semibold">· Hôm nay</span>}
                {items.length === 0 && <span className="ml-2 text-xs font-normal text-muted">Trống</span>}
              </p>
              <button type="button" onClick={() => onAdd(d)} aria-label={`Thêm việc ngày ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`} className="rounded-full p-1 text-brand-ink hover:bg-brand-soft">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {items.length > 0 && (
              <ul className="mt-2 space-y-1">
                {items.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => onOpen(t)}
                      className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface-2", conflicts.has(t.id) && "ring-2 ring-danger")}>
                      <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} />
                      <span className="w-[88px] shrink-0 text-xs tabular-nums text-paragraph">{hm(t.scheduledStart!)}–{hm(t.scheduledEnd!)}</span>
                      <span className={cn("min-w-0 flex-1 truncate font-medium text-headline", t.status === "DONE" && "text-muted line-through")}>{t.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function List({ tasks, query, setQuery, projects, now, onOpen, onToggle }: {
  tasks: PlannerTaskDto[]; query: TaskQuery; setQuery: (q: TaskQuery) => void; projects: PlannerProjectDto[]; now: Date;
  onOpen: (t: PlannerTaskDto) => void; onToggle: (t: PlannerTaskDto) => void;
}) {
  return (
    <div className="space-y-3" data-testid="list">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>select]:min-w-0 sm:[&>select]:w-auto">
        <Select aria-label="Lọc trạng thái" className="w-auto" value={query.status} onChange={(e) => setQuery({ ...query, status: e.target.value as TaskQuery["status"] })}>
          <option value="OPEN">Chưa xong</option><option value="ALL">Mọi trạng thái</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
        </Select>
        <Select aria-label="Lọc loại" className="w-auto" value={query.kind} onChange={(e) => setQuery({ ...query, kind: e.target.value as TaskQuery["kind"] })}>
          <option value="ALL">Mọi loại</option>{KINDS.map((k) => <option key={k} value={k}>{kindLabel[k]}</option>)}
        </Select>
        <Select aria-label="Lọc ưu tiên" className="w-auto" value={query.priority} onChange={(e) => setQuery({ ...query, priority: e.target.value as TaskQuery["priority"] })}>
          <option value="ALL">Mọi mức ưu tiên</option>{PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabel[p]}</option>)}
        </Select>
        <Select aria-label="Sắp xếp" className="w-auto" value={query.sort} onChange={(e) => setQuery({ ...query, sort: e.target.value as TaskQuery["sort"] })}>
          <option value="due">Theo hạn chót</option><option value="start">Theo giờ bắt đầu</option><option value="priority">Theo ưu tiên</option><option value="updated">Mới sửa</option>
        </Select>
      </div>
      {tasks.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Không có công việc.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {tasks.map((t) => {
            const href = studyHref(t);
            return (
              <li key={t.id} className="flex items-start gap-3 px-4 py-3" data-task={t.id}>
                <button type="button" onClick={() => onToggle(t)} aria-label={t.status === "DONE" ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu xong: ${t.title}`} className="mt-0.5 shrink-0 text-brand-ink">
                  {t.status === "DONE" ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} title={kindLabel[t.kind]} />
                    <button type="button" onClick={() => onOpen(t)} className={cn("min-w-0 truncate text-left text-sm font-semibold text-headline hover:underline", t.status === "DONE" && "line-through opacity-70")}>{t.title}</button>
                    {t.status === "DOING" && <Badge tone={STATUS_TONE.DOING}>{statusLabel.DOING}</Badge>}
                  </div>
                  <Meta t={t} now={now} extra={t.projectId ? projects.find((p) => p.id === t.projectId)?.name : undefined} />
                </div>
                {href && <Link href={href} className="mt-0.5 shrink-0 text-brand-ink" aria-label={`Mở: ${t.title}`}><ExternalLink className="h-4 w-4" /></Link>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Stats({ stats, plan, activity }: { stats: PlannerStats; plan: PlanVsActual; activity: { id: number; message: string; createdAt: string }[] | null }) {
  const max = Math.max(1, ...Object.values(stats.byKind));
  return (
    <div className="space-y-4" data-testid="stats">
      <PlanVsActualSummary data={plan} overdue={stats.overdue} onTimeRate={stats.onTimeRate} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="p-4">
            <p className="text-sm font-bold text-headline">Học thật và lịch học · tuần này</p>
            <p className="mb-3 mt-0.5 text-xs text-muted">Phút học thật đến từ bài học, quiz, flashcards và phiên tập trung — không từ việc đánh dấu xong.</p>
            <PlanVsActualChart data={plan} />
          </Card>
          <Card className="p-4">
            <p className="text-sm font-bold text-headline">Thời gian đã xếp lịch theo loại</p>
            <div className="mt-3 space-y-2">
              {KINDS.map((k) => (
                <div key={k} className="flex items-center gap-3 text-xs">
                  <span className="w-20 text-muted">{kindLabel[k]}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><span className={cn("block h-full rounded-full", KIND_DOT[k])} style={{ width: `${(stats.byKind[k] / max) * 100}%` }} /></span>
                  <span className="w-16 text-right tabular-nums text-headline">{Math.round(stats.byKind[k])} phút</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <Card className="p-4">
          <p className="mb-2 text-sm font-bold text-headline">Nhật ký</p>
          {activity === null ? <p className="text-sm text-muted">Đang tải…</p> : activity.length === 0 ? <p className="text-sm text-muted">Chưa có hoạt động.</p> : (
            <ul className="space-y-2 text-sm" data-testid="activity">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-3"><span className="w-24 shrink-0 tabular-nums text-xs text-muted">{shortDate(a.createdAt)}</span><span className="text-paragraph">{a.message}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
