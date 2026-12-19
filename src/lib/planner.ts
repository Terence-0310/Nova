/**
 * Quy tắc thuần của Lịch & công việc (không phụ thuộc DB/React → có unit test).
 *
 * Thời gian: lưu thời điểm tuyệt đối (UTC), nhập/hiển thị theo giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7,
 * không có giờ mùa hè). Chuỗi giờ tường dạng "YYYY-MM-DDTHH:mm" — chính xác tới phút, không làm tròn.
 * Khoảng thời gian là nửa mở [start, end): hai việc nối tiếp (08:00–09:00 và 09:00–10:00) KHÔNG trùng.
 */
import { APP_TZ, APP_TZ_OFFSET_MIN } from "./dates";
export const PLANNER_TZ = APP_TZ;
export const STATUSES = ["TODO", "DOING", "DONE"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export const KINDS = ["STUDY", "WORK", "PERSONAL"] as const;
export const STUDY_TYPES = ["LESSON", "FLASHCARDS", "MISTAKES", "FOCUS"] as const;
export const RECURRENCES = ["NONE", "DAILY", "WEEKDAYS", "WEEKLY"] as const;
export const ORIGINS = ["MANUAL", "SMART"] as const;
export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Kind = (typeof KINDS)[number];
export type StudyType = (typeof STUDY_TYPES)[number];
export type Recurrence = (typeof RECURRENCES)[number];
export type Origin = (typeof ORIGINS)[number];

export const statusLabel: Record<Status, string> = { TODO: "Cần làm", DOING: "Đang làm", DONE: "Xong" };
export const priorityLabel: Record<Priority, string> = { LOW: "Thấp", MEDIUM: "Vừa", HIGH: "Cao" };
export const kindLabel: Record<Kind, string> = { STUDY: "Học tập", WORK: "Công việc", PERSONAL: "Cá nhân" };
export const studyTypeLabel: Record<StudyType, string> = { LESSON: "Bài học", FLASHCARDS: "Ôn flashcards", MISTAKES: "Sửa lỗi sai", FOCUS: "Phiên tập trung" };
export const recurrenceLabel: Record<Recurrence, string> = { NONE: "Không lặp", DAILY: "Hằng ngày", WEEKDAYS: "Thứ 2 – Thứ 6", WEEKLY: "Hằng tuần" };

export const LIMITS = { title: 200, description: 2000, checklist: 50, checklistText: 200, maxSpanDays: 7, maxOccurrences: 100, maxSeriesDays: 180 } as const;

const MINUTE = 60_000;
const DAY_MIN = 1440;
const VN_OFFSET = APP_TZ_OFFSET_MIN * MINUTE;

// ───────────────────────────── giờ Việt Nam ─────────────────────────────

/** Thời điểm → "YYYY-MM-DDTHH:mm" theo giờ Việt Nam (không phụ thuộc múi giờ máy). */
export function localDateTime(value: string | Date): string {
  return new Date(new Date(value).getTime() + VN_OFFSET).toISOString().slice(0, 16);
}

export function plannerDay(value: string | Date = new Date()): string {
  return localDateTime(value).slice(0, 10);
}

/** Phút trong ngày (0–1439) theo giờ Việt Nam. */
export function minuteOfDay(value: string | Date): number {
  const t = localDateTime(value);
  return Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16));
}

/** "YYYY-MM-DDTHH:mm" (giờ Việt Nam) → Date. Sai định dạng hoặc ngày không tồn tại (31/02) → null. */
export function parseVN(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+07:00");
  return Number.isFinite(date.getTime()) && localDateTime(date) === value ? date : null;
}

export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && parseVN(value + "T00:00") !== null;
}

