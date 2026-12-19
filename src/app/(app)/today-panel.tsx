"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Circle, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/utils";
import { formatSpan } from "@/lib/time-input";
import { plannerDay, studyHref, type PlannerTaskDto } from "@/lib/planner";
import { KIND_DOT } from "./planner/ui";
import {
  DEFAULT_FREE_WINDOW, FREE_WINDOW_KEY, agendaForDay, freeTime, hhmm, nextUp, parseFreeWindow, priorityReasonLabel, priorityTasks, type FreeWindow,
} from "@/lib/planner-today";

const REASON_TONE = { OVERDUE: "danger", DUE_TODAY: "warn", DUE_SOON: "ocean", HIGH: "brand" } as const;

/**
 * "Hôm nay" trên Tổng quan: lịch trong ngày, việc ưu tiên, thời gian rảnh và phút học thật —
 * đọc từ cùng nguồn công việc với Lịch & công việc (PlannerTask), ghi qua cùng API (khóa phiên bản).
 */
export function TodayPanel({ today, tasks: initial, studiedMinutes, goalMinutes }: { today: string; tasks: PlannerTaskDto[]; studiedMinutes: number; goalMinutes: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [tasks, setTasks] = useState(initial);
  const [now, setNow] = useState<Date | null>(null);
  const [win, setWin] = useState<FreeWindow>({ ...DEFAULT_FREE_WINDOW });
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => setTasks(initial), [initial]);
  useEffect(() => {
    // Giờ hiện tại chỉ lấy ở trình duyệt (tránh lệch hydration); cập nhật mỗi phút.
    setNow(new Date());
    try {
      setWin(parseFreeWindow(JSON.parse(localStorage.getItem(FREE_WINDOW_KEY) ?? "null")));
    } catch {}
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const agenda = useMemo(() => agendaForDay(tasks, today), [tasks, today]);
  const upcoming = useMemo(() => (now ? nextUp(tasks, now) : null), [tasks, now]);
  const priorities = useMemo(() => (now ? priorityTasks(tasks, now, 4) : []), [tasks, now]);
  const free = useMemo(
    () => (now ? freeTime(today, win, tasks.filter((t) => t.scheduledStart && t.scheduledEnd).map((t) => ({ start: t.scheduledStart!, end: t.scheduledEnd! })), now) : null),
    [tasks, now, today, win],
  );
  const doneToday = agenda.filter((a) => a.task.status === "DONE").length;

  async function toggle(t: PlannerTaskDto) {
    const status = t.status === "DONE" ? "TODO" : "DONE";
    setBusy(t.id);
    setTasks((list) => list.map((x) => (x.id === t.id ? { ...x, status } : x)));
    try {
      const res = await fetch(`/api/planner/tasks/${t.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, version: t.version }) });
      const data = (await res.json().catch(() => ({}))) as { tasks?: PlannerTaskDto[]; task?: PlannerTaskDto; error?: string };
      if (res.ok && data.tasks) {
        const fresh = new Map(data.tasks.map((x) => [x.id, x]));
        setTasks((list) => list.map((x) => fresh.get(x.id) ?? x));
        router.refresh();
      } else {
        setTasks((list) => list.map((x) => (x.id === t.id ? data.task ?? t : x)));
        toast({ title: data.error ?? "Không lưu được. Thử lại nhé.", tone: "error" });
      }
    } catch {
      setTasks((list) => list.map((x) => (x.id === t.id ? t : x)));
      toast({ title: "Mất kết nối. Kiểm tra mạng rồi thử lại.", tone: "error" });
    } finally {
      setBusy(null);
    }
  }


  return (
    <section aria-labelledby="dash-today" data-testid="today-panel" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="dash-today" className="font-display text-lg font-bold text-headline">Lịch hôm nay</h2>
          {/* Một dòng tóm tắt thay cho ba ô số liệu */}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-paragraph tabular-nums">
            <span>
              Đã học <b className="font-semibold text-headline">{studiedMinutes}</b>/{goalMinutes} phút
            </span>
            {agenda.length > 0 && (
              <>
                <span aria-hidden className="text-muted">·</span>
                <span>
                  {doneToday}/{agenda.length} việc xong
                </span>
              </>
            )}
            <span aria-hidden className="text-muted">·</span>
            <span data-testid="free-time" title={`Khung rảnh ${win.from}–${win.to}`}>
              Rảnh còn lại <b className="font-semibold text-headline">{free ? formatSpan(free.freeMinutes) : "…"}</b>
            </span>
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <Link href={`/planner?view=day&day=${today}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
            Mở lịch
          </Link>
          <Link href={`/planner?view=day&day=${today}&new=1`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            <Plus aria-hidden /> <span className="sr-only sm:not-sr-only">Thêm việc</span>
          </Link>
        </div>
      </div>

      <div className="mt-4">
        {agenda.length === 0 ? (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-4 py-3 text-sm text-paragraph">
            Chưa có việc nào trên lịch hôm nay.
            <Link href={`/planner?view=day&day=${today}`} className="font-semibold text-brand-ink hover:underline">
              Gợi ý giờ học
            </Link>
          </p>
        ) : (
          <ol className="divide-y divide-line" aria-label="Việc hôm nay theo giờ">
            {agenda.map(({ task: t, continuesBefore, continuesAfter }) => {
              const href = studyHref(t);
              const past = now !== null && new Date(t.scheduledEnd!) <= now;
              const live = now !== null && new Date(t.scheduledStart!) <= now && !past;
              const isNext = upcoming?.id === t.id;
              return (
                <li key={t.id} data-task={t.id} className={cn("flex items-center gap-3 py-2.5 first:pt-0 last:pb-0", past && t.status !== "DONE" && "opacity-70")}>
                  <button
                    type="button"
                    disabled={busy === t.id}
                    onClick={() => toggle(t)}
                    className="shrink-0 text-brand-ink disabled:opacity-50"
                    aria-label={t.status === "DONE" ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu xong: ${t.title}`}
                    title={t.kind === "STUDY" ? "Chỉ đánh dấu việc trên lịch. Tiến độ bài học chỉ tính khi bạn học trong bài." : undefined}
                  >
                    {t.status === "DONE" ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                  </button>
                  <span className="w-[84px] shrink-0 text-xs tabular-nums text-paragraph sm:w-[96px]">
                    {continuesBefore ? "…" : ""}
                    {hhmm(t.scheduledStart!)}–{hhmm(t.scheduledEnd!)}
                    {continuesAfter ? " (+1)" : ""}
                  </span>
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} aria-hidden />
                  <Link
                    href={`/planner?view=day&day=${plannerDay(t.scheduledStart!)}&task=${t.id}`}
                    className={cn("min-w-0 flex-1 truncate text-sm font-medium text-headline hover:underline", t.status === "DONE" && "text-muted line-through")}
                  >
                    {t.title}
                  </Link>
                  {live && t.status !== "DONE" ? <Badge tone="brand">Đang diễn ra</Badge> : isNext ? <Badge tone="ocean">Tiếp theo</Badge> : null}
                  {href && t.status !== "DONE" && (
                    <Link href={href} className="shrink-0 text-brand-ink" aria-label={`Bắt đầu học: ${t.title}`}>
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Chỉ hiện khi thật sự có việc cần chú ý */}
      {priorities.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Cần chú ý</h3>
          <ul className="space-y-1" aria-label="Việc ưu tiên">
            {priorities.map(({ task: t, reason }) => (
              <li key={t.id}>
                <Link
                  href={`/planner?view=${t.scheduledStart ? "day" : "list"}${t.scheduledStart ? `&day=${plannerDay(t.scheduledStart)}` : ""}&task=${t.id}`}
                  className="-mx-2 flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-brand-soft/50"
                >
                  {reason === "OVERDUE" && <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden />}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-headline">{t.title}</span>
                  <Badge tone={REASON_TONE[reason]}>
                    {priorityReasonLabel[reason]}
                    {t.dueAt && reason !== "HIGH" ? ` ${hhmm(t.dueAt)}${plannerDay(t.dueAt) !== today ? ` ${Number(plannerDay(t.dueAt).slice(8))}/${Number(plannerDay(t.dueAt).slice(5, 7))}` : ""}` : ""}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
