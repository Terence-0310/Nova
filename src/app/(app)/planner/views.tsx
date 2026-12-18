"use client";

import { useState, type DragEvent } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, CheckCircle2, Circle, ExternalLink, Repeat, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  KINDS, PRIORITIES, STATUSES, checklistProgress, intervalOnDay, kindLabel, monthGrid, plannerDay, priorityLabel, statusLabel, studyHref,
  type PlannerProjectDto, type PlannerStats, type PlannerTaskDto, type Status, type TaskQuery,
} from "@/lib/planner";
import { KIND_DOT, KIND_TONE, PRIORITY_TONE, STATUS_TONE, hm, shortDate } from "./ui";

const WEEKDAY = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function Meta({ t, now }: { t: PlannerTaskDto; now: Date }) {
  const prog = checklistProgress(t.checklist);
  const late = t.status !== "DONE" && t.dueAt && new Date(t.dueAt) < now;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
      <Badge tone={PRIORITY_TONE[t.priority]}>{priorityLabel[t.priority]}</Badge>
      {t.scheduledStart && <span className="tabular-nums">{shortDate(t.scheduledStart)}–{hm(t.scheduledEnd!)}</span>}
      {t.dueAt && <span className={cn("tabular-nums", late && "font-semibold text-danger")}>{late && <AlertTriangle className="mr-0.5 inline h-3 w-3" aria-hidden />}Hạn {shortDate(t.dueAt)}</span>}
      {prog.total > 0 && <span className="tabular-nums">☑ {prog.done}/{prog.total}</span>}
      {t.recurrence !== "NONE" && <Repeat className="h-3 w-3" aria-label="Lặp lại" />}
      {t.reminderMinutes !== null && <Bell className="h-3 w-3" aria-label="Có nhắc" />}
      {t.origin === "SMART" && <Sparkles className="h-3 w-3" aria-label="Từ gợi ý" />}
    </div>
  );
}