export function isHHmm(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function shiftDay(day: string, amount: number): string {
  const d = parseVN(day + "T00:00");
  if (!d) throw new Error("Ngày không hợp lệ.");
  return plannerDay(new Date(d.getTime() + amount * DAY_MIN * MINUTE));
}

/** 0 = Thứ Hai … 6 = Chủ nhật. */
export function weekdayIndex(day: string): number {
  return (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
}

export function weekStart(day: string): string {
  return shiftDay(day, -weekdayIndex(day));
}

/** Các ô của lưới tháng (bắt đầu Thứ Hai, đủ số tuần chứa tháng). */
export function monthGrid(day: string): string[] {
  const first = day.slice(0, 8) + "01";
  const start = weekStart(first);
  const nextMonth = shiftDay(first, 32).slice(0, 8) + "01";
  const out: string[] = [];
  for (let d = start; d < nextMonth || out.length % 7 !== 0; d = shiftDay(d, 1)) out.push(d);
  return out;
}

/**
 * Ghép ngày + giờ bắt đầu + giờ kết thúc. Giờ kết thúc nhỏ hơn giờ bắt đầu nghĩa là sang ngày hôm sau
 * (23:47 → 00:13). Bằng nhau → không hợp lệ (độ dài 0).
 */
export function composeRange(day: string, startHHmm: string, endHHmm: string): { start: string; end: string; nextDay: boolean } | null {
  if (!isDay(day) || !isHHmm(startHHmm) || !isHHmm(endHHmm) || startHHmm === endHHmm) return null;
  const nextDay = endHHmm < startHHmm;
  return { start: `${day}T${startHHmm}`, end: `${nextDay ? shiftDay(day, 1) : day}T${endHHmm}`, nextDay };
}

// ───────────────────────────── khoảng thời gian ─────────────────────────────

export type Interval = { start: string | Date; end: string | Date };
const ms = (v: string | Date) => new Date(v).getTime();

/** Nửa mở: chạm mép (kết thúc = bắt đầu) không tính là trùng. */
export function overlaps(a: Interval, b: Interval): boolean {
  return ms(a.start) < ms(b.end) && ms(b.start) < ms(a.end);
}

export function dayWindow(day: string): { start: Date; end: Date } {
  return { start: parseVN(day + "T00:00")!, end: parseVN(shiftDay(day, 1) + "T00:00")! };
}

export function durationMinutes(interval: Interval): number {
  return (ms(interval.end) - ms(interval.start)) / MINUTE;
}

/** Phần của khoảng nằm trong một ngày (phút 0–1440). Việc qua nửa đêm hiện ở cả hai ngày. */
export function intervalOnDay(interval: Interval, day: string): { startMinute: number; endMinute: number; continuesBefore: boolean; continuesAfter: boolean } | null {
  const w = dayWindow(day);
  if (!overlaps(interval, w)) return null;
  const begin = w.start.getTime();
  const s = (ms(interval.start) - begin) / MINUTE;
  const e = (ms(interval.end) - begin) / MINUTE;
  return { startMinute: Math.max(0, s), endMinute: Math.min(DAY_MIN, e), continuesBefore: s < 0, continuesAfter: e > DAY_MIN };
}

/**
 * Kéo thả: làm tròn ĐỘ DỜI (không làm tròn giờ) theo bước, nên 07:17 kéo xuống 10 phút thành 07:27 —
 * phút lẻ người dùng nhập tay luôn được giữ. step = 1 → chính xác từng phút.
 */
export function snapDelta(pixels: number, pxPerMinute: number, step = 5): number {
  if (!Number.isFinite(pixels) || pxPerMinute <= 0) return 0;
  const raw = pixels / pxPerMinute;
  const s = Math.max(1, Math.round(step));
  return Math.round(raw / s) * s || 0;
}

export function moveInterval(interval: Interval, deltaMinutes: number): { start: Date; end: Date } {
  return { start: new Date(ms(interval.start) + deltaMinutes * MINUTE), end: new Date(ms(interval.end) + deltaMinutes * MINUTE) };
}

/** Kéo mép dưới: đổi giờ kết thúc, tối thiểu 1 phút sau giờ bắt đầu. */
export function resizeInterval(interval: Interval, deltaMinutes: number): { start: Date; end: Date } {
  const start = ms(interval.start);
  return { start: new Date(start), end: new Date(Math.max(start + MINUTE, ms(interval.end) + deltaMinutes * MINUTE)) };
}

/** Khoảng trống đầu tiên đủ dài trong cửa sổ, tránh mọi khoảng bận (khoảng bận có thể chồng nhau). */
export function findFreeSlot(window: Interval, busy: Interval[], minutes: number): { start: Date; end: Date } | null {
  if (!Number.isInteger(minutes) || minutes <= 0) return null;
  let t = ms(window.start);
  const end = ms(window.end);
  const length = minutes * MINUTE;
  if (!Number.isFinite(t) || !Number.isFinite(end) || t >= end) return null;
  for (const b of busy.filter((b) => overlaps(b, window)).sort((a, b) => ms(a.start) - ms(b.start))) {
    if (t + length <= ms(b.start)) break;
    t = Math.max(t, ms(b.end));
  }
  return t + length <= end ? { start: new Date(t), end: new Date(t + length) } : null;
}

/** Các cặp việc trùng giờ trong danh sách (để cảnh báo trên giao diện). */
export function findConflicts<T extends { id: number; scheduledStart: string | null; scheduledEnd: string | null }>(tasks: T[]): Set<number> {
  const timed = tasks.filter((t) => t.scheduledStart && t.scheduledEnd).sort((a, b) => ms(a.scheduledStart!) - ms(b.scheduledStart!));
  const out = new Set<number>();
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length && ms(timed[j].scheduledStart!) < ms(timed[i].scheduledEnd!); j++) {
      out.add(timed[i].id);
      out.add(timed[j].id);
    }
  }
  return out;
}

