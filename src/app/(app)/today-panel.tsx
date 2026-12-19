"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Circle, Clock, ExternalLink, Hourglass, Plus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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

  const studyPct = goalMinutes > 0 ? (studiedMinutes / goalMinutes) * 100 : 0;

  return (
    <section aria-labelledby="dash-today" data-testid="today-panel" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="dash-today" className="flex items-center gap-2 font-display text-lg font-bold text-headline">
          <CalendarClock className="h-5 w-5 text-brand-ink" aria-hidden /> Hôm nay
        </h2>
        <div className="flex gap-2">
          <Link href={`/planner?view=day&day=${today}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>Mở lịch <ArrowRight aria-hidden /></Link>
          <Link href={`/planner?view=day&day=${today}&new=1`} className={buttonVariants({ variant: "secondary", size: "sm" })}><Plus aria-hidden /> Thêm việc</Link>
        </div>
      </div>

      {/* Ba số chính: học thật · thời gian rảnh · việc trong ngày */}
      <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-xl bg-brand-soft/60 p-2.5 sm:p-3">
          <dt className="flex items-center gap-1 truncate text-[11px] font-semibold sm:gap-1.5 sm:text-xs text-brand-ink"><Clock className="h-3.5 w-3.5" aria-hidden /> Học hôm nay</dt>
          <dd className="mt-1 font-display text-base font-bold leading-tight tabular-nums text-headline sm:text-xl">{studiedMinutes}<span className="text-xs font-semibold text-muted sm:text-sm">/{goalMinutes} phút</span></dd>
          <dd><Progress value={studyPct} size="sm" className="mt-2 bg-surface" label="Phút học thật so với mục tiêu ngày" /></dd>
        </div>
        <div className="min-w-0 rounded-xl bg-mint-soft/60 p-2.5 sm:p-3" data-testid="free-time">
          <dt className="flex items-center gap-1 truncate text-[11px] font-semibold sm:gap-1.5 sm:text-xs text-mint-ink"><Hourglass className="h-3.5 w-3.5" aria-hidden /> Rảnh còn lại</dt>
          <dd className="mt-1 font-display text-base font-bold leading-tight tabular-nums text-headline sm:text-xl">{free ? formatSpan(free.freeMinutes) : "…"}</dd>
          <dd className="mt-1 hidden truncate text-[11px] text-paragraph sm:block">
            {free?.longest ? <>Dài nhất <span className="tabular-nums">{hhmm(free.longest.start)}–{hhmm(free.longest.end)}</span></> : free ? "Hết khung giờ rảnh hôm nay" : "\u00a0"}
            <span className="text-muted"> · khung {win.from}–{win.to}</span>
          </dd>
        </div>
        <div className="min-w-0 rounded-xl bg-surface-2 p-2.5 sm:p-3">
          <dt className="flex items-center gap-1 truncate text-[11px] font-semibold sm:gap-1.5 sm:text-xs text-paragraph"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Việc trên lịch</dt>
          <dd className="mt-1 font-display text-base font-bold leading-tight tabular-nums text-headline sm:text-xl">{doneToday}<span className="text-xs font-semibold text-muted sm:text-sm">/{agenda.length} xong</span></dd>
          <dd className="mt-1 hidden text-[11px] text-muted sm:block">Đánh dấu xong không cộng phút học</dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Lịch trong ngày */}
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-bold text-headline">Lịch trong ngày</h3>
          {agenda.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stroke bg-surface-2 p-4 text-sm text-paragraph">
              <p className="font-semibold text-headline">Chưa có việc nào trên lịch hôm nay.</p>
              <p className="mt-1">Chọn một bước nhỏ: để Nova gợi ý giờ học trong khoảng rảnh, hoặc tự thêm việc.</p>
              <Link href={`/planner?view=day&day=${today}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}><Sparkles aria-hidden /> Xem gợi ý giờ học</Link>
            </div>
          ) : (
            <ol className="space-y-1.5" aria-label="Việc hôm nay theo giờ">
              {agenda.map(({ task: t, continuesBefore, continuesAfter }) => {
                const href = studyHref(t);
                const past = now !== null && new Date(t.scheduledEnd!) <= now;
                const live = now !== null && new Date(t.scheduledStart!) <= now && !past;
                const isNext = upcoming?.id === t.id;
                return (
                  <li key={t.id} data-task={t.id}
                    className={cn("flex items-center gap-2.5 rounded-xl border px-3 py-2", isNext ? "border-brand-strong bg-brand-soft/50" : "border-line", past && t.status !== "DONE" && "bg-surface-2")}>
                    <button type="button" disabled={busy === t.id} onClick={() => toggle(t)} className="shrink-0 text-brand-ink disabled:opacity-50"
                      aria-label={t.status === "DONE" ? `Đánh dấu chưa xong: ${t.title}` : `Đánh dấu xong: ${t.title}`}
                      title={t.kind === "STUDY" ? "Chỉ đánh dấu việc trên lịch. Tiến độ bài học chỉ tính khi bạn học trong bài." : undefined}>
                      {t.status === "DONE" ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <span className="w-[78px] shrink-0 text-[11px] tabular-nums text-paragraph sm:w-[92px] sm:text-xs">
                      {continuesBefore ? "…" : ""}{hhmm(t.scheduledStart!)}–{hhmm(t.scheduledEnd!)}{continuesAfter ? " (+1)" : ""}
                    </span>
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", KIND_DOT[t.kind])} aria-hidden />
                    <Link href={`/planner?view=day&day=${plannerDay(t.scheduledStart!)}&task=${t.id}`}
                      className={cn("min-w-0 flex-1 truncate text-sm font-medium text-headline hover:underline", t.status === "DONE" && "text-muted line-through")}>
                      {t.title}
                    </Link>
                    {live && t.status !== "DONE" ? <Badge tone="brand">Đang diễn ra</Badge> : isNext ? <Badge tone="ocean">Tiếp theo</Badge> : null}
                    {href && t.status !== "DONE" && (
                      <Link href={href} className="shrink-0 text-brand-ink" aria-label={`Bắt đầu học: ${t.title}`}><ExternalLink className="h-4 w-4" aria-hidden /></Link>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Việc ưu tiên */}
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-bold text-headline">Cần chú ý</h3>
          {priorities.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stroke bg-surface-2 p-4 text-sm text-paragraph">{now ? "Không có việc quá hạn hay sắp tới hạn. Tốt lắm!" : "…"}</p>
          ) : (
            <ul className="space-y-1.5" aria-label="Việc ưu tiên">
              {priorities.map(({ task: t, reason }) => (
                <li key={t.id}>
                  <Link href={`/planner?view=${t.scheduledStart ? "day" : "list"}${t.scheduledStart ? `&day=${plannerDay(t.scheduledStart)}` : ""}&task=${t.id}`}
                    className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 hover:border-brand-strong hover:bg-brand-soft/40">
                    {reason === "OVERDUE" && <AlertTriangle className="h-4 w-4 shrink-0 text-danger" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-headline">{t.title}</span>
                    <Badge tone={REASON_TONE[reason]}>{priorityReasonLabel[reason]}{t.dueAt && reason !== "HIGH" ? ` ${hhmm(t.dueAt)}${plannerDay(t.dueAt) !== today ? ` ${Number(plannerDay(t.dueAt).slice(8))}/${Number(plannerDay(t.dueAt).slice(5, 7))}` : ""}` : ""}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
