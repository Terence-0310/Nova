"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink, Plus, Trash2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { TimeInput } from "@/components/ui/time-input";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { formatSpan } from "@/lib/time-input";
import { cn } from "@/lib/utils";
import {
  KINDS, PRIORITIES, RECURRENCES, STATUSES, STUDY_TYPES, composeRange, durationMinutes, kindLabel, localDateTime, priorityLabel, recurrenceLabel,
  shiftDay, statusLabel, studyHref, studyTypeLabel, type ChecklistItem, type Kind, type LessonChoice, type PlannerProjectDto, type PlannerTaskDto,
  type Priority, type Recurrence, type Status, type StudyType,
} from "@/lib/planner";
import { APP_TZ_OFFSET_MIN } from "@/lib/dates";

export interface Draft {
  title: string;
  description: string;
  kind: Kind;
  priority: Priority;
  status: Status;
  studyType: StudyType | null;
  projectId: number | null;
  lessonId: number | null;
  /** Không xếp giờ: chỉ là việc cần làm (có thể có hạn chót). */
  timed: boolean;
  /** Nhiều ngày: nhập hai mốc ngày-giờ thay vì ngày + giờ bắt đầu/kết thúc. */
  multiDay: boolean;
  day: string;
  startTime: string;
  endTime: string;
  /** Giờ kết thúc sớm hơn giờ bắt đầu chỉ hợp lệ khi người dùng xác nhận rõ là ngày hôm sau (không tự đoán). */
  endsNextDay: boolean;
  startAt: string;
  endAt: string;
  dueAt: string;
  estimateMinutes: string;
  reminderMinutes: string;
  recurrence: Recurrence;
  recurrenceUntil: string;
  checklist: ChecklistItem[];
  origin: "MANUAL" | "SMART";
}

export function blankDraft(day: string, startMinute = 9 * 60, length = 60): Draft {
  const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return {
    title: "", description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", studyType: null, projectId: null, lessonId: null,
    timed: true, multiDay: false, day, startTime: hhmm(startMinute), endTime: hhmm(startMinute + length), endsNextDay: startMinute + length >= 24 * 60, startAt: "", endAt: "", dueAt: "",
    estimateMinutes: "", reminderMinutes: "", recurrence: "NONE", recurrenceUntil: shiftDay(day, 27), checklist: [], origin: "MANUAL",
  };
}

export function draftOf(t: PlannerTaskDto, fallbackDay: string): Draft {
  const s = t.scheduledStart ? localDateTime(t.scheduledStart) : "";
  const e = t.scheduledEnd ? localDateTime(t.scheduledEnd) : "";
  const multi = !!(s && e && durationMinutes({ start: t.scheduledStart!, end: t.scheduledEnd! }) >= 1440);
  return {
    ...blankDraft(s ? s.slice(0, 10) : fallbackDay),
    title: t.title, description: t.description, kind: t.kind, priority: t.priority, status: t.status, studyType: t.studyType, projectId: t.projectId, lessonId: t.lessonId,
    timed: !!s, multiDay: multi, startTime: s ? s.slice(11) : "09:00", endTime: e ? e.slice(11) : "10:00", endsNextDay: !!(s && e && e.slice(0, 10) !== s.slice(0, 10)), startAt: s, endAt: e,
    dueAt: t.dueAt ? localDateTime(t.dueAt) : "", estimateMinutes: t.estimateMinutes?.toString() ?? "", reminderMinutes: t.reminderMinutes?.toString() ?? "",
    recurrence: t.recurrence, checklist: t.checklist.map(({ text, done }) => ({ text, done })), origin: t.origin,
  };
}