// ───────────────────────────── lặp lại ─────────────────────────────

/**
 * Tạo sẵn các lần lặp (lần đầu là chính nó) tới hết ngày `untilDay` (giờ Việt Nam).
 * Việt Nam không đổi giờ nên dời đúng N×24h giữ nguyên giờ tường.
 */
export function expandRecurrence(first: { start: Date; end: Date }, rule: Recurrence, untilDay: string | null): { start: Date; end: Date }[] {
  if (rule === "NONE" || !untilDay) return [first];
  const step = rule === "WEEKLY" ? 7 : 1;
  const out: { start: Date; end: Date }[] = [];
  const day0 = plannerDay(first.start);
  for (let i = 0; out.length < LIMITS.maxOccurrences && i <= LIMITS.maxSeriesDays; i += step) {
    const day = shiftDay(day0, i);
    if (day > untilDay) break;
    if (rule === "WEEKDAYS" && weekdayIndex(day) > 4) continue;
    out.push(moveInterval(first, i * DAY_MIN));
  }
  return out.length ? out : [first];
}

// ───────────────────────────── DTO & kiểm tra dữ liệu ─────────────────────────────

export interface ChecklistItem { id?: number; text: string; done: boolean }
export interface PlannerTaskDto {
  id: number;
  title: string;
  description: string;
  kind: Kind;
  priority: Priority;
  status: Status;
  studyType: StudyType | null;
  origin: Origin;
  projectId: number | null;
  lessonId: number | null;
  lesson: { slug: string; title: string } | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  dueAt: string | null;
  completedAt: string | null;
  estimateMinutes: number | null;
  reminderMinutes: number | null;
  recurrence: Recurrence;
  seriesId: string | null;
  version: number;
  checklist: Required<ChecklistItem>[];
  updatedAt: string;
}
export interface PlannerProjectDto { id: number; name: string }
/** Bài học để gắn vào việc học. `ready` = đã đủ điều kiện tiên quyết (khóa mềm); `done` = đã qua bài. */
export interface LessonChoice { id: number; title: string; slug: string; minutes: number; ready?: boolean; done?: boolean }

/** Dạng "thô" mà API nhận (giờ tường Việt Nam). Chuỗi rỗng = không có. */
export interface TaskInput {
  title: string;
  description: string;
  kind: Kind;
  priority: Priority;
  status: Status;
  studyType: StudyType | null;
  origin: Origin;
  projectId: number | null;
  lessonId: number | null;
  scheduledStart: string;
  scheduledEnd: string;
  dueAt: string;
  estimateMinutes: number | null;
  reminderMinutes: number | null;
  checklist: ChecklistItem[];
}

/** Các khóa client được phép gửi. Khóa khác (userId, version, completedAt, seriesId…) bị bỏ qua — chống gán hàng loạt. */
export const INPUT_KEYS = ["title", "description", "kind", "priority", "status", "studyType", "origin", "projectId", "lessonId", "scheduledStart", "scheduledEnd", "dueAt", "estimateMinutes", "reminderMinutes", "checklist"] as const satisfies readonly (keyof TaskInput)[];

