/**
 * Góc nhìn "hôm nay" trên cùng một nguồn dữ liệu công việc (PlannerTask) — dùng chung cho Tổng quan,
 * Lịch & công việc và Thống kê, để ba nơi luôn ra cùng một con số. Thuần, có unit test.
 *
 * - Thời gian rảnh: phần còn trống trong khung giờ rảnh người dùng chọn, trừ mọi việc đã xếp giờ.
 * - Ưu tiên: việc chưa xong đã quá hạn → hạn trong 48 giờ → ưu tiên cao.
 * - Dự kiến và thực tế: phút ĐÃ XẾP LỊCH (kế hoạch) tách khỏi phút HỌC THẬT (StreakRecord, do bài học,
 *   quiz, flashcards, phiên tập trung ghi). Đánh dấu xong một việc không bao giờ tạo phút học thật.
 */
import { intervalOnDay, isHHmm, localDateTime, parseVN, plannerDay, shiftDay, type Interval, type PlannerTaskDto } from "./planner";

const MINUTE = 60_000;
const ms = (v: string | Date) => new Date(v).getTime();

// ───────────────────────────── khung giờ rảnh ─────────────────────────────

export const FREE_WINDOW_KEY = "nova_planner_window";
export const DEFAULT_FREE_WINDOW = { from: "07:00", to: "22:30" } as const;
export type FreeWindow = { from: string; to: string };

/** Đọc khung giờ rảnh đã lưu; sai định dạng hoặc kết thúc không sau bắt đầu → mặc định. */
export function parseFreeWindow(raw: unknown): FreeWindow {
  if (raw && typeof raw === "object") {
    const { from, to } = raw as Record<string, unknown>;
    if (isHHmm(from) && isHHmm(to) && to > from) return { from, to };
  }
  return { ...DEFAULT_FREE_WINDOW };
}

/** Gộp các khoảng (có thể chồng nhau) trong cửa sổ thành các khoảng rời, đã sắp xếp. */
function mergeBusy(busy: Interval[], from: number, to: number): [number, number][] {
  const parts = busy
    .map((b) => [Math.max(ms(b.start), from), Math.min(ms(b.end), to)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && p[0] <= last[1]) last[1] = Math.max(last[1], p[1]);
    else out.push([...p]);
  }
  return out;
}

export interface FreeTime {
  /** Tổng phút của khung giờ rảnh còn lại (đã bỏ phần đã qua nếu là hôm nay). */
  windowMinutes: number;
  /** Phút trống thật sự (khung giờ rảnh trừ việc đã xếp). */
  freeMinutes: number;
  /** Các khoảng trống, theo thứ tự thời gian. */
  slots: { start: Date; end: Date; minutes: number }[];
  /** Khoảng trống dài nhất (null nếu không còn). */
  longest: { start: Date; end: Date; minutes: number } | null;
}

/**
 * Thời gian rảnh của một ngày trong khung [from, to] (giờ Việt Nam). Nếu là hôm nay thì bắt đầu từ `now`
 * (thời gian đã qua không còn "rảnh"). Ngày đã qua → 0.
 */
export function freeTime(day: string, win: FreeWindow, busy: Interval[], now: Date): FreeTime {
  const empty: FreeTime = { windowMinutes: 0, freeMinutes: 0, slots: [], longest: null };
  const start = parseVN(`${day}T${win.from}`);
  const end = parseVN(`${day}T${win.to}`);
  if (!start || !end || end <= start) return empty;
  const from = Math.max(start.getTime(), Math.floor(now.getTime() / MINUTE) * MINUTE);
  const to = end.getTime();
  if (from >= to) return empty;
  const slots: FreeTime["slots"] = [];
  let t = from;
  for (const [s, e] of mergeBusy(busy, from, to)) {
    if (s > t) slots.push({ start: new Date(t), end: new Date(s), minutes: Math.round((s - t) / MINUTE) });
    t = Math.max(t, e);
  }
  if (to > t) slots.push({ start: new Date(t), end: new Date(to), minutes: Math.round((to - t) / MINUTE) });
  const freeMinutes = slots.reduce((m, s) => m + s.minutes, 0);
  const longest = slots.reduce<FreeTime["longest"]>((best, s) => (!best || s.minutes > best.minutes ? s : best), null);
  return { windowMinutes: Math.round((to - from) / MINUTE), freeMinutes, slots, longest };
}

// ───────────────────────────── lịch trong ngày ─────────────────────────────

export interface AgendaItem {
  task: PlannerTaskDto;
  /** Phút trong ngày (0–1440) của phần nằm trong ngày. */
  startMinute: number;
  endMinute: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

/** Việc có giờ chạm vào ngày (kể cả việc qua nửa đêm), theo giờ bắt đầu. */
export function agendaForDay(tasks: PlannerTaskDto[], day: string): AgendaItem[] {
  return tasks
    .flatMap((t) => {
      if (!t.scheduledStart || !t.scheduledEnd) return [];
      const part = intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, day);
      return part ? [{ task: t, ...part }] : [];
    })
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute || a.task.id - b.task.id);
}

