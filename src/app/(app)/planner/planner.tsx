"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, FolderKanban, Plus, Search, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { TimeInput } from "@/components/ui/time-input";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";
import {
  DEFAULT_QUERY, KINDS, findConflicts, kindLabel, localDateTime, moveInterval, plannerStats, queryTasks, resizeInterval, shiftDay, studyHref, weekStart,
  type LessonChoice, type PlannerProjectDto, type PlannerTaskDto, type Status, type TaskQuery,
} from "@/lib/planner";
import type { Suggestion } from "@/lib/smart-planner";
import { FREE_WINDOW_KEY, parseFreeWindow, planVsActual } from "@/lib/planner-today";
import { usePlanner, call } from "./use-planner";
import { Timeline } from "./timeline";
import { Board, List, Month, Stats, WeekAgenda } from "./views";
import { TaskEditor, blankDraft, draftOf, payloadOf, type Draft } from "./editor";
import { KIND_DOT, dayTitle, hm, monthTitle, shortDay } from "./ui";

export type View = "day" | "week" | "month" | "board" | "list" | "stats";
const VIEWS: { id: View; label: string }[] = [
  { id: "day", label: "Ngày" }, { id: "week", label: "Tuần" }, { id: "month", label: "Tháng" },
  { id: "board", label: "Kanban" }, { id: "list", label: "Danh sách" }, { id: "stats", label: "Thống kê" },
];