export function toInput(t: PlannerTaskDto): TaskInput {
  return {
    title: t.title,
    description: t.description,
    kind: t.kind,
    priority: t.priority,
    status: t.status,
    studyType: t.studyType,
    origin: t.origin,
    projectId: t.projectId,
    lessonId: t.lessonId,
    scheduledStart: t.scheduledStart ? localDateTime(t.scheduledStart) : "",
    scheduledEnd: t.scheduledEnd ? localDateTime(t.scheduledEnd) : "",
    dueAt: t.dueAt ? localDateTime(t.dueAt) : "",
    estimateMinutes: t.estimateMinutes,
    reminderMinutes: t.reminderMinutes,
    checklist: t.checklist.map(({ text, done }) => ({ text, done })),
  };
}

/** Phủ các khóa được phép của `patch` lên bản hiện có (PATCH một phần: chỉ đổi giờ, chỉ đổi trạng thái…). */
export function mergeInput(base: TaskInput, patch: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  if (patch && typeof patch === "object") {
    for (const k of INPUT_KEYS) if (k in patch) out[k] = (patch as Record<string, unknown>)[k];
  }
  return out;
}

const member = <T extends string>(arr: readonly T[], value: unknown): value is T => typeof value === "string" && arr.includes(value as T);
const nullableId = (x: unknown): x is number | null => x === null || (typeof x === "number" && Number.isSafeInteger(x) && x > 0);
const nullableInt = (x: unknown, min: number, max: number): x is number | null => x === null || (typeof x === "number" && Number.isInteger(x) && x >= min && x <= max);
/** Ký tự điều khiển (trừ xuống dòng/tab) không có lý do nằm trong tiêu đề hay mô tả. */
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");

export class PlannerValidationError extends Error {}