/** Bản nháp → body API. Trả lỗi tiếng Việt nếu giờ chưa hợp lệ (máy chủ vẫn kiểm lại). */
export function payloadOf(d: Draft, creating: boolean): { body: Record<string, unknown> } | { error: string } {
  let scheduledStart = "";
  let scheduledEnd = "";
  if (d.timed) {
    if (d.multiDay) {
      if (!d.startAt || !d.endAt) return { error: "Chọn đủ ngày và giờ bắt đầu, kết thúc." };
      if (d.endAt <= d.startAt) return { error: "Kết thúc phải sau bắt đầu." };
      scheduledStart = d.startAt;
      scheduledEnd = d.endAt;
    } else {
      const r = composeRange(d.day, d.startTime, d.endTime);
      if (!r) return { error: "Giờ bắt đầu và kết thúc phải khác nhau." };
      if (r.nextDay && !d.endsNextDay) return { error: "Giờ kết thúc sớm hơn giờ bắt đầu. Nếu việc kéo qua nửa đêm, đánh dấu “Kết thúc vào hôm sau”." };
      scheduledStart = r.start;
      scheduledEnd = r.end;
    }
  }
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const body: Record<string, unknown> = {
    title: d.title, description: d.description, kind: d.kind, priority: d.priority, status: d.status,
    studyType: d.kind === "STUDY" ? d.studyType : null, lessonId: d.kind === "STUDY" ? d.lessonId : null, projectId: d.projectId,
    scheduledStart, scheduledEnd, dueAt: d.dueAt, estimateMinutes: num(d.estimateMinutes), reminderMinutes: d.timed ? num(d.reminderMinutes) : null,
    checklist: d.checklist.filter((c) => c.text.trim()), origin: d.origin,
  };
  if (creating && d.recurrence !== "NONE" && d.timed) Object.assign(body, { recurrence: d.recurrence, recurrenceUntil: d.recurrenceUntil });
  return { body };
}

const REMINDERS = [["", "Không nhắc"], ["0", "Đúng giờ"], ["5", "Trước 5 phút"], ["10", "Trước 10 phút"], ["15", "Trước 15 phút"], ["30", "Trước 30 phút"], ["60", "Trước 1 giờ"], ["1440", "Trước 1 ngày"]] as const;

/** Có giá trị nào ở phần nâng cao khác mặc định không (để mở sẵn khi sửa). */
export function hasAdvanced(d: Draft): boolean {
  return d.priority !== "MEDIUM" || d.status !== "TODO" || d.projectId !== null || !!d.dueAt || !!d.estimateMinutes || !!d.reminderMinutes || d.checklist.length > 0 || !!d.description.trim() || d.recurrence !== "NONE";
}