export function Board({ tasks, now, onOpen, onStatus }: { tasks: PlannerTaskDto[]; now: Date; onOpen: (t: PlannerTaskDto) => void; onStatus: (t: PlannerTaskDto, s: Status) => void }) {
  const [over, setOver] = useState<Status | null>(null);
  const drop = (e: DragEvent, s: Status) => {
    e.preventDefault();
    setOver(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const t = tasks.find((x) => x.id === id);
    if (t && t.status !== s) onStatus(t, s);
  };
  return (
    <div className="grid gap-4 md:grid-cols-3" data-testid="board">
      {STATUSES.map((s) => {
        const col = tasks.filter((t) => t.status === s);
        return (
          <section key={s} aria-label={statusLabel[s]}
            onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)} onDrop={(e) => drop(e, s)}
            className={cn("min-h-40 rounded-2xl border border-line bg-surface-2 p-3 transition-colors", over === s && "border-brand-ink bg-brand-soft/40")}>
            <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-bold text-headline">{statusLabel[s]} <span className="tabular-nums text-muted">{col.length}</span></h2>
            <ul className="space-y-2">
              {col.map((t) => (
                <li key={t.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(t.id)); e.dataTransfer.effectAllowed = "move"; }}
                  className="cursor-grab rounded-xl border border-line bg-surface p-3 shadow-sm active:cursor-grabbing" data-task={t.id}>
                  <div className="flex items-start gap-2">
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} aria-hidden />
                    <button type="button" onClick={() => onOpen(t)} className={cn("min-w-0 flex-1 text-left text-sm font-semibold text-headline hover:underline", t.status === "DONE" && "line-through opacity-70")}>{t.title}</button>
                    <Select aria-label={`Trạng thái: ${t.title}`} value={t.status} onChange={(e) => onStatus(t, e.target.value as Status)} className="h-7 w-auto px-1.5 py-0 text-xs">
                      {STATUSES.map((x) => <option key={x} value={x}>{statusLabel[x]}</option>)}
                    </Select>
                  </div>
                  <Meta t={t} now={now} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function Month({ day, today, tasks, onPick, onMoveDay }: { day: string; today: string; tasks: PlannerTaskDto[]; onPick: (d: string) => void; onMoveDay: (t: PlannerTaskDto, days: number) => void }) {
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
              className={cn("min-h-24 border-b border-r border-line p-1.5 text-left [&:nth-child(7n)]:border-r-0", c.slice(0, 7) !== month && "bg-surface-2/60")}>
              <button type="button" onClick={() => onPick(c)} aria-label={`Xem ngày ${c}`}
                className={cn("mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums hover:bg-brand-soft", c === today ? "bg-primary text-primary-ink" : c.slice(0, 7) === month ? "text-headline" : "text-muted")}>
                {Number(c.slice(8))}
              </button>
              <ul className="space-y-0.5">
                {items.slice(0, 3).map((t) => (
                  <li key={t.id} draggable={plannerDay(t.scheduledStart!) === c} onDragStart={(e) => e.dataTransfer.setData("text/plain", `${t.id}|${c}`)}
                    className={cn("truncate rounded px-1 py-0.5 text-[11px]", KIND_TONE[t.kind], t.status === "DONE" && "line-through opacity-60")} title={`${hm(t.scheduledStart!)} ${t.title}`}>
                    <span className="tabular-nums">{hm(t.scheduledStart!)}</span> {t.title}
                  </li>
                ))}
                {items.length > 3 && <li><button type="button" onClick={() => onPick(c)} className="px-1 text-[11px] font-semibold text-brand-ink hover:underline">+{items.length - 3}</button></li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function List({ tasks, query, setQuery, projects, now, onOpen, onToggle }: {
  tasks: PlannerTaskDto[]; query: TaskQuery; setQuery: (q: TaskQuery) => void; projects: PlannerProjectDto[]; now: Date;
  onOpen: (t: PlannerTaskDto) => void; onToggle: (t: PlannerTaskDto) => void;
}) {
  return (
    <div className="space-y-3" data-testid="list">
      <div className="flex flex-wrap gap-2">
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
                <button type="button" onClick={() => onToggle(t)} aria-label={t.status === "DONE" ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu xong: ${t.title}`} className="mt-0.5 text-brand-ink">
                  {t.status === "DONE" ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                </button>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => onOpen(t)} className={cn("text-left text-sm font-semibold text-headline hover:underline", t.status === "DONE" && "line-through opacity-70")}>{t.title}</button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={STATUS_TONE[t.status]}>{statusLabel[t.status]}</Badge>
                    <span className="text-xs text-muted">{kindLabel[t.kind]}{t.projectId && ` · ${projects.find((p) => p.id === t.projectId)?.name ?? ""}`}</span>
                  </div>
                  <Meta t={t} now={now} />
                </div>
                {href && <Link href={href} className="text-brand-ink" aria-label={`Mở: ${t.title}`}><ExternalLink className="h-4 w-4" /></Link>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Stats({ stats, studied, activity }: { stats: PlannerStats; studied: number; activity: { id: number; message: string; createdAt: string }[] | null }) {
  const tiles = [
    ["Đã xong tuần này", stats.doneInRange],
    ["Chưa xong", stats.open],
    ["Quá hạn", stats.overdue],
    ["Đúng hạn", stats.onTimeRate === null ? "—" : `${stats.onTimeRate}%`],
  ] as const;
  const max = Math.max(1, ...Object.values(stats.byKind));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" data-testid="stats">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(([l, v]) => (
            <Card key={l} className="p-4"><p className="text-xs text-muted">{l}</p><p className="mt-1 font-display text-2xl font-bold tabular-nums text-headline">{v}</p></Card>
          ))}
        </div>
        <Card className="p-4">
          <p className="text-sm font-bold text-headline">Giờ học tuần này</p>
          <p className="mt-1 text-sm text-paragraph"><b className="tabular-nums text-headline">{studied}</b> phút đã học · <b className="tabular-nums text-headline">{stats.plannedStudyMinutes}</b> phút đã xếp lịch</p>
          <p className="mt-0.5 text-xs text-muted">Phút đã học lấy từ hoạt động học thật, không từ việc đánh dấu xong.</p>
          <div className="mt-4 space-y-2">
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
  );
}