export function Planner({ initial, today, initialDay, initialView, openTaskId, newLessonId, openNew, lessons, studied }: {
  initial: { tasks: PlannerTaskDto[]; projects: PlannerProjectDto[] };
  today: string;
  initialDay: string;
  initialView: View;
  openTaskId: number | null;
  newLessonId: number | null;
  openNew: boolean;
  lessons: LessonChoice[];
  studied: Record<string, number>;
}) {
  const { toast } = useToast();
  const onError = useCallback((msg: string) => toast({ title: msg, tone: "error" }), [toast]);
  const p = usePlanner(initial, onError);
  const [view, setView] = useState<View>(initialView);
  const [day, setDay] = useState(initialDay);
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState<TaskQuery>(DEFAULT_QUERY);
  const [project, setProject] = useState<TaskQuery["project"]>("ALL");
  const [editor, setEditor] = useState<{ task: PlannerTaskDto | null; draft: Draft } | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[] | null>(null);
  const [showSuggest, setShowSuggest] = useState(true);
  const [win, setWin] = useState({ from: "07:00", to: "22:30" });
  const [activity, setActivity] = useState<{ id: number; message: string; createdAt: string }[] | null>(null);
  const [projectsOpen, setProjectsOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    try {
      setWin(parseFreeWindow(JSON.parse(localStorage.getItem(FREE_WINDOW_KEY) ?? "null")));
    } catch {}
    return () => clearInterval(t);
  }, []);

  // Mở sẵn từ đường dẫn: ?task=ID (từ thông báo nhắc) hoặc ?lesson=ID (nút "Xếp lịch" ở bài học)
  useEffect(() => {
    if (openTaskId) {
      const t = p.tasks.find((x) => x.id === openTaskId);
      if (t) setEditor({ task: t, draft: draftOf(t, day) });
    } else if (newLessonId) {
      const l = lessons.find((x) => x.id === newLessonId);
      if (l) setEditor({ task: null, draft: { ...blankDraft(day, 19 * 60, l.minutes || 30), kind: "STUDY", studyType: "LESSON", lessonId: l.id, title: l.title, estimateMinutes: String(l.minutes || "") } });
    } else if (openNew) newTask();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bộ lọc (tìm + dự án) giữ trong URL: tải lại, quay lại hay đổi chế độ xem vẫn còn
  const [filtersReady, setFiltersReady] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const q = sp.get("q");
    const pj = sp.get("project");
    if (q) setQuery((x) => ({ ...x, q }));
    if (pj === "NONE") setProject("NONE");
    else if (pj && /^\d+$/.test(pj) && p.projects.some((x) => x.id === Number(pj))) setProject(Number(pj));
    setFiltersReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!filtersReady) return;
    const u = new URL(location.href);
    u.searchParams.set("view", view);
    u.searchParams.set("day", day);
    if (query.q.trim()) u.searchParams.set("q", query.q);
    else u.searchParams.delete("q");
    if (project !== "ALL") u.searchParams.set("project", String(project));
    else u.searchParams.delete("project");
    u.searchParams.delete("task");
    u.searchParams.delete("lesson");
    u.searchParams.delete("new");
    history.replaceState(history.state, "", u);
  }, [view, day, query.q, project, filtersReady]);

  const scoped = useMemo(() => queryTasks(p.tasks, { ...DEFAULT_QUERY, status: "ALL", project, q: query.q, sort: "start" }), [p.tasks, project, query.q]);
  const conflicts = useMemo(() => findConflicts(p.tasks), [p.tasks]);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDay(weekStart(day), i)), [day]);

  const loadSuggestions = useCallback(async () => {
    if (view !== "day") return;
    const r = await call<{ suggestions: Suggestion[] }>(`/api/planner/suggestions?day=${day}&from=${win.from}&to=${win.to}`, "GET");
    if (r.ok) setSuggestions(r.data.suggestions);
  }, [view, day, win]);
  useEffect(() => {
    const t = setTimeout(loadSuggestions, 250);
    return () => clearTimeout(t);
  }, [loadSuggestions, p.tasks]);

  useEffect(() => {
    if (view !== "stats") return;
    void call<{ activity: { id: number; message: string; createdAt: string }[] }>("/api/planner/activity", "GET").then((r) => r.ok && setActivity(r.data.activity));
  }, [view, p.tasks]);

  const saveWin = (w: { from: string; to: string }) => {
    setWin(w);
    localStorage.setItem(FREE_WINDOW_KEY, JSON.stringify(w));
  };
  const step = (n: number) => setDay((d) => (view === "month" ? shiftDay(d.slice(0, 8) + "01", n > 0 ? 32 : -1).slice(0, 8) + "01" : shiftDay(d, n * (view === "week" ? 7 : 1))));
  const open = (t: PlannerTaskDto) => setEditor({ task: t, draft: draftOf(t, day) });
  const newTask = (d = day, minute?: number) => setEditor({ task: null, draft: blankDraft(d, minute ?? (d === today ? Math.min(23 * 60, Math.ceil((Number(localDateTime(now).slice(11, 13)) * 60 + Number(localDateTime(now).slice(14))) / 15) * 15) : 9 * 60)) });

  const timesPatch = (s: Date, e: Date) => ({ patch: { scheduledStart: localDateTime(s), scheduledEnd: localDateTime(e) }, optimistic: { scheduledStart: s.toISOString(), scheduledEnd: e.toISOString() } });
  const onMove = (t: PlannerTaskDto, delta: number) => {
    const r = moveInterval({ start: t.scheduledStart!, end: t.scheduledEnd! }, delta);
    const { patch, optimistic } = timesPatch(r.start, r.end);
    void p.update(t.id, patch, optimistic);
  };
  const onResize = (t: PlannerTaskDto, delta: number) => {
    const r = resizeInterval({ start: t.scheduledStart!, end: t.scheduledEnd! }, delta);
    const { patch, optimistic } = timesPatch(r.start, r.end);
    void p.update(t.id, patch, optimistic);
  };
  const onStatus = (t: PlannerTaskDto, status: Status) => void p.update(t.id, { status }, { status });

  async function save(d: Draft, scope: "one" | "future") {
    const creating = !editor?.task;
    const res = payloadOf(d, creating);
    if ("error" in res) return res.error;
    const r = creating ? await p.create(res.body) : await p.update(editor!.task!.id, res.body, undefined, scope);
    if (!r.ok) return r.error;
    setEditor(null);
    toast({ title: creating ? "Đã thêm vào lịch" : "Đã lưu", tone: "success" });
    return null;
  }

  // Gợi ý đang được lưu: bấm lần hai (bấm đúp, mạng chậm) không gửi thêm yêu cầu nào
  const adding = useRef(new Set<string>());
  const [addingKeys, setAddingKeys] = useState<string[]>([]);
  async function confirm(s: Suggestion) {
    if (adding.current.has(s.key)) return;
    adding.current.add(s.key);
    setAddingKeys([...adding.current]);
    try {
      await confirmOne(s);
    } finally {
      adding.current.delete(s.key);
      setAddingKeys([...adding.current]);
    }
  }
  async function confirmOne(s: Suggestion) {
    const times = { scheduledStart: localDateTime(s.start), scheduledEnd: localDateTime(s.end) };
    const r = s.taskId
      ? await p.update(s.taskId, times)
      : await p.create({ title: s.title, description: "", kind: s.kind, studyType: s.studyType, lessonId: s.lessonId, priority: s.priority, status: "TODO", projectId: null, dueAt: "", estimateMinutes: s.minutes, reminderMinutes: null, checklist: [], origin: "SMART", ...times });
    if (r.ok) toast({ title: `Đã xếp “${s.title}” lúc ${hm(s.start)}`, tone: "success" });
    else onError(r.error);
  }
  async function confirmAll() {
    for (const s of suggestions ?? []) await confirm(s);
  }

  const weekStats = useMemo(() => plannerStats(p.tasks, now, week[0], week[6]), [p.tasks, now, week]);
  const weekPlan = useMemo(() => planVsActual(p.tasks, studied, week), [p.tasks, studied, week]);
  const unscheduled = scoped.filter((t) => !t.scheduledStart && t.status !== "DONE");
  const dated = view === "day" || view === "week" || view === "month";

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-headline sm:text-3xl">Lịch & công việc</h1>
        <div className="flex items-center gap-3">
          <span role="status" aria-live="polite" className="text-xs text-muted" data-testid="planner-saving">
            {p.saving ? "Đang lưu…" : ""}
          </span>
          <Button onClick={() => newTask()}><Plus /> Thêm việc</Button>
        </div>
      </header>

      {/* Hàng 1: chế độ xem (một dòng, cuộn ngang trên màn hẹp) · tìm + lọc dự án */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none]">
          <div role="tablist" aria-label="Chế độ xem" className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl bg-surface-2 p-1">
            {VIEWS.map((v) => (
              <Fragment key={v.id}>
                {v.id === "board" && <span aria-hidden className="mx-1 h-5 w-px bg-line" />}
                <button role="tab" type="button" aria-selected={view === v.id} onClick={() => setView(v.id)}
                  className={cn("rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors", view === v.id ? "bg-surface text-headline shadow-sm" : "text-muted hover:text-headline")}>
                  {v.label}
                </button>
              </Fragment>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          <div className="relative min-w-0 flex-1 lg:w-52 lg:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input aria-label="Tìm công việc" placeholder="Tìm việc…" value={query.q} onChange={(e) => setQuery({ ...query, q: e.target.value })} className="h-9 w-full pl-8" />
          </div>
          <Select aria-label="Lọc dự án" className="h-9 w-36 shrink-0 sm:w-44" value={String(project)} onChange={(e) => setProject(e.target.value === "ALL" || e.target.value === "NONE" ? e.target.value : Number(e.target.value))}>
            <option value="ALL">Mọi dự án</option><option value="NONE">Không thuộc dự án</option>
            {p.projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
          <Button variant="ghost" size="icon" aria-label="Quản lý dự án" title="Quản lý dự án" aria-expanded={projectsOpen} onClick={() => setProjectsOpen((o) => !o)}><FolderKanban /></Button>
        </div>
      </div>

      {projectsOpen && <Projects projects={p.projects} save={p.saveProject} remove={p.deleteProject} onClose={() => setProjectsOpen(false)} />}

      {/* Hàng 2 (Ngày/Tuần/Tháng): điều hướng thời gian · chú thích màu */}
      {dated && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => step(-1)} aria-label="Trước"><ChevronLeft /></Button>
            <Button variant="outline" size="sm" onClick={() => setDay(today)} disabled={view === "day" ? day === today : view === "week" ? week.includes(today) : day.slice(0, 7) === today.slice(0, 7)}>Hôm nay</Button>
            <Button variant="ghost" size="icon" onClick={() => step(1)} aria-label="Sau"><ChevronRight /></Button>
            <span className="ml-2 font-display text-base font-bold capitalize text-headline" data-testid="range-title">
              {view === "day" ? dayTitle(day) : view === "week" ? `${shortDay(week[0])} – ${shortDay(week[6])}` : monthTitle(day)}
            </span>
          </div>
          <ul className="flex items-center gap-3 text-xs text-paragraph" aria-label="Chú thích màu">
            {KINDS.map((k) => (
              <li key={k} className="flex items-center gap-1.5"><span aria-hidden className={cn("h-2 w-2 rounded-full", KIND_DOT[k])} />{kindLabel[k]}</li>
            ))}
          </ul>
        </div>
      )}

      {conflicts.size > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger"><AlertTriangle className="h-4 w-4" aria-hidden /> {conflicts.size} công việc đang trùng giờ (viền đỏ).</p>
      )}

      {view === "day" && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <Timeline days={[day]} today={today} now={now} tasks={scoped} suggestions={showSuggest ? suggestions ?? [] : []} conflicts={conflicts}
            onOpen={open} onCreateAt={newTask} onMove={onMove} onResize={onResize} onConfirm={confirm} />
          {/* Màn hẹp: gợi ý giờ học lên trước lưới giờ để nằm trong tầm nhìn đầu tiên */}
          <div className="order-first space-y-4 lg:order-none">
            <Card className="p-4" data-testid="smart-planner">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-bold text-headline"><Sparkles className="h-4 w-4 text-brand-ink" aria-hidden /> Gợi ý giờ học</p>
                <label className="flex items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={showSuggest} onChange={(e) => setShowSuggest(e.target.checked)} /> Hiện trên lịch</label>
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                <span className="shrink-0">Rảnh</span>
                <TimeInput aria-label="Rảnh từ" value={win.from} className="h-8 min-w-0 flex-1 px-2 tabular-nums" onChange={(v) => saveWin({ ...win, from: v })} />
                –
                <TimeInput aria-label="Rảnh đến" value={win.to} className="h-8 min-w-0 flex-1 px-2 tabular-nums" onChange={(v) => saveWin({ ...win, to: v })} />
              </div>
              {suggestions === null ? (
                <p className="mt-3 text-sm text-muted">Đang tính…</p>
              ) : suggestions.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Không còn gợi ý cho ngày này.</p>
              ) : (
                <>
                  <ul className="mt-3 space-y-2">
                    {suggestions.map((s) => (
                      <li key={s.key} className="flex items-center gap-2 rounded-xl border border-dashed border-brand-ink/40 p-2.5" data-suggestion-item>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-headline">{s.title}</p>
                          <p className="text-xs text-muted"><span className="tabular-nums">{hm(s.start)}–{hm(s.end)}</span> · {s.reason}</p>
                        </div>
                        <Button size="sm" variant="secondary" disabled={addingKeys.includes(s.key)} onClick={() => confirm(s)} aria-label={`Thêm vào lịch: ${s.title}`}>{addingKeys.includes(s.key) ? "Đang thêm…" : "Thêm"}</Button>
                      </li>
                    ))}
                  </ul>
                  {suggestions.length > 1 && <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={confirmAll}>Thêm tất cả</Button>}
                </>
              )}
            </Card>
            <Card className="p-4">
              <p className="text-sm font-bold text-headline">Chưa xếp giờ <span className="tabular-nums text-muted">{unscheduled.length}</span></p>
              {unscheduled.length === 0 ? <p className="mt-2 text-sm text-muted">Trống.</p> : (
                <ul className="mt-2 space-y-0.5">
                  {unscheduled.slice(0, 8).map((t) => {
                    const href = studyHref(t);
                    return (
                      <li key={t.id} className="flex items-center gap-2 text-sm">
                        <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} />
                        <button type="button" className="min-w-0 flex-1 truncate rounded py-1 text-left text-headline hover:underline" onClick={() => open(t)}>{t.title}</button>
                        {href && <Link href={href} className="text-xs font-semibold text-brand-ink hover:underline">Mở</Link>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
      {view === "week" && (
        <>
          <div className="hidden sm:block">
            <Timeline days={week} today={today} now={now} tasks={scoped} suggestions={[]} conflicts={conflicts} onOpen={open} onCreateAt={newTask} onMove={onMove} onResize={onResize} onConfirm={confirm} />
          </div>
          <WeekAgenda days={week} today={today} tasks={scoped} conflicts={conflicts} onOpen={open} onAdd={(d) => newTask(d)} />
        </>
      )}
      {view === "month" && <Month day={day} today={today} tasks={scoped} onPick={(d) => { setDay(d); setView("day"); }} onOpen={open} onMoveDay={(t, n) => onMove(t, n * 1440)} />}
      {view === "board" && <Board tasks={scoped} now={now} onOpen={open} onStatus={onStatus} onNew={() => newTask()}
        onQuickAdd={async (title) => (await p.create({ title, description: "", kind: "PERSONAL", priority: "MEDIUM", status: "TODO", projectId: typeof project === "number" ? project : null, lessonId: null, studyType: null, scheduledStart: "", scheduledEnd: "", dueAt: "", estimateMinutes: null, reminderMinutes: null, checklist: [] })).ok} />}
      {view === "list" && <List tasks={queryTasks(p.tasks, { ...query, project })} query={query} setQuery={setQuery} projects={p.projects} now={now} onOpen={open} onToggle={(t) => onStatus(t, t.status === "DONE" ? "TODO" : "DONE")} />}
      {view === "stats" && <Stats stats={weekStats} plan={weekPlan} activity={activity} />}

      {editor && (
        <TaskEditor
          key={editor.task?.id ?? "new"}
          task={editor.task}
          initial={editor.draft}
          projects={p.projects}
          lessons={lessons}
          onClose={() => setEditor(null)}
          onSave={save}
          onDelete={async (scope) => {
            const r = await p.remove(editor.task!.id, scope);
            if (r.ok) { setEditor(null); toast({ title: "Đã xóa", tone: "info" }); }
          }}
        />
      )}
    </div>
  );
}

function Projects({ projects, save, remove, onClose }: {
  projects: PlannerProjectDto[];
  save: (name: string, id?: number) => Promise<{ ok: boolean }>;
  remove: (id: number) => Promise<{ ok: boolean }>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: number; name: string } | null>(null);
  return (
    <Card className="p-4" data-testid="projects">
      <div className="mb-2 flex items-center justify-between"><p className="text-sm font-bold text-headline">Dự án</p><Button variant="ghost" size="icon" aria-label="Đóng" onClick={onClose}><X /></Button></div>
      <ul className="space-y-1.5">
        {projects.map((x) => (
          <li key={x.id} className="flex items-center gap-2 text-sm">
            {edit?.id === x.id ? (
              <form className="flex flex-1 gap-2" onSubmit={async (e) => { e.preventDefault(); if ((await save(edit.name, x.id)).ok) setEdit(null); }}>
                <Input aria-label="Tên dự án" value={edit.name} maxLength={100} className="h-8" onChange={(e) => setEdit({ id: x.id, name: e.target.value })} />
                <Button size="sm" type="submit">Lưu</Button>
              </form>
            ) : (
              <>
                <span className="flex-1 text-headline">{x.name}</span>
                <Button size="sm" variant="ghost" onClick={() => setEdit(x)}>Đổi tên</Button>
                <Button size="sm" variant="ghost" onClick={() => remove(x.id)}>Xóa</Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && (await save(name)).ok) setName(""); }}>
        <Input aria-label="Dự án mới" placeholder="Dự án mới" value={name} maxLength={100} className="h-8" onChange={(e) => setName(e.target.value)} />
        <Button size="sm" type="submit" variant="secondary"><Plus /> Thêm</Button>
      </form>
    </Card>
  );
}