/** Tóm tắt phần nâng cao khi đang thu gọn — người dùng vẫn thấy đã đặt gì. */
function advancedSummary(d: Draft, projects: PlannerProjectDto[]): string {
  const parts = [
    d.priority !== "MEDIUM" && `Ưu tiên ${priorityLabel[d.priority].toLowerCase()}`,
    d.status !== "TODO" && statusLabel[d.status],
    d.projectId !== null && projects.find((p) => p.id === d.projectId)?.name,
    d.dueAt && `Hạn ${d.dueAt.slice(8, 10)}/${d.dueAt.slice(5, 7)} ${d.dueAt.slice(11)}`,
    d.reminderMinutes && REMINDERS.find(([v]) => v === d.reminderMinutes)?.[1],
    d.recurrence !== "NONE" && recurrenceLabel[d.recurrence],
    d.checklist.length > 0 && `${d.checklist.length} việc con`,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Ưu tiên, hạn chót, nhắc nhở, lặp lại, dự án, việc con, ghi chú";
}

export function TaskEditor({
  task, initial, projects, lessons, onClose, onSave, onDelete,
}: {
  task: PlannerTaskDto | null;
  initial: Draft;
  projects: PlannerProjectDto[];
  lessons: LessonChoice[];
  onClose: () => void;
  onSave: (d: Draft, scope: "one" | "future") => Promise<string | null>;
  onDelete: (scope: "one" | "future") => Promise<void>;
}) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [future, setFuture] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [advanced, setAdvanced] = useState(() => hasAdvanced(initial));
  const [foreignTz, setForeignTz] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  // onClose đổi mỗi lần trang cha render lại (đồng hồ mỗi phút, đồng bộ khi quay lại tab…): giữ trong ref để
  // effect dưới chỉ chạy MỘT lần khi mở — nếu không, focus bị kéo về ô Tên giữa lúc đang gõ ô khác.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLInputElement>("input[name=title]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    // Giờ luôn là giờ Việt Nam; nếu máy đang ở múi giờ khác thì nói rõ để không nhầm.
    setForeignTz(new Date().getTimezoneOffset() !== -APP_TZ_OFFSET_MIN);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, []);

  const range = d.timed && !d.multiDay ? composeRange(d.day, d.startTime, d.endTime) : null;
  const multiSpan = d.timed && d.multiDay && d.startAt && d.endAt ? durationMinutes({ start: d.startAt + ":00+07:00", end: d.endAt + ":00+07:00" }) : null;
  const href = task ? studyHref(task) : null;
  const series = !!task?.seriesId;
  const lesson = d.lessonId !== null ? lessons.find((l) => l.id === d.lessonId) : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError((await onSave(d, future ? "future" : "one")) ?? "");
    setBusy(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="task-editor-title" className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-surface p-5 shadow-xl sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 id="task-editor-title" className="font-display text-lg font-bold text-headline">{task ? "Sửa công việc" : "Công việc mới"}</h2>
          <div className="flex items-center gap-1">
            {href && <Link href={href} className={buttonVariants({ variant: "secondary", size: "sm" })}><ExternalLink /> Mở bài học</Link>}
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Đóng"><X /></Button>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="pt-title">Tên</Label>
            <Input id="pt-title" name="title" value={d.title} maxLength={200} required placeholder="Việc gì cần làm?" onChange={(e) => set("title", e.target.value)} />
          </div>

          <div role="radiogroup" aria-label="Loại" className="flex gap-1 rounded-xl bg-surface-2 p-1">
            {KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={d.kind === k} onClick={() => setD((x) => ({ ...x, kind: k, ...(k !== "STUDY" ? { studyType: null, lessonId: null } : {}) }))}
                className={cn("flex-1 rounded-lg px-3 py-1.5 text-sm font-semibold", d.kind === k ? "bg-surface text-headline shadow-sm" : "text-muted hover:text-headline")}>
                {kindLabel[k]}
              </button>
            ))}
          </div>

          {d.kind === "STUDY" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="pt-study">Việc học</Label>
                <Select id="pt-study" value={d.studyType ?? ""} onChange={(e) => setD((x) => ({ ...x, studyType: (e.target.value || null) as StudyType | null, ...(e.target.value === "FLASHCARDS" || e.target.value === "MISTAKES" ? { lessonId: null } : {}) }))}>
                  <option value="">Tự do</option>
                  {STUDY_TYPES.map((s) => <option key={s} value={s}>{studyTypeLabel[s]}</option>)}
                </Select>
              </div>
              {(d.studyType === "LESSON" || d.studyType === "FOCUS" || d.studyType === null) && (
                <div>
                  <Label htmlFor="pt-lesson">Bài học</Label>
                  <Select id="pt-lesson" value={d.lessonId ?? ""} onChange={(e) => {
                    const id = e.target.value ? Number(e.target.value) : null;
                    const l = lessons.find((x) => x.id === id);
                    setD((x) => ({ ...x, lessonId: id, title: x.title || (l?.title ?? ""), estimateMinutes: x.estimateMinutes || (l ? String(l.minutes) : "") }));
                  }}>
                    <option value="">Không chọn</option>
                    {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}{l.done ? " · đã học" : l.ready === false ? " · chưa đủ điều kiện" : ""}</option>)}
                  </Select>
                </div>
              )}
              {lesson && lesson.ready === false && !lesson.done && (
                <p className="text-xs text-peach-ink sm:col-span-2" role="note">Bài này chưa đủ điều kiện tiên quyết. Bạn vẫn xếp lịch được, nhưng nên học bài nền trước.</p>
              )}
            </div>
          )}

          <fieldset className="space-y-2 rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold text-headline">Thời gian</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={d.timed} onChange={(e) => set("timed", e.target.checked)} /> Xếp giờ</label>
              {d.timed && <label className="flex items-center gap-2"><input type="checkbox" checked={d.multiDay} onChange={(e) => setD((x) => ({ ...x, multiDay: e.target.checked, startAt: x.startAt || `${x.day}T${x.startTime}`, endAt: x.endAt || `${x.day}T${x.endTime}` }))} /> Nhiều ngày</label>}
            </div>
            {!d.timed && <p className="text-xs text-muted">Việc chưa có giờ nằm ở Danh sách và Kanban. Smart Planner có thể gợi ý giờ cho việc có hạn chót.</p>}
            {d.timed && !d.multiDay && (
              <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
                <div><Label htmlFor="pt-day">Ngày</Label><Input id="pt-day" type="date" value={d.day} required onChange={(e) => set("day", e.target.value)} /></div>
                <div><Label htmlFor="pt-start">Bắt đầu</Label><TimeInput id="pt-start" className="tabular-nums" value={d.startTime} required onChange={(v) => set("startTime", v)} /></div>
                <div><Label htmlFor="pt-end">Kết thúc</Label><TimeInput id="pt-end" className="tabular-nums" value={d.endTime} required onChange={(v) => set("endTime", v)} /></div>
              </div>
            )}
            {d.timed && d.multiDay && (
              <div className="grid gap-2 sm:grid-cols-2">
                <div><Label htmlFor="pt-sa">Bắt đầu</Label><DateTimeInput id="pt-sa" label="Bắt đầu" value={d.startAt} required onChange={(v) => set("startAt", v)} /></div>
                <div><Label htmlFor="pt-ea">Kết thúc</Label><DateTimeInput id="pt-ea" label="Kết thúc" value={d.endAt} required onChange={(v) => set("endAt", v)} /></div>
              </div>
            )}
            {multiSpan !== null && (
              <p className={cn("text-xs", multiSpan > 0 ? "text-muted" : "font-semibold text-danger")} data-testid="range-hint" role={multiSpan > 0 ? undefined : "alert"}>
                {multiSpan > 0 ? `Kéo dài ${formatSpan(multiSpan)}` : "Kết thúc phải sau bắt đầu."}
              </p>
            )}
            {range && range.nextDay && (
              <label className="flex items-center gap-2 text-sm text-headline">
                <input type="checkbox" checked={d.endsNextDay} onChange={(e) => set("endsNextDay", e.target.checked)} />
                Kết thúc vào hôm sau ({Number(shiftDay(d.day, 1).slice(8))}/{Number(shiftDay(d.day, 1).slice(5, 7))})
              </label>
            )}
            {range && (!range.nextDay || d.endsNextDay) && (
              <p className="text-xs text-muted" data-testid="range-hint">
                {durationMinutes({ start: range.start + ":00+07:00", end: range.end + ":00+07:00" })} phút{range.nextDay && " · kết thúc ngày hôm sau"}
              </p>
            )}
            {range && range.nextDay && !d.endsNextDay && (
              <p className="text-xs font-semibold text-danger" data-testid="range-hint" role="alert">
                Giờ kết thúc sớm hơn giờ bắt đầu. Đánh dấu ô trên nếu việc kéo qua nửa đêm.
              </p>
            )}
            {d.timed && !d.multiDay && d.startTime === d.endTime && (
              <p className="text-xs font-semibold text-danger" data-testid="range-hint" role="alert">
                Thời lượng bằng 0: giờ kết thúc phải khác giờ bắt đầu.
              </p>
            )}
            {d.timed && foreignTz && <p className="text-xs text-peach-ink" data-testid="tz-hint">Giờ nhập và hiển thị theo giờ Việt Nam (UTC+7), khác múi giờ máy bạn.</p>}
          </fieldset>

          <div className="rounded-xl border border-line">
            <button type="button" aria-expanded={advanced} aria-controls="pt-advanced" onClick={() => setAdvanced((v) => !v)}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2">
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform", advanced && "rotate-180")} aria-hidden />
              <span className="text-sm font-semibold text-headline">Tùy chọn nâng cao</span>
              {!advanced && <span className="min-w-0 flex-1 truncate text-right text-xs text-muted">{advancedSummary(d, projects)}</span>}
            </button>
            {advanced && (
              <div id="pt-advanced" className="space-y-4 border-t border-line p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="pt-pri">Ưu tiên</Label>
                    <Select id="pt-pri" value={d.priority} onChange={(e) => set("priority", e.target.value as Priority)}>
                      {PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabel[p]}</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="pt-status">Trạng thái</Label>
                    <Select id="pt-status" value={d.status} onChange={(e) => set("status", e.target.value as Status)}>
                      {STATUSES.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="pt-proj">Dự án</Label>
                    <Select id="pt-proj" value={d.projectId ?? ""} onChange={(e) => set("projectId", e.target.value ? Number(e.target.value) : null)}>
                      <option value="">Không</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-[1.7fr_1fr]">
                  <div><Label htmlFor="pt-due">Hạn chót</Label><DateTimeInput id="pt-due" label="Hạn chót" value={d.dueAt} defaultTime="23:59" onChange={(v) => set("dueAt", v)} /></div>
                  <div><Label htmlFor="pt-est">Dự kiến (phút)</Label><Input id="pt-est" type="number" min={1} max={1440} step={1} inputMode="numeric" value={d.estimateMinutes} onChange={(e) => set("estimateMinutes", e.target.value)} /></div>
                </div>

                {d.timed && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="pt-rem">Nhắc nhở</Label>
                      <Select id="pt-rem" value={d.reminderMinutes} onChange={(e) => set("reminderMinutes", e.target.value)}>
                        {REMINDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </Select>
                    </div>
                    {!task && (
                      <div>
                        <Label htmlFor="pt-rec">Lặp lại</Label>
                        <Select id="pt-rec" value={d.recurrence} onChange={(e) => set("recurrence", e.target.value as Recurrence)}>
                          {RECURRENCES.map((r) => <option key={r} value={r}>{recurrenceLabel[r]}</option>)}
                        </Select>
                      </div>
                    )}
                    {!task && d.recurrence !== "NONE" && (
                      <div><Label htmlFor="pt-until">Lặp đến ngày</Label><Input id="pt-until" type="date" value={d.recurrenceUntil} required onChange={(e) => set("recurrenceUntil", e.target.value)} /></div>
                    )}
                  </div>
                )}

                <div>
                  <Label>Việc con</Label>
                  <ul className="space-y-1.5" aria-label="Việc con">
                    {d.checklist.map((c, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <input type="checkbox" checked={c.done} aria-label={`Xong: ${c.text}`} onChange={(e) => set("checklist", d.checklist.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))} />
                        <Input value={c.text} maxLength={200} aria-label={`Việc con ${i + 1}`} className="h-8" onChange={(e) => set("checklist", d.checklist.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                        <Button type="button" variant="ghost" size="sm" aria-label={`Xóa việc con ${i + 1}`} onClick={() => set("checklist", d.checklist.filter((_, j) => j !== i))}><X /></Button>
                      </li>
                    ))}
                  </ul>
                  {d.checklist.length < 50 && (
                    <div className="mt-1.5 flex gap-2">
                      <Input value={newItem} maxLength={200} placeholder="Thêm việc con" aria-label="Thêm việc con" className="h-8"
                        onChange={(e) => setNewItem(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (newItem.trim()) { set("checklist", [...d.checklist, { text: newItem.trim(), done: false }]); setNewItem(""); } } }} />
                      <Button type="button" variant="outline" size="sm" aria-label="Thêm" onClick={() => { if (newItem.trim()) { set("checklist", [...d.checklist, { text: newItem.trim(), done: false }]); setNewItem(""); } }}><Plus /></Button>
                    </div>
                  )}
                </div>

                <div><Label htmlFor="pt-desc">Ghi chú</Label><Textarea id="pt-desc" rows={2} maxLength={2000} value={d.description} onChange={(e) => set("description", e.target.value)} /></div>
              </div>
            )}
          </div>

          {d.kind === "STUDY" && d.status === "DONE" && <p className="text-xs text-muted">Đánh dấu xong chỉ áp dụng cho việc trên lịch. Tiến độ bài học chỉ tính khi bạn học và làm quiz trong bài.</p>}
          {series && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={future} onChange={(e) => setFuture(e.target.checked)} /> Áp dụng cho các lần lặp sau</label>}
          {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {task ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <Button type="button" variant="danger" size="sm" onClick={() => onDelete(future ? "future" : "one")}>{future ? "Xóa các lần sau" : "Xóa"}</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>Thôi</Button>
                </div>
              ) : (
                <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}><Trash2 /> Xóa</Button>
              )
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose}>Hủy</Button>
              <Button type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu"}</Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