export function validateTask(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new PlannerValidationError("Yêu cầu không hợp lệ.");
  const b = raw as Record<string, unknown>;
  const fail = (m: string): never => { throw new PlannerValidationError(m); };
  const title = typeof b.title === "string" ? clean(b.title).trim() : "";
  if (!title || title.length > LIMITS.title) fail("Tên công việc từ 1 đến 200 ký tự.");
  const description = b.description === undefined ? "" : typeof b.description === "string" ? clean(b.description).trim() : fail("Mô tả không hợp lệ.");
  if (description.length > LIMITS.description) fail("Mô tả tối đa 2.000 ký tự.");
  if (!member(KINDS, b.kind) || !member(PRIORITIES, b.priority) || !member(STATUSES, b.status)) fail("Loại, ưu tiên hoặc trạng thái không hợp lệ.");
  const kind = b.kind as Kind;
  const origin = b.origin === undefined ? "MANUAL" : member(ORIGINS, b.origin) ? b.origin : fail("Nguồn tạo không hợp lệ.");
  const studyType = b.studyType === undefined || b.studyType === null ? null : member(STUDY_TYPES, b.studyType) ? b.studyType : fail("Loại việc học không hợp lệ.");
  const projectId = b.projectId === undefined ? null : b.projectId;
  const lessonId = b.lessonId === undefined ? null : b.lessonId;
  if (!nullableId(projectId) || !nullableId(lessonId)) fail("Dự án hoặc bài học không hợp lệ.");
  if (kind !== "STUDY" && (lessonId !== null || studyType !== null)) fail("Chỉ công việc học tập được liên kết bài học hoặc việc ôn tập.");
  if (studyType === "LESSON" && lessonId === null) fail("Hãy chọn bài học.");
  if (studyType !== null && studyType !== "LESSON" && studyType !== "FOCUS" && lessonId !== null) fail("Ôn flashcards/lỗi sai không gắn với một bài cụ thể.");
  const estimateMinutes = b.estimateMinutes === undefined ? null : b.estimateMinutes;
  const reminderMinutes = b.reminderMinutes === undefined ? null : b.reminderMinutes;
  if (!nullableInt(estimateMinutes, 1, DAY_MIN)) fail("Thời lượng dự kiến từ 1 đến 1.440 phút.");
  if (!nullableInt(reminderMinutes, 0, 10080)) fail("Nhắc trước từ 0 đến 10.080 phút (7 ngày).");
  const date = (v: unknown, label: string) => {
    if (v === "" || v === null || v === undefined) return null;
    return parseVN(v) ?? fail(`${label} không hợp lệ (định dạng giờ Việt Nam YYYY-MM-DDTHH:mm).`);
  };
  const scheduledStart = date(b.scheduledStart, "Giờ bắt đầu");
  const scheduledEnd = date(b.scheduledEnd, "Giờ kết thúc");
  const dueAt = date(b.dueAt, "Hạn chót");
  if (Boolean(scheduledStart) !== Boolean(scheduledEnd)) fail("Nhập cả giờ bắt đầu và kết thúc, hoặc để trống cả hai.");
  if (scheduledStart && scheduledEnd) {
    if (scheduledEnd <= scheduledStart) fail("Giờ kết thúc phải sau giờ bắt đầu.");
    if (durationMinutes({ start: scheduledStart, end: scheduledEnd }) > DAY_MIN * LIMITS.maxSpanDays) fail("Một khung giờ tối đa 7 ngày.");
  }
  if (reminderMinutes !== null && !scheduledStart) fail("Nhắc nhở cần có giờ bắt đầu.");
  const rawList = b.checklist === undefined ? [] : Array.isArray(b.checklist) ? b.checklist : fail("Danh sách việc con không hợp lệ.");
  if (rawList.length > LIMITS.checklist) fail("Tối đa 50 việc con.");
  const checklist = rawList.map((it) => {
    if (!it || typeof it !== "object") fail("Việc con không hợp lệ.");
    const { text, done } = it as Record<string, unknown>;
    const t = typeof text === "string" ? clean(text).trim() : "";
    if (!t || t.length > LIMITS.checklistText || typeof done !== "boolean") fail("Mỗi việc con 1–200 ký tự.");
    return { text: t, done: done as boolean };
  });
  return { title, description, kind, priority: b.priority as Priority, status: b.status as Status, studyType, origin: origin as Origin, projectId: projectId as number | null, lessonId: lessonId as number | null, scheduledStart, scheduledEnd, dueAt, estimateMinutes: estimateMinutes as number | null, reminderMinutes: reminderMinutes as number | null, checklist };
}
export type ValidTask = ReturnType<typeof validateTask>;

export function validateRecurrence(raw: unknown): { rule: Recurrence; until: string | null } {
  if (!raw || typeof raw !== "object") return { rule: "NONE", until: null };
  const { recurrence, recurrenceUntil } = raw as Record<string, unknown>;
  if (recurrence === undefined || recurrence === "NONE") return { rule: "NONE", until: null };
  if (!member(RECURRENCES, recurrence)) throw new PlannerValidationError("Kiểu lặp không hợp lệ.");
  if (!isDay(recurrenceUntil)) throw new PlannerValidationError("Chọn ngày kết thúc lặp.");
  return { rule: recurrence, until: recurrenceUntil };
}

// ───────────────────────────── liên kết học tập ─────────────────────────────

/** Trang học mà công việc mở ra (null nếu không phải việc học). Không bao giờ ghi tiến độ. */
export function studyHref(t: Pick<PlannerTaskDto, "kind" | "studyType" | "lesson">): string | null {
  if (t.kind !== "STUDY") return null;
  if (t.studyType === "FLASHCARDS") return "/review";
  if (t.studyType === "MISTAKES") return "/mistakes";
  if (t.studyType === "FOCUS") return t.lesson ? `/focus?lesson=${encodeURIComponent(t.lesson.slug)}` : "/focus";
  if (t.lesson) return `/lessons/${encodeURIComponent(t.lesson.slug)}`;
  return null;
}

export function checklistProgress(items: { done: boolean }[]): { done: number; total: number; percent: number } {
  const done = items.filter((i) => i.done).length;
  return { done, total: items.length, percent: items.length ? Math.round((done / items.length) * 100) : 0 };
}

// ───────────────────────────── thống kê ─────────────────────────────

export interface PlannerStats {
  total: number;
  open: number;
  doneInRange: number;
  overdue: number;
  onTimeRate: number | null;
  plannedStudyMinutes: number;
  plannedMinutes: number;
  byKind: Record<Kind, number>;
}