/** Việc đang diễn ra hoặc sắp tới gần nhất (chưa xong) — để đưa vào vùng nhìn thấy và tô nổi. */
export function nextUp(tasks: PlannerTaskDto[], now: Date): PlannerTaskDto | null {
  let best: PlannerTaskDto | null = null;
  for (const t of tasks) {
    if (t.status === "DONE" || !t.scheduledStart || !t.scheduledEnd || ms(t.scheduledEnd) <= now.getTime()) continue;
    if (!best || ms(t.scheduledStart) < ms(best.scheduledStart!)) best = t;
  }
  return best;
}

// ───────────────────────────── ưu tiên ─────────────────────────────

export type PriorityReason = "OVERDUE" | "DUE_TODAY" | "DUE_SOON" | "HIGH";
export const priorityReasonLabel: Record<PriorityReason, string> = { OVERDUE: "Quá hạn", DUE_TODAY: "Hạn hôm nay", DUE_SOON: "Sắp tới hạn", HIGH: "Ưu tiên cao" };
const REASON_RANK: Record<PriorityReason, number> = { OVERDUE: 0, DUE_TODAY: 1, DUE_SOON: 2, HIGH: 3 };
const PRI_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

/** Việc cần chú ý: chưa xong và (quá hạn | hạn trong 48 giờ | ưu tiên cao). */
export function priorityTasks(tasks: PlannerTaskDto[], now: Date, limit = 5): { task: PlannerTaskDto; reason: PriorityReason }[] {
  const today = plannerDay(now);
  const soon = now.getTime() + 48 * 60 * MINUTE;
  const out: { task: PlannerTaskDto; reason: PriorityReason }[] = [];
  for (const t of tasks) {
    if (t.status === "DONE") continue;
    const due = t.dueAt ? ms(t.dueAt) : null;
    const reason: PriorityReason | null =
      due !== null && due < now.getTime() ? "OVERDUE"
      : due !== null && plannerDay(t.dueAt!) === today ? "DUE_TODAY"
      : due !== null && due <= soon ? "DUE_SOON"
      : t.priority === "HIGH" ? "HIGH"
      : null;
    if (reason) out.push({ task: t, reason });
  }
  return out
    .sort((a, b) =>
      REASON_RANK[a.reason] - REASON_RANK[b.reason]
      || (a.task.dueAt && b.task.dueAt ? ms(a.task.dueAt) - ms(b.task.dueAt) : 0)
      || PRI_RANK[a.task.priority] - PRI_RANK[b.task.priority]
      || a.task.id - b.task.id)
    .slice(0, limit);
}

// ───────────────────────────── dự kiến và thực tế ─────────────────────────────

export interface PlanVsActualDay {
  day: string;
  /** Phút việc HỌC đã xếp lịch trong ngày (phần nằm trong ngày). */
  plannedStudy: number;
  /** Phút mọi việc đã xếp lịch trong ngày. */
  plannedAll: number;
  /** Phút học thật (StreakRecord). */
  actualStudy: number;
  /** Việc bắt đầu trong ngày: tổng và đã xong. */
  scheduled: number;
  done: number;
}

export interface PlanVsActual {
  days: PlanVsActualDay[];
  plannedStudy: number;
  plannedAll: number;
  actualStudy: number;
  scheduled: number;
  done: number;
  /** Ước lượng (estimateMinutes) của việc chưa xong, chưa xếp giờ — phần kế hoạch chưa có chỗ trên lịch. */
  unscheduledEstimate: number;
  unscheduledCount: number;
}

export function planVsActual(tasks: PlannerTaskDto[], studied: Record<string, number>, days: string[]): PlanVsActual {
  const rows = days.map<PlanVsActualDay>((day) => {
    let plannedStudy = 0;
    let plannedAll = 0;
    let scheduled = 0;
    let done = 0;
    for (const t of tasks) {
      if (!t.scheduledStart || !t.scheduledEnd) continue;
      const part = intervalOnDay({ start: t.scheduledStart, end: t.scheduledEnd }, day);
      if (!part) continue;
      const m = part.endMinute - part.startMinute;
      plannedAll += m;
      if (t.kind === "STUDY") plannedStudy += m;
      if (!part.continuesBefore) {
        scheduled++;
        if (t.status === "DONE") done++;
      }
    }
    return { day, plannedStudy: Math.round(plannedStudy), plannedAll: Math.round(plannedAll), actualStudy: studied[day] ?? 0, scheduled, done };
  });
  const open = tasks.filter((t) => t.status !== "DONE" && !t.scheduledStart);
  const sum = (k: keyof Omit<PlanVsActualDay, "day">) => rows.reduce((m, r) => m + r[k], 0);
  return {
    days: rows,
    plannedStudy: sum("plannedStudy"),
    plannedAll: sum("plannedAll"),
    actualStudy: sum("actualStudy"),
    scheduled: sum("scheduled"),
    done: sum("done"),
    unscheduledEstimate: open.reduce((m, t) => m + (t.estimateMinutes ?? 0), 0),
    unscheduledCount: open.length,
  };
}

/** Các ngày [from, to] (giờ Việt Nam), tối đa 366. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 366; d = shiftDay(d, 1)) out.push(d);
  return out;
}

/** "HH:mm" giờ Việt Nam. */
export const hhmm = (v: string | Date) => localDateTime(v).slice(11, 16);