/** Thống kê trong khoảng [fromDay, toDay] (giờ Việt Nam). */
export function plannerStats(tasks: PlannerTaskDto[], now: Date, fromDay: string, toDay: string): PlannerStats {
  const from = dayWindow(fromDay).start.getTime();
  const to = dayWindow(toDay).end.getTime();
  const inRange = (v: string | null) => v !== null && ms(v) >= from && ms(v) < to;
  const doneIn = tasks.filter((t) => t.status === "DONE" && inRange(t.completedAt));
  const withDue = doneIn.filter((t) => t.dueAt);
  const byKind: Record<Kind, number> = { STUDY: 0, WORK: 0, PERSONAL: 0 };
  let plannedMinutes = 0;
  let plannedStudyMinutes = 0;
  for (const t of tasks) {
    if (!t.scheduledStart || !t.scheduledEnd) continue;
    const s = Math.max(ms(t.scheduledStart), from);
    const e = Math.min(ms(t.scheduledEnd), to);
    if (e <= s) continue;
    const m = (e - s) / MINUTE;
    plannedMinutes += m;
    byKind[t.kind] += m;
    if (t.kind === "STUDY") plannedStudyMinutes += m;
  }
  return {
    total: tasks.length,
    open: tasks.filter((t) => t.status !== "DONE").length,
    doneInRange: doneIn.length,
    overdue: tasks.filter((t) => t.status !== "DONE" && t.dueAt && ms(t.dueAt) < now.getTime()).length,
    onTimeRate: withDue.length ? Math.round((withDue.filter((t) => ms(t.completedAt!) <= ms(t.dueAt!)).length / withDue.length) * 100) : null,
    plannedStudyMinutes: Math.round(plannedStudyMinutes),
    plannedMinutes: Math.round(plannedMinutes),
    byKind,
  };
}

// ───────────────────────────── tìm kiếm / lọc / sắp xếp ─────────────────────────────

export interface TaskQuery { q: string; status: Status | "ALL" | "OPEN"; kind: Kind | "ALL"; priority: Priority | "ALL"; project: number | "ALL" | "NONE"; sort: "start" | "due" | "priority" | "updated" }
export const DEFAULT_QUERY: TaskQuery = { q: "", status: "OPEN", kind: "ALL", priority: "ALL", project: "ALL", sort: "due" };
const PRI_RANK: Record<Priority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("vi");

/** Tìm không dấu ("on tap" khớp "Ôn tập"), lọc và sắp xếp ổn định. */
export function queryTasks(tasks: PlannerTaskDto[], q: TaskQuery): PlannerTaskDto[] {
  const needle = fold(q.q.trim());
  const nullsLast = (a: string | null, b: string | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : ms(a) - ms(b));
  return tasks
    .filter((t) => (q.status === "ALL" ? true : q.status === "OPEN" ? t.status !== "DONE" : t.status === q.status))
    .filter((t) => q.kind === "ALL" || t.kind === q.kind)
    .filter((t) => q.priority === "ALL" || t.priority === q.priority)
    .filter((t) => (q.project === "ALL" ? true : q.project === "NONE" ? t.projectId === null : t.projectId === q.project))
    .filter((t) => !needle || fold(`${t.title} ${t.description} ${t.lesson?.title ?? ""} ${t.checklist.map((c) => c.text).join(" ")}`).includes(needle))
    .sort((a, b) => {
      const r =
        q.sort === "start" ? nullsLast(a.scheduledStart, b.scheduledStart)
        : q.sort === "due" ? nullsLast(a.dueAt, b.dueAt)
        : q.sort === "priority" ? PRI_RANK[a.priority] - PRI_RANK[b.priority]
        : ms(b.updatedAt) - ms(a.updatedAt);
      // Hòa nhau (vd. cùng không có hạn chót) → theo giờ bắt đầu (chưa xếp giờ ở cuối) → ưu tiên → việc mới trước
      return r || (q.sort === "start" ? 0 : nullsLast(a.scheduledStart, b.scheduledStart)) || PRI_RANK[a.priority] - PRI_RANK[b.priority] || b.id - a.id;
    });
}
